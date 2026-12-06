import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/db/client";
import { handleApiError, requireSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/events";

const updateVendorSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  phone: z.string().min(8).max(20).optional(),
  businessName: z.string().min(2).max(120).optional(),
  businessType: z.string().min(2).max(60).optional(),
  gstNumber: z.string().max(30).optional().nullable(),
  address: z.string().min(4).max(300).optional(),
  city: z.string().min(2).max(60).optional(),
  state: z.string().max(60).optional(),
  pincode: z.string().min(4).max(12).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  preferredSlot: z.string().max(60).optional(),
  preferredDays: z.array(z.string()).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;

    if (session.role === "vendor" && session.vendorId !== id) {
      return NextResponse.json({ error: "Forbidden: Cannot inspect another vendor's profile." }, { status: 403 });
    }
    if (session.role === "agent") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const res = await query(
      `SELECT v.*, u.full_name AS owner_name, u.email, u.phone,
              b.business_name, b.business_type, b.gst_number, b.address, b.city, b.state, b.pincode,
              b.latitude, b.longitude, b.document_name, b.kyc_status, b.preferred_days, b.preferred_slot
       FROM vendors v
       JOIN users u ON u.id = v.user_id
       JOIN vendor_business_details b ON b.vendor_id = v.id
       WHERE v.id = $1 AND v.deleted_at IS NULL`,
      [id]
    );
    if (res.rows.length === 0) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }
    return NextResponse.json({ vendor: res.rows[0] });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;

    if (session.role === "agent") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (session.role === "vendor" && session.vendorId !== id) {
      return NextResponse.json({ error: "Forbidden: Cannot edit another vendor's profile." }, { status: 403 });
    }

    const body = await req.json();
    const parsed = updateVendorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, { status: 400 });
    }
    const d = parsed.data;

    await withTransaction(async (tx) => {
      const vRes = await tx.query<{ user_id: string }>(
        "SELECT user_id FROM vendors WHERE id = $1 AND deleted_at IS NULL",
        [id]
      );
      if (vRes.rows.length === 0) {
        throw Object.assign(new Error("Vendor not found"), { status: 404 });
      }
      const userId = vRes.rows[0].user_id;

      if (d.fullName || d.phone) {
        await tx.query(
          `UPDATE users
           SET full_name = COALESCE($1, full_name),
               phone = COALESCE($2, phone),
               updated_at = NOW()
           WHERE id = $3`,
          [d.fullName ?? null, d.phone ?? null, userId]
        );
      }

      await tx.query(
        `UPDATE vendor_business_details
         SET business_name = COALESCE($1, business_name),
             business_type = COALESCE($2, business_type),
             gst_number = COALESCE($3, gst_number),
             address = COALESCE($4, address),
             city = COALESCE($5, city),
             state = COALESCE($6, state),
             pincode = COALESCE($7, pincode),
             latitude = COALESCE($8, latitude),
             longitude = COALESCE($9, longitude),
             preferred_slot = COALESCE($10, preferred_slot),
             preferred_days = COALESCE($11::jsonb, preferred_days),
             updated_at = NOW()
         WHERE vendor_id = $12`,
        [
          d.businessName ?? null,
          d.businessType ?? null,
          d.gstNumber === undefined ? null : d.gstNumber,
          d.address ?? null,
          d.city ?? null,
          d.state ?? null,
          d.pincode ?? null,
          d.latitude ?? null,
          d.longitude ?? null,
          d.preferredSlot ?? null,
          d.preferredDays ? JSON.stringify(d.preferredDays) : null,
          id,
        ]
      );

      await recordAuditLog(tx, {
        actorUserId: session.userId,
        actorRole: session.role,
        action: "VENDOR_PROFILE_UPDATED",
        entityType: "vendor",
        entityId: id,
        details: d,
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
