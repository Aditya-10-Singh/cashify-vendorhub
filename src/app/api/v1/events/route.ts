import { NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";

export async function GET() {
  try {
    await requireRole(["admin"]);
    const eventsRes = await query(
      `SELECT * FROM collection_events
       ORDER BY created_at DESC
       LIMIT 100`
    );
    const auditRes = await query(
      `SELECT a.*, u.full_name AS actor_name, u.email AS actor_email
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_user_id
       ORDER BY a.created_at DESC
       LIMIT 80`
    );
    return NextResponse.json({
      events: eventsRes.rows,
      auditLogs: auditRes.rows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
