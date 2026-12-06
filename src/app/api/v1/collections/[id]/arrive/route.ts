import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/auth";
import { markArrivalWorkflow } from "@/services/collection";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["agent"]);
    const { id } = await context.params;
    if (!session.agentId) {
      return NextResponse.json({ error: "Agent profile not found." }, { status: 400 });
    }

    await markArrivalWorkflow(id, session.agentId, session.userId);
    return NextResponse.json({ ok: true, status: "Arrived" });
  } catch (err) {
    return handleApiError(err);
  }
}
