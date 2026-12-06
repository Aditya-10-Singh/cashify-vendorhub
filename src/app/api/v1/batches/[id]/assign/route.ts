import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/auth";
import { assignAgentToBatch } from "@/services/aggregation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["admin"]);
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as {
      agentId?: string;
      scheduledDate?: string;
    };

    const result = await assignAgentToBatch({
      batchId: id,
      agentId: body.agentId || undefined,
      scheduledDate: body.scheduledDate || undefined,
      actorUserId: session.userId,
      actorRole: "admin",
    });

    return NextResponse.json({ assignment: result });
  } catch (err) {
    return handleApiError(err);
  }
}
