import { NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";

export async function GET() {
  try {
    await requireRole(["admin"]);
    const res = await query(
      `SELECT a.*, u.full_name, u.email, u.is_active,
              COUNT(b.id) FILTER (WHERE b.status IN ('assigned','accepted','en_route','arrived','verification_in_progress'))::int AS active_batches,
              COUNT(b.id) FILTER (WHERE b.status IN ('completed','partially_collected'))::int AS completed_batches
       FROM agents a
       JOIN users u ON u.id = a.user_id
       LEFT JOIN batches b ON b.assigned_agent_id = a.id
       GROUP BY a.id, u.full_name, u.email, u.is_active
       ORDER BY a.employee_code ASC`
    );
    return NextResponse.json({ agents: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}
