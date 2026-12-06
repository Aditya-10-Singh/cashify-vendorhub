import { NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";

export async function GET() {
  try {
    const session = await requireRole(["agent"]);
    if (!session.agentId) {
      return NextResponse.json({ error: "Agent profile missing." }, { status: 400 });
    }

    const res = await query(
      `SELECT ca.*, b.batch_code, b.status AS batch_status, b.total_devices, b.accepted_devices,
              b.rejected_devices, b.estimated_value, b.verified_value, b.cluster_zone,
              b.collection_address, b.collection_lat, b.collection_lng, b.preferred_date,
              b.preferred_slot, c.name AS category_name, c.slug AS category_slug,
              c.verification_checklist, c.logistics_type
       FROM collection_assignments ca
       JOIN batches b ON b.id = ca.batch_id
       JOIN categories c ON c.id = b.category_id
       WHERE ca.agent_id = $1
       ORDER BY
         CASE WHEN ca.status IN ('Completed','Failed') THEN 1 ELSE 0 END ASC,
         ca.created_at DESC`,
      [session.agentId]
    );

    return NextResponse.json({ assignments: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}
