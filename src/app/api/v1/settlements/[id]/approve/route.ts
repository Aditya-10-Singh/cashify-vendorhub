import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireRole } from "@/lib/auth";
import { approveAndProcessSettlement } from "@/services/settlement";

const approveSchema = z.object({
  action: z.enum(["approve", "hold", "dispute", "fail", "retry"]).default("approve"),
  notes: z.string().max(400).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["admin"]);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid settlement action" }, { status: 400 });
    }

    const result = await approveAndProcessSettlement({
      settlementId: id,
      adminUserId: session.userId,
      action: parsed.data.action,
      notes: parsed.data.notes,
    });

    return NextResponse.json({ result });
  } catch (err) {
    return handleApiError(err);
  }
}
