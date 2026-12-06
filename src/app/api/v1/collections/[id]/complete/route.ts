import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireRole } from "@/lib/auth";
import { completeCollectionBatch } from "@/services/collection";

const completeSchema = z.object({
  outcome: z.enum(["completed", "partially_collected", "failed", "rescheduled"]).default("completed"),
  notes: z.string().max(400).optional(),
  rescheduleDate: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["agent"]);
    const { id } = await context.params;
    if (!session.agentId) {
      return NextResponse.json({ error: "Agent profile not found." }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = completeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid completion payload" }, { status: 400 });
    }

    const result = await completeCollectionBatch({
      batchId: id,
      agentId: session.agentId,
      actorUserId: session.userId,
      ...parsed.data,
    });

    return NextResponse.json({ result });
  } catch (err) {
    return handleApiError(err);
  }
}
