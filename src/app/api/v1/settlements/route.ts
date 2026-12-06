import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { query, withTransaction } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";
import { recordAuditLog, recordEvent } from "@/lib/events";

export async function GET(req: NextRequest) {
  try {
    const session = await requireRole(["vendor", "admin"]);
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");

    const conditions = ["1=1"];
    const params: unknown[] = [];

    if (session.role === "vendor") {
      params.push(session.vendorId);
      conditions.push(`s.vendor_id = $${params.length}`);
    }
    if (status && status !== "all") {
      params.push(status);
      conditions.push(`s.status = $${params.length}`);
    }

    const res = await query(
      `SELECT s.*, b.batch_code, b.cluster_zone, vbd.business_name, v.vendor_code,
              u.full_name AS approved_by_name
       FROM settlements s
       JOIN batches b ON b.id = s.batch_id
       JOIN vendors v ON v.id = s.vendor_id
       JOIN vendor_business_details vbd ON vbd.vendor_id = v.id
       LEFT JOIN users u ON u.id = s.approved_by
       WHERE ${conditions.join(" AND ")}
       ORDER BY s.created_at DESC`,
      params
    );

    return NextResponse.json({ settlements: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(["admin"]);
    const body = (await req.json()) as { batchId: string; vendorId: string };
    if (!body.batchId || !body.vendorId) {
      return NextResponse.json({ error: "batchId and vendorId are required." }, { status: 400 });
    }

    const result = await withTransaction(async (tx) => {
      const itemsRes = await tx.query<{
        device_id: string;
        device_code: string;
        estimated_value: number;
        final_value: number | null;
        item_status: string;
      }>(
        `SELECT bi.device_id, d.device_code, d.estimated_value, d.final_value, bi.item_status
         FROM batch_items bi
         JOIN devices d ON d.id = bi.device_id
         WHERE bi.batch_id = $1 AND bi.vendor_id = $2`,
        [body.batchId, body.vendorId]
      );

      const accepted = itemsRes.rows.filter(
        (i) => i.item_status === "accepted" || i.item_status === "collected"
      );
      if (accepted.length === 0) {
        throw Object.assign(new Error("No accepted devices found for settlement."), { status: 400 });
      }

      const est = itemsRes.rows.reduce((s, i) => s + Number(i.estimated_value), 0);
      const ver = accepted.reduce((s, i) => s + Number(i.final_value ?? i.estimated_value), 0);
      const id = crypto.randomUUID();
      const code = `STL-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const txRef = `SIM-TXN-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

      const ins = await tx.query<{ id: string }>(
        `INSERT INTO settlements (
          id, settlement_code, vendor_id, batch_id, estimated_value, final_verified_value,
          accepted_count, rejected_count, settlement_amount, status, transaction_ref,
          idempotency_key, gateway_mode
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',$10,$11,'SIMULATED_GATEWAY')
        ON CONFLICT (vendor_id, batch_id) DO NOTHING
        RETURNING id`,
        [
          id,
          code,
          body.vendorId,
          body.batchId,
          est,
          ver,
          accepted.length,
          itemsRes.rows.length - accepted.length,
          ver,
          txRef,
          `settlement:${body.vendorId}:${body.batchId}`,
        ]
      );

      if (ins.rowCount === 0) {
        throw Object.assign(new Error("Settlement already exists for this vendor and batch (duplicate prevented)."), {
          status: 409,
        });
      }

      for (const acc of accepted) {
        await tx.query(
          `INSERT INTO settlement_items (id, settlement_id, device_id, device_code, agreed_amount)
           VALUES ($1,$2,$3,$4,$5)`,
          [crypto.randomUUID(), id, acc.device_id, acc.device_code, Number(acc.final_value ?? acc.estimated_value)]
        );
      }

      await recordEvent(tx, {
        eventType: "SettlementCreated",
        aggregateType: "settlement",
        aggregateId: id,
        idempotencyKey: `evt-stl-${id}`,
        payload: { settlementCode: code, amount: ver },
      });

      await recordAuditLog(tx, {
        actorUserId: session.userId,
        actorRole: "admin",
        action: "SETTLEMENT_CREATED",
        entityType: "settlement",
        entityId: id,
        details: { settlementCode: code, amount: ver },
      });

      return { id, settlementCode: code, amount: ver };
    });

    return NextResponse.json({ settlement: result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
