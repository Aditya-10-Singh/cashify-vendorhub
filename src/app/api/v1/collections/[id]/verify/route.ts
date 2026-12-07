import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireRole } from "@/lib/auth";
import { verifyDeviceInBatch } from "@/services/collection";

const verifySchema = z.object({
  deviceId: z.string().min(1),
  actualCondition: z.enum(["like_new", "good", "fair", "poor"]),
  screenOk: z.boolean().default(true),
  batteryOk: z.boolean().default(true),
  functionalOk: z.boolean().default(true),
  identifierVerified: z.boolean().default(true),
  ownershipVerified: z.boolean().default(true),
  riskStatus: z.enum(["clear", "flagged", "manual_review_required"]).default("clear"),
  decision: z.enum(["accepted", "rejected", "manual_review"]),
  finalValuation: z.coerce.number().min(0).max(500000),
  discrepancyNotes: z.string().max(400).optional(),
  rejectionReason: z.string().max(400).optional(),
  inspectionPhotos: z.array(z.string().max(500000)).max(3).optional(),
  verificationCode: z.string().trim().regex(/^\d{6}$/).optional(),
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

    const body = await req.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid verification payload", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const result = await verifyDeviceInBatch({
      batchId: id,
      agentId: session.agentId,
      actorUserId: session.userId,
      ...parsed.data,
    });

    return NextResponse.json({ verification: result });
  } catch (err) {
    return handleApiError(err);
  }
}
