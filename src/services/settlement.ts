import crypto from "node:crypto";
import { withTransaction } from "@/db/client";
import { createNotification, recordAuditLog, recordEvent } from "@/lib/events";

export async function approveAndProcessSettlement(params: {
  settlementId: string;
  adminUserId: string;
  action: "approve" | "hold" | "dispute" | "fail" | "retry";
  notes?: string;
}) {
  return withTransaction(async (tx) => {
    const stlRes = await tx.query<{
      id: string;
      settlement_code: string;
      vendor_id: string;
      batch_id: string;
      settlement_amount: number;
      status: string;
      transaction_ref: string;
      user_id: string;
    }>(
      `SELECT s.*, v.user_id
       FROM settlements s
       JOIN vendors v ON v.id = s.vendor_id
       WHERE s.id = $1`,
      [params.settlementId]
    );
    const stl = stlRes.rows[0];
    if (!stl) throw new Error("Settlement record not found.");

    if (stl.status === "completed" && params.action === "approve") {
      // Idempotent duplicate settlement protection
      return { settlement: stl, duplicatePrevented: true };
    }

    if (params.action === "hold" || params.action === "dispute" || params.action === "fail") {
      const nextStatus =
        params.action === "hold" ? "on_hold" : params.action === "dispute" ? "disputed" : "failed";
      await tx.query(
        `UPDATE settlements
         SET status = $1,
             dispute_reason = CASE WHEN $1 = 'disputed' THEN $2 ELSE dispute_reason END,
             notes = COALESCE($2, notes),
             updated_at = NOW()
         WHERE id = $3`,
        [nextStatus, params.notes || `Marked ${nextStatus} by admin`, params.settlementId]
      );

      await recordAuditLog(tx, {
        actorUserId: params.adminUserId,
        actorRole: "admin",
        action: `SETTLEMENT_${nextStatus.toUpperCase()}`,
        entityType: "settlement",
        entityId: params.settlementId,
        details: { notes: params.notes },
      });

      return { settlementId: params.settlementId, status: nextStatus, duplicatePrevented: false };
    }

    // Approve & execute simulated payment gateway payout
    const newTxRef =
      stl.status === "failed"
        ? `SIM-RETRY-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`
        : stl.transaction_ref;

    const updateRes = await tx.query<{ id: string }>(
      `UPDATE settlements
       SET status = 'completed',
           approved_by = $1,
           approved_at = NOW(),
           settled_at = NOW(),
           transaction_ref = $2,
           notes = COALESCE($3, notes),
           updated_at = NOW()
       WHERE id = $4 AND status <> 'completed'
       RETURNING id`,
      [
        params.adminUserId,
        newTxRef,
        params.notes || "Simulated gateway payout completed (no real funds transferred).",
        params.settlementId,
      ]
    );

    if (updateRes.rowCount === 0) {
      return { settlementId: params.settlementId, status: "completed", duplicatePrevented: true };
    }

    await tx.query(
      `UPDATE devices
       SET status = 'settled', updated_at = NOW()
       WHERE id IN (SELECT device_id FROM settlement_items WHERE settlement_id = $1)`,
      [params.settlementId]
    );

    await recordEvent(tx, {
      eventType: "SettlementApproved",
      aggregateType: "settlement",
      aggregateId: params.settlementId,
      idempotencyKey: `stl-approved:${params.settlementId}`,
      payload: {
        settlementCode: stl.settlement_code,
        amount: stl.settlement_amount,
        approvedBy: params.adminUserId,
      },
    });

    await recordEvent(tx, {
      eventType: "PaymentProcessed",
      aggregateType: "settlement",
      aggregateId: params.settlementId,
      idempotencyKey: `stl-paid:${params.settlementId}:${newTxRef}`,
      payload: {
        settlementCode: stl.settlement_code,
        transactionRef: newTxRef,
        amount: stl.settlement_amount,
        gatewayMode: "SIMULATED_GATEWAY",
      },
    });

    await createNotification(tx, {
      userId: stl.user_id,
      title: `Simulated Settlement Paid: ${stl.settlement_code}`,
      message: `₹${Number(stl.settlement_amount).toLocaleString("en-IN")} marked completed via SIMULATED_GATEWAY (Ref: ${newTxRef}).`,
      type: "success",
      link: "/vendor/payments",
    });

    await recordAuditLog(tx, {
      actorUserId: params.adminUserId,
      actorRole: "admin",
      action: "SETTLEMENT_APPROVED_AND_PAID",
      entityType: "settlement",
      entityId: params.settlementId,
      details: { transactionRef: newTxRef, amount: stl.settlement_amount },
    });

    await tx.query("INSERT INTO vendor_wallets (vendor_id) VALUES ($1) ON CONFLICT (vendor_id) DO NOTHING", [stl.vendor_id]);
    const earnedPoints = Math.floor(Number(stl.settlement_amount) / 200000) * 20;
    if (earnedPoints > 0) {
      await tx.query(
        "UPDATE vendor_wallets SET reward_points=reward_points+$1,updated_at=NOW() WHERE vendor_id=$2",
        [earnedPoints, stl.vendor_id]
      );
      await tx.query(
        "INSERT INTO wallet_transactions (id,vendor_id,transaction_type,amount,points,description,reference_id) VALUES ($1,$2,'points_earned',$3,$4,$5,$6)",
        [crypto.randomUUID(), stl.vendor_id, Number(stl.settlement_amount), earnedPoints, `Reward points earned from settlement ${stl.settlement_code}`, stl.settlement_code]
      );
    }

    return {
      settlementId: params.settlementId,
      status: "completed",
      transactionRef: newTxRef,
      duplicatePrevented: false,
    };
  });
}
