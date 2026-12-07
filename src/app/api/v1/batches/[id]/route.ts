import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/db/client";
import { handleApiError, requireSession } from "@/lib/auth";
import { decryptIdentifier } from "@/lib/security";
import { recordAuditLog } from "@/lib/events";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;

    const batchRes = await query<{
      id: string;
      assigned_agent_id: string | null;
      [key: string]: unknown;
    }>(
      `SELECT b.*, c.name AS category_name, c.slug AS category_slug, c.verification_checklist, c.logistics_type,
              a.employee_code AS agent_code, au.full_name AS agent_name, au.phone AS agent_phone,
              ca.status AS assignment_status, ca.route_sequence, ca.estimated_distance_km,
              ca.estimated_duration_min, ca.pickup_cost_estimate, ca.scheduled_date
       FROM batches b
       JOIN categories c ON c.id = b.category_id
       LEFT JOIN agents a ON a.id = b.assigned_agent_id
       LEFT JOIN users au ON au.id = a.user_id
       LEFT JOIN collection_assignments ca ON ca.batch_id = b.id
       WHERE b.id = $1`,
      [id]
    );
    const batch = batchRes.rows[0];
    if (!batch) return NextResponse.json({ error: "Batch not found" }, { status: 404 });

    if (session.role === "agent" && batch.assigned_agent_id !== session.agentId) {
      return NextResponse.json({ error: "Forbidden: Batch is not assigned to you." }, { status: 403 });
    }
    if (session.role === "vendor") {
      const ownCheck = await query(
        "SELECT id FROM batch_items WHERE batch_id = $1 AND vendor_id = $2 LIMIT 1",
        [id, session.vendorId]
      );
      if (ownCheck.rows.length === 0) {
        return NextResponse.json({ error: "Forbidden: You do not have devices in this batch." }, { status: 403 });
      }
    }

    const itemsRes = await query<{
      device_id: string;
      vendor_id: string;
      identifier_encrypted: string | null;
      [key: string]: unknown;
    }>(
      `SELECT bi.*, d.device_code, d.brand, d.model, d.condition, d.estimated_value, d.final_value,
              d.status AS device_status, d.identifier_masked, d.verification_code, d.identifier_encrypted,
              d.attributes, d.ownership_declared, d.invoice_available,
              d.fraud_risk_level, d.fraud_risk_score, d.fraud_notes,
              vbd.business_name, vbd.address, vbd.city, vbd.latitude, vbd.longitude
       FROM batch_items bi
       JOIN devices d ON d.id = bi.device_id
       JOIN vendor_business_details vbd ON vbd.vendor_id = bi.vendor_id
       WHERE bi.batch_id = $1
       ORDER BY bi.sequence_order ASC`,
      [id]
    );

    const canReveal = session.role === "admin" || session.role === "agent";
    const items = itemsRes.rows
      .filter((it) => (session.role === "vendor" ? it.vendor_id === session.vendorId : true))
      .map(({ identifier_encrypted, ...rest }) => ({
        ...rest,
        identifier_for_verification: canReveal ? decryptIdentifier(identifier_encrypted) : undefined,
      }));

    const verRes = await query(
      `SELECT vr.*, d.device_code
       FROM verification_records vr
       JOIN devices d ON d.id = vr.device_id
       WHERE vr.batch_id = $1
       ORDER BY vr.created_at DESC`,
      [id]
    );

    return NextResponse.json({ batch, items, verifications: verRes.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchBatchSchema = z.object({
  preferredDate: z.string().optional(),
  preferredSlot: z.string().optional(),
  notes: z.string().max(400).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid schedule update" }, { status: 400 });
    }
    const d = parsed.data;

    if (session.role === "vendor") {
      const own = await query("SELECT id FROM batch_items WHERE batch_id = $1 AND vendor_id = $2 LIMIT 1", [
        id,
        session.vendorId,
      ]);
      if (own.rows.length === 0) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    await withTransaction(async (tx) => {
      await tx.query(
        `UPDATE batches
         SET preferred_date = COALESCE($1, preferred_date),
             preferred_slot = COALESCE($2, preferred_slot),
             notes = COALESCE($3, notes),
             updated_at = NOW()
         WHERE id = $4 AND status IN ('pending', 'assigned', 'accepted', 'rescheduled')`,
        [d.preferredDate ?? null, d.preferredSlot ?? null, d.notes ?? null, id]
      );
      await tx.query(
        `UPDATE collection_assignments
         SET scheduled_date = COALESCE($1, scheduled_date), updated_at = NOW()
         WHERE batch_id = $2`,
        [d.preferredDate ?? null, id]
      );
      await recordAuditLog(tx, {
        actorUserId: session.userId,
        actorRole: session.role,
        action: "BATCH_RESCHEDULED",
        entityType: "batch",
        entityId: id,
        details: d,
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
