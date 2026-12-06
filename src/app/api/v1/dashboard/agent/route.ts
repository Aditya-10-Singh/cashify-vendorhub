import { NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";

export async function GET() {
  try {
    const session = await requireRole(["agent"]);
    if (!session.agentId) {
      return NextResponse.json({ error: "Agent profile missing." }, { status: 400 });
    }

    const agentRes = await query(
      `SELECT a.*, u.full_name, u.email
       FROM agents a
       JOIN users u ON u.id = a.user_id
       WHERE a.id = $1`,
      [session.agentId]
    );

    const statsRes = await query<{
      assigned_today: number;
      pending_collections: number;
      completed_collections: number;
      total_devices_collected: number;
      assigned_vendors: number;
    }>(
      `SELECT
        COUNT(*) FILTER (WHERE ca.status NOT IN ('Completed','Failed'))::int AS assigned_today,
        COUNT(*) FILTER (WHERE ca.status IN ('Assigned','Accepted','En Route','Arrived','Verification In Progress','Rescheduled'))::int AS pending_collections,
        COUNT(*) FILTER (WHERE ca.status IN ('Completed','Partially Collected'))::int AS completed_collections,
        COALESCE(SUM(b.accepted_devices) FILTER (WHERE ca.status IN ('Completed','Partially Collected')), 0)::int AS total_devices_collected,
        (SELECT COUNT(DISTINCT bi.vendor_id)::int
         FROM batch_items bi
         JOIN batches bt ON bt.id = bi.batch_id
         WHERE bt.assigned_agent_id = $1) AS assigned_vendors
       FROM collection_assignments ca
       JOIN batches b ON b.id = ca.batch_id
       WHERE ca.agent_id = $1`,
      [session.agentId]
    );

    return NextResponse.json({
      agent: agentRes.rows[0] ?? null,
      stats: statsRes.rows[0],
    });
  } catch (err) {
    return handleApiError(err);
  }
}
