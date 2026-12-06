import { NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireSession } from "@/lib/auth";

export async function GET() {
  try {
    const session = await requireSession();
    const userRes = await query<{
      id: string;
      email: string;
      full_name: string;
      phone: string;
      role: string;
    }>("SELECT id, email, full_name, phone, role FROM users WHERE id = $1", [session.userId]);

    const user = userRes.rows[0];
    let vendorProfile = null;
    let agentProfile = null;

    if (session.role === "vendor" && session.vendorId) {
      const vRes = await query(
        `SELECT v.*, b.business_name, b.business_type, b.gst_number, b.address, b.city, b.state,
                b.pincode, b.latitude, b.longitude, b.document_name, b.kyc_status, b.preferred_days, b.preferred_slot
         FROM vendors v
         JOIN vendor_business_details b ON b.vendor_id = v.id
         WHERE v.id = $1`,
        [session.vendorId]
      );
      vendorProfile = vRes.rows[0] ?? null;
    } else if (session.role === "agent" && session.agentId) {
      const aRes = await query("SELECT * FROM agents WHERE id = $1", [session.agentId]);
      agentProfile = aRes.rows[0] ?? null;
    }

    const notifRes = await query<{ unread_count: string }>(
      "SELECT COUNT(*)::text AS unread_count FROM notifications WHERE user_id = $1 AND is_read = FALSE",
      [session.userId]
    );

    return NextResponse.json({
      user: {
        ...user,
        vendorId: session.vendorId ?? null,
        agentId: session.agentId ?? null,
      },
      vendorProfile,
      agentProfile,
      unreadNotifications: Number(notifRes.rows[0]?.unread_count ?? "0"),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
