import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/auth";
import { completeCollectionBatch } from "@/services/collection";
import { query } from "@/db/client";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["agent", "admin"]);
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as {
      outcome?: "completed" | "partially_collected" | "failed" | "rescheduled";
      notes?: string;
      rescheduleDate?: string;
    };

    let agentId = session.agentId;
    if (session.role === "admin" && !agentId) {
      const bRes = await query<{ assigned_agent_id: string | null }>(
        "SELECT assigned_agent_id FROM batches WHERE id = $1",
        [id]
      );
      agentId = bRes.rows[0]?.assigned_agent_id ?? null;
    }
    if (!agentId) {
      return NextResponse.json({ error: "No agent assigned to close this batch." }, { status: 400 });
    }

    const result = await completeCollectionBatch({
      batchId: id,
      agentId,
      actorUserId: session.userId,
      outcome: body.outcome || "completed",
      notes: body.notes,
      rescheduleDate: body.rescheduleDate,
    });

    return NextResponse.json({ result });
  } catch (err) {
    return handleApiError(err);
  }
}
