import { NextRequest, NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireSession } from "@/lib/auth";

export async function GET() {
  try {
    const session = await requireSession();
    const res = await query(
      `SELECT * FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 30`,
      [session.userId]
    );
    return NextResponse.json({ notifications: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = (await req.json().catch(() => ({}))) as { id?: string; markAll?: boolean };
    if (body.markAll) {
      await query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1", [session.userId]);
    } else if (body.id) {
      await query("UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2", [
        body.id,
        session.userId,
      ]);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
