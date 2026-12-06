import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";
import { createNotification, recordAuditLog, recordEvent } from "@/lib/events";

const approvalSchema = z.object({
  action: z.enum(["approve", "reject", "suspend", "reactivate"]),
  reason: z.string().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["admin"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = approvalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid approval payload." }, { status: 400 });
    }
    const { action, reason } = parsed.data;

    const statusMap = {
      approve: "approved",
      reactivate: "approved",
      reject: "rejected",
      suspend: "suspended",
    } as const;
    const nextStatus = statusMap[action];
    const nextKyc = nextStatus === "approved" ? "verified" : nextStatus === "rejected" ? "rejected" : "submitted";

    const updated = await withTransaction(async (tx) => {
      const vRes = await tx.query<{ id: string; user_id: string; vendor_code: string }>(
        "SELECT id, user_id, vendor_code FROM vendors WHERE id = $1 AND deleted_at IS NULL",
        [id]
      );
      const vendor = vRes.rows[0];
      if (!vendor) {
        throw Object.assign(new Error("Vendor not found"), { status: 404 });
      }

      await tx.query(
        `UPDATE vendors
         SET approval_status = $1,
             rejection_reason = $2,
             approved_by = CASE WHEN $1 = 'approved' THEN $3 ELSE approved_by END,
             approved_at = CASE WHEN $1 = 'approved' THEN NOW() ELSE approved_at END,
             updated_at = NOW()
         WHERE id = $4`,
        [nextStatus, reason || null, session.userId, id]
      );

      await tx.query(
        "UPDATE vendor_business_details SET kyc_status = $1, updated_at = NOW() WHERE vendor_id = $2",
        [nextKyc, id]
      );

      if (nextStatus === "approved") {
        await recordEvent(tx, {
          eventType: "VendorApproved",
          aggregateType: "vendor",
          aggregateId: id,
          idempotencyKey: `vendor-approved:${id}:${Date.now()}`,
          payload: { vendorId: id, vendorCode: vendor.vendor_code, approvedBy: session.userId },
        });
      }

      await createNotification(tx, {
        userId: vendor.user_id,
        title: `Vendor Account ${nextStatus.replace("_", " ").toUpperCase()}`,
        message:
          nextStatus === "approved"
            ? "Your business onboarding is approved. You can now submit eligible devices for bulk batching."
            : `Your vendor account status changed to ${nextStatus}${reason ? `: ${reason}` : "."}`,
        type: nextStatus === "approved" ? "success" : "warning",
        link: "/vendor",
      });

      await recordAuditLog(tx, {
        actorUserId: session.userId,
        actorRole: "admin",
        action: `VENDOR_${action.toUpperCase()}`,
        entityType: "vendor",
        entityId: id,
        details: { nextStatus, reason },
      });

      return { id, approvalStatus: nextStatus };
    });

    return NextResponse.json({ vendor: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
