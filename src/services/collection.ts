import crypto from "node:crypto";
import { withTransaction } from "@/db/client";
import { createNotification, recordAuditLog, recordEvent } from "@/lib/events";

export async function startCollectionWorkflow(batchId: string, agentId: string, actorUserId: string) {
  return withTransaction(async (tx) => {
    const assignRes = await tx.query<{ id: string; status: string }>(
      "SELECT id, status FROM collection_assignments WHERE batch_id = $1 AND agent_id = $2",
      [batchId, agentId]
    );
    if (assignRes.rows.length === 0) {
      throw new Error("Forbidden: This batch is not assigned to your agent account.");
    }

    await tx.query(
      `UPDATE collection_assignments
       SET status = 'En Route', started_at = COALESCE(started_at, NOW()), updated_at = NOW()
       WHERE batch_id = $1`,
      [batchId]
    );
    await tx.query(
      "UPDATE batches SET status = 'en_route', updated_at = NOW() WHERE id = $1",
      [batchId]
    );
    await tx.query(
      "UPDATE agents SET availability_status = 'on_route', updated_at = NOW() WHERE id = $1",
      [agentId]
    );

    await recordEvent(tx, {
      eventType: "CollectionStarted",
      aggregateType: "batch",
      aggregateId: batchId,
      idempotencyKey: `collection-started:${batchId}:${agentId}`,
      payload: { batchId, agentId },
    });

    await recordAuditLog(tx, {
      actorUserId,
      actorRole: "agent",
      action: "COLLECTION_STARTED",
      entityType: "batch",
      entityId: batchId,
      details: { agentId },
    });
  });
}

export async function markArrivalWorkflow(batchId: string, agentId: string, actorUserId: string) {
  return withTransaction(async (tx) => {
    const assignRes = await tx.query<{ id: string }>(
      "SELECT id FROM collection_assignments WHERE batch_id = $1 AND agent_id = $2",
      [batchId, agentId]
    );
    if (assignRes.rows.length === 0) {
      throw new Error("Forbidden: This batch is not assigned to your agent account.");
    }

    await tx.query(
      `UPDATE collection_assignments
       SET status = 'Arrived', arrived_at = COALESCE(arrived_at, NOW()), updated_at = NOW()
       WHERE batch_id = $1`,
      [batchId]
    );
    await tx.query(
      "UPDATE batches SET status = 'arrived', updated_at = NOW() WHERE id = $1",
      [batchId]
    );
    await tx.query(
      `UPDATE devices SET status = 'under_inspection', updated_at = NOW()
       WHERE batch_id = $1 AND status IN ('assigned_for_pickup', 'batch_locked')`,
      [batchId]
    );

    await recordAuditLog(tx, {
      actorUserId,
      actorRole: "agent",
      action: "AGENT_ARRIVED",
      entityType: "batch",
      entityId: batchId,
      details: { agentId },
    });
  });
}

export async function verifyDeviceInBatch(params: {
  batchId: string;
  agentId: string;
  actorUserId: string;
  deviceId: string;
  actualCondition: "like_new" | "good" | "fair" | "poor";
  screenOk: boolean;
  batteryOk: boolean;
  functionalOk: boolean;
  identifierVerified: boolean;
  ownershipVerified: boolean;
  riskStatus: "clear" | "flagged" | "manual_review_required";
  decision: "accepted" | "rejected" | "manual_review";
  finalValuation: number;
  discrepancyNotes?: string;
  rejectionReason?: string;
  inspectionPhotos?: string[];
  verificationCode?: string;
}) {
  return withTransaction(async (tx) => {
    const assignRes = await tx.query<{ id: string }>(
      "SELECT id FROM collection_assignments WHERE batch_id = $1 AND agent_id = $2",
      [params.batchId, params.agentId]
    );
    if (assignRes.rows.length === 0) {
      throw new Error("Forbidden: This batch is not assigned to you.");
    }

    const devRes = await tx.query<{
      id: string;
      device_code: string;
      vendor_id: string;
      condition: string;
      estimated_value: number;
      user_id: string;
      verification_code: string | null;
    }>(
      `SELECT d.id, d.device_code, d.vendor_id, d.condition, d.estimated_value, v.user_id, d.verification_code
       FROM devices d
       JOIN vendors v ON v.id = d.vendor_id
       WHERE d.id = $1 AND d.batch_id = $2 AND d.deleted_at IS NULL`,
      [params.deviceId, params.batchId]
    );
    const device = devRes.rows[0];
    if (!device) {
      throw new Error("Device not found in this batch.");
    }

    if (params.decision === "rejected" && !params.rejectionReason?.trim()) {
      throw new Error("Rejection reason is mandatory when rejecting a device.");
    }

    if (params.verificationCode && device.verification_code && params.verificationCode !== device.verification_code) {
      throw Object.assign(new Error("Verification code does not match this device IMEI."), { status: 409 });
    }

    const verId = crypto.randomUUID();
    await tx.query(
      `INSERT INTO verification_records (
        id, device_id, batch_id, agent_id, verified_by_role, declared_condition,
        actual_condition, screen_ok, battery_ok, functional_ok, identifier_verified,
        ownership_verified, risk_status, decision, final_valuation,
        discrepancy_notes, rejection_reason, inspection_photos
      ) VALUES ($1,$2,$3,$4,'agent',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb)`,
      [
        verId,
        device.id,
        params.batchId,
        params.agentId,
        device.condition,
        params.actualCondition,
        params.screenOk,
        params.batteryOk,
        params.functionalOk,
        params.identifierVerified,
        params.ownershipVerified,
        params.riskStatus,
        params.decision,
        params.decision === "rejected" ? 0 : params.finalValuation,
        params.discrepancyNotes || null,
        params.rejectionReason || null,
        JSON.stringify(params.inspectionPhotos ?? []),
      ]
    );

    const newDeviceStatus =
      params.decision === "accepted"
        ? "accepted"
        : params.decision === "rejected"
          ? "rejected"
          : "under_inspection";
    const newItemStatus =
      params.decision === "accepted"
        ? "accepted"
        : params.decision === "rejected"
          ? "rejected"
          : "manual_review";

    await tx.query(
      `UPDATE devices
       SET status = $1,
           final_value = $2,
           fraud_risk_level = CASE WHEN $3 = 'flagged' OR $3 = 'manual_review_required' THEN 'high' ELSE fraud_risk_level END,
           updated_at = NOW()
       WHERE id = $4`,
      [
        newDeviceStatus,
        params.decision === "rejected" ? 0 : params.finalValuation,
        params.riskStatus,
        device.id,
      ]
    );

    await tx.query(
      `UPDATE batch_items
       SET item_status = $1, notes = $2, updated_at = NOW()
       WHERE batch_id = $3 AND device_id = $4`,
      [newItemStatus, params.discrepancyNotes || params.rejectionReason || null, params.batchId, device.id]
    );

    // Recalculate batch progress
    const progressRes = await tx.query<{
      accepted_cnt: string;
      rejected_cnt: string;
      verified_sum: string;
    }>(
      `SELECT
        COUNT(*) FILTER (WHERE bi.item_status IN ('accepted', 'collected'))::text AS accepted_cnt,
        COUNT(*) FILTER (WHERE bi.item_status = 'rejected')::text AS rejected_cnt,
        COALESCE(SUM(CASE WHEN bi.item_status IN ('accepted', 'collected') THEN COALESCE(d.final_value, d.estimated_value) ELSE 0 END), 0)::text AS verified_sum
       FROM batch_items bi
       JOIN devices d ON d.id = bi.device_id
       WHERE bi.batch_id = $1`,
      [params.batchId]
    );
    const p = progressRes.rows[0];
    await tx.query(
      `UPDATE batches
       SET status = 'verification_in_progress',
           accepted_devices = $1,
           rejected_devices = $2,
           verified_value = $3,
           updated_at = NOW()
       WHERE id = $4`,
      [Number(p.accepted_cnt), Number(p.rejected_cnt), Number(p.verified_sum), params.batchId]
    );

    await tx.query(
      `UPDATE collection_assignments
       SET status = 'Verification In Progress', updated_at = NOW()
       WHERE batch_id = $1`,
      [params.batchId]
    );

    await recordEvent(tx, {
      eventType: params.decision === "rejected" ? "DeviceRejected" : "DeviceVerified",
      aggregateType: "device",
      aggregateId: device.id,
      idempotencyKey: `verify:${params.batchId}:${device.id}:${verId}`,
      payload: {
        batchId: params.batchId,
        deviceId: device.id,
        deviceCode: device.device_code,
        decision: params.decision,
        finalValuation: params.decision === "rejected" ? 0 : params.finalValuation,
        rejectionReason: params.rejectionReason || null,
      },
    });

    if (params.decision === "rejected") {
      await createNotification(tx, {
        userId: device.user_id,
        title: `Device ${device.device_code} Rejected`,
        message: `Reason: ${params.rejectionReason}. Remaining devices in the batch continue unaffected.`,
        type: "warning",
        link: "/vendor/inventory",
      });
    }

    await recordAuditLog(tx, {
      actorUserId: params.actorUserId,
      actorRole: "agent",
      action: params.decision === "rejected" ? "DEVICE_REJECTED" : "DEVICE_VERIFIED",
      entityType: "device",
      entityId: device.id,
      details: {
        batchId: params.batchId,
        decision: params.decision,
        finalValuation: params.finalValuation,
      },
    });

    return {
      verificationId: verId,
      acceptedDevices: Number(p.accepted_cnt),
      rejectedDevices: Number(p.rejected_cnt),
      verifiedValue: Number(p.verified_sum),
    };
  });
}

export async function completeCollectionBatch(params: {
  batchId: string;
  agentId: string;
  actorUserId: string;
  outcome: "completed" | "partially_collected" | "failed" | "rescheduled";
  notes?: string;
  rescheduleDate?: string;
}) {
  return withTransaction(async (tx) => {
    const assignRes = await tx.query<{ id: string }>(
      "SELECT id FROM collection_assignments WHERE batch_id = $1 AND agent_id = $2",
      [params.batchId, params.agentId]
    );
    if (assignRes.rows.length === 0) {
      throw new Error("Forbidden: This batch is not assigned to you.");
    }

    const batchRes = await tx.query<{
      id: string;
      batch_code: string;
      total_devices: number;
      estimated_value: number;
    }>("SELECT id, batch_code, total_devices, estimated_value FROM batches WHERE id = $1", [
      params.batchId,
    ]);
    const batch = batchRes.rows[0];
    if (!batch) throw new Error("Batch not found.");

    const itemsRes = await tx.query<{
      device_id: string;
      device_code: string;
      vendor_id: string;
      user_id: string;
      item_status: string;
      final_value: number | null;
      estimated_value: number;
    }>(
      `SELECT bi.device_id, d.device_code, bi.vendor_id, v.user_id, bi.item_status,
              d.final_value, d.estimated_value
       FROM batch_items bi
       JOIN devices d ON d.id = bi.device_id
       JOIN vendors v ON v.id = bi.vendor_id
       WHERE bi.batch_id = $1`,
      [params.batchId]
    );

    const accepted = itemsRes.rows.filter((i) => i.item_status === "accepted" || i.item_status === "collected");
    const rejected = itemsRes.rows.filter((i) => i.item_status === "rejected");

    if (params.outcome === "failed" || params.outcome === "rescheduled") {
      const assignStatus = params.outcome === "failed" ? "Failed" : "Rescheduled";
      await tx.query(
        `UPDATE collection_assignments
         SET status = $1,
             failure_reason = CASE WHEN $1 = 'Failed' THEN $2 ELSE failure_reason END,
             reschedule_reason = CASE WHEN $1 = 'Rescheduled' THEN $2 ELSE reschedule_reason END,
             scheduled_date = COALESCE($3, scheduled_date),
             notes = $2,
             updated_at = NOW()
         WHERE batch_id = $4`,
        [assignStatus, params.notes || "Operational reschedule/failure", params.rescheduleDate || null, params.batchId]
      );
      await tx.query(
        `UPDATE batches
         SET status = $1,
             preferred_date = COALESCE($2, preferred_date),
             notes = COALESCE($3, notes),
             updated_at = NOW()
         WHERE id = $4`,
        [params.outcome, params.rescheduleDate || null, params.notes || null, params.batchId]
      );
      await tx.query(
        "UPDATE agents SET availability_status = 'available', updated_at = NOW() WHERE id = $1",
        [params.agentId]
      );
      return {
        batchId: params.batchId,
        status: params.outcome,
        acceptedCount: accepted.length,
        rejectedCount: rejected.length,
        settlementsCreated: 0,
      };
    }

    // Mark accepted items as collected
    for (const acc of accepted) {
      await tx.query(
        "UPDATE devices SET status = 'collected', updated_at = NOW() WHERE id = $1",
        [acc.device_id]
      );
      await tx.query(
        "UPDATE batch_items SET item_status = 'collected', updated_at = NOW() WHERE batch_id = $1 AND device_id = $2",
        [params.batchId, acc.device_id]
      );
      await recordEvent(tx, {
        eventType: "DeviceCollected",
        aggregateType: "device",
        aggregateId: acc.device_id,
        idempotencyKey: `collected:${params.batchId}:${acc.device_id}`,
        payload: { batchId: params.batchId, deviceCode: acc.device_code },
      });
    }

    const finalStatus =
      params.outcome === "partially_collected" || rejected.length > 0
        ? accepted.length > 0
          ? "partially_collected"
          : "completed"
        : "completed";
    const assignStatus = finalStatus === "partially_collected" ? "Partially Collected" : "Completed";
    const verifiedTotal = accepted.reduce(
      (s, i) => s + Number(i.final_value ?? i.estimated_value),
      0
    );

    await tx.query(
      `UPDATE batches
       SET status = $1,
           accepted_devices = $2,
           rejected_devices = $3,
           verified_value = $4,
           completed_at = NOW(),
           notes = COALESCE($5, notes),
           updated_at = NOW()
       WHERE id = $6`,
      [finalStatus, accepted.length, rejected.length, verifiedTotal, params.notes || null, params.batchId]
    );

    await tx.query(
      `UPDATE collection_assignments
       SET status = $1, completed_at = NOW(), notes = COALESCE($2, notes), updated_at = NOW()
       WHERE batch_id = $3`,
      [assignStatus, params.notes || null, params.batchId]
    );

    await tx.query(
      `UPDATE agents
       SET availability_status = 'available',
           current_load = GREATEST(0, current_load - $1),
           completed_pickups = completed_pickups + 1,
           updated_at = NOW()
       WHERE id = $2`,
      [batch.total_devices, params.agentId]
    );

    await recordEvent(tx, {
      eventType: "BatchCompleted",
      aggregateType: "batch",
      aggregateId: params.batchId,
      idempotencyKey: `batch-completed:${params.batchId}`,
      payload: {
        batchId: params.batchId,
        batchCode: batch.batch_code,
        acceptedCount: accepted.length,
        rejectedCount: rejected.length,
        verifiedValue: verifiedTotal,
      },
    });

    // Generate idempotent per-vendor settlement records for accepted devices
    const byVendor = new Map<string, typeof itemsRes.rows>();
    for (const item of itemsRes.rows) {
      const list = byVendor.get(item.vendor_id) ?? [];
      list.push(item);
      byVendor.set(item.vendor_id, list);
    }

    let settlementsCreated = 0;
    for (const [vendorId, vItems] of byVendor.entries()) {
      const vAccepted = vItems.filter(
        (i) => i.item_status === "accepted" || i.item_status === "collected"
      );
      const vRejected = vItems.filter((i) => i.item_status === "rejected");
      if (vAccepted.length === 0) continue;

      const estVal = vItems.reduce((s, i) => s + Number(i.estimated_value), 0);
      const verVal = vAccepted.reduce((s, i) => s + Number(i.final_value ?? i.estimated_value), 0);
      const settlementId = crypto.randomUUID();
      const settlementCode = `STL-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const txRef = `SIM-TXN-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const idemKey = `settlement:${vendorId}:${params.batchId}`;

      const insertRes = await tx.query<{ id: string }>(
        `INSERT INTO settlements (
          id, settlement_code, vendor_id, batch_id, estimated_value,
          final_verified_value, accepted_count, rejected_count, settlement_amount,
          status, transaction_ref, idempotency_key, gateway_mode, notes
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',$10,$11,'SIMULATED_GATEWAY',$12)
        ON CONFLICT (vendor_id, batch_id) DO NOTHING
        RETURNING id`,
        [
          settlementId,
          settlementCode,
          vendorId,
          params.batchId,
          estVal,
          verVal,
          vAccepted.length,
          vRejected.length,
          verVal,
          txRef,
          idemKey,
          `Simulated settlement awaiting Cashify Admin approval for batch ${batch.batch_code}.`,
        ]
      );

      if (insertRes.rowCount > 0) {
        settlementsCreated++;
        for (const acc of vAccepted) {
          await tx.query(
            `INSERT INTO settlement_items (id, settlement_id, device_id, device_code, agreed_amount, item_status)
             VALUES ($1, $2, $3, $4, $5, 'included')
             ON CONFLICT (settlement_id, device_id) DO NOTHING`,
            [
              crypto.randomUUID(),
              settlementId,
              acc.device_id,
              acc.device_code,
              Number(acc.final_value ?? acc.estimated_value),
            ]
          );
        }

        await recordEvent(tx, {
          eventType: "SettlementCreated",
          aggregateType: "settlement",
          aggregateId: settlementId,
          idempotencyKey: `evt-settlement-created:${settlementId}`,
          payload: {
            settlementId,
            settlementCode,
            vendorId,
            batchId: params.batchId,
            amount: verVal,
          },
        });

        await createNotification(tx, {
          userId: vItems[0].user_id,
          title: `Collection Complete: ${batch.batch_code}`,
          message: `${vAccepted.length} accepted device(s) verified at ₹${verVal.toLocaleString("en-IN")}. Settlement ${settlementCode} is pending admin approval.`,
          type: "success",
          link: "/vendor/payments",
        });
      }
    }

    await recordAuditLog(tx, {
      actorUserId: params.actorUserId,
      actorRole: "agent",
      action: "COLLECTION_COMPLETED",
      entityType: "batch",
      entityId: params.batchId,
      details: {
        outcome: finalStatus,
        acceptedCount: accepted.length,
        rejectedCount: rejected.length,
        verifiedTotal,
        settlementsCreated,
      },
    });

    return {
      batchId: params.batchId,
      status: finalStatus,
      acceptedCount: accepted.length,
      rejectedCount: rejected.length,
      verifiedTotal,
      settlementsCreated,
    };
  });
}
