import { NextRequest, NextResponse } from "next/server";
import { query, withTransaction } from "@/db/client";
import { handleApiError, requireRole, requireSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/events";

export async function GET() {
  try {
    await requireSession();
    const res = await query<{ key: string; value: unknown; description: string; updated_at: string }>(
      "SELECT key, value, description, updated_at FROM system_settings ORDER BY key ASC"
    );
    const map: Record<string, unknown> = {};
    for (const row of res.rows) {
      map[row.key] = row.value;
    }
    return NextResponse.json({ settings: map, entries: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireRole(["admin"]);
    const body = await req.json();
    const { key, value } = body as { key: string; value: Record<string, unknown> };
    if (!key || !value || typeof value !== "object") {
      return NextResponse.json({ error: "Setting key and object value are required." }, { status: 400 });
    }

    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO system_settings (key, value, description, updated_by, updated_at)
         VALUES ($1, $2::jsonb, 'Admin configured rule', $3, NOW())
         ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
        [key, JSON.stringify(value), session.userId]
      );
      await recordAuditLog(tx, {
        actorUserId: session.userId,
        actorRole: "admin",
        action: "SYSTEM_SETTING_UPDATED",
        entityType: "system_settings",
        entityId: key,
        details: value,
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
