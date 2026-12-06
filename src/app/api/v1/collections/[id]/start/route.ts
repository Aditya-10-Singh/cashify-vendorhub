import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/auth";
import { startCollectionWorkflow } from "@/services/collection";
import { query } from "@/db/client";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["agent"]);
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as { acceptOnly?: boolean };

    if (!session.agentId) {
      return NextResponse.json({ error: "Agent profile not found." }, { status: 400 });
    }

    if (body.acceptOnly) {
      const check = await query("SELECT id FROM collection_assignments WHERE batch_id = $1 AND agent_id = $2", [
        id,
        session.agentId,
      ]);
      if (check.rows.length === 0) {
        return NextResponse.json({ error: "Forbidden: Batch not assigned to you." }, { status: 403 });
      }
      await query("UPDATE collection_assignments SET status = 'Accepted', updated_at = NOW() WHERE batch_id = $1", [id]);
      await query("UPDATE batches SET status = 'accepted', updated_at = NOW() WHERE id = $1", [id]);
      return NextResponse.json({ ok: true, status: "Accepted" });
    }

    await startCollectionWorkflow(id, session.agentId, session.userId);
    return NextResponse.json({ ok: true, status: "En Route" });
  } catch (err) {
    return handleApiError(err);
  }
}
