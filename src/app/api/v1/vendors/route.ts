import { NextRequest, NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const city = searchParams.get("city");
    const search = searchParams.get("q");

    if (session.role === "vendor") {
      const res = await query(
        `SELECT v.*, u.full_name AS owner_name, u.email, u.phone,
                b.business_name, b.business_type, b.gst_number, b.address, b.city, b.state, b.pincode,
                b.latitude, b.longitude, b.document_name, b.kyc_status, b.preferred_days, b.preferred_slot
         FROM vendors v
         JOIN users u ON u.id = v.user_id
         JOIN vendor_business_details b ON b.vendor_id = v.id
         WHERE v.id = $1 AND v.deleted_at IS NULL`,
        [session.vendorId]
      );
      return NextResponse.json({ vendors: res.rows });
    }

    if (session.role === "agent") {
      // Agents can only view vendors linked to their assigned batches
      const res = await query(
        `SELECT DISTINCT v.id, v.vendor_code, v.cluster_zone, v.rating,
                u.full_name AS owner_name, u.phone,
                b.business_name, b.address, b.city, b.pincode, b.latitude, b.longitude, b.preferred_slot
         FROM vendors v
         JOIN users u ON u.id = v.user_id
         JOIN vendor_business_details b ON b.vendor_id = v.id
         JOIN batch_items bi ON bi.vendor_id = v.id
         JOIN batches bt ON bt.id = bi.batch_id
         WHERE bt.assigned_agent_id = $1`,
        [session.agentId]
      );
      return NextResponse.json({ vendors: res.rows });
    }

    const conditions = ["v.deleted_at IS NULL"];
    const params: unknown[] = [];

    if (status && status !== "all") {
      params.push(status);
      conditions.push(`v.approval_status = $${params.length}`);
    }
    if (city && city !== "all") {
      params.push(city);
      conditions.push(`b.city = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(b.business_name ILIKE $${params.length} OR u.full_name ILIKE $${params.length} OR v.vendor_code ILIKE $${params.length} OR v.cluster_zone ILIKE $${params.length})`
      );
    }

    const res = await query(
      `SELECT v.*, u.full_name AS owner_name, u.email, u.phone,
              b.business_name, b.business_type, b.gst_number, b.address, b.city, b.state, b.pincode,
              b.latitude, b.longitude, b.document_name, b.kyc_status, b.preferred_days, b.preferred_slot,
              COUNT(d.id) FILTER (WHERE d.deleted_at IS NULL)::int AS total_devices,
              COUNT(d.id) FILTER (WHERE d.status = 'eligible' AND d.batch_id IS NULL AND d.deleted_at IS NULL)::int AS eligible_devices,
              COALESCE(SUM(d.estimated_value) FILTER (WHERE d.status = 'eligible' AND d.batch_id IS NULL AND d.deleted_at IS NULL), 0)::int AS eligible_value
       FROM vendors v
       JOIN users u ON u.id = v.user_id
       JOIN vendor_business_details b ON b.vendor_id = v.id
       LEFT JOIN devices d ON d.vendor_id = v.id
       WHERE ${conditions.join(" AND ")}
       GROUP BY v.id, u.full_name, u.email, u.phone, b.id
       ORDER BY v.created_at DESC`,
      params
    );

    return NextResponse.json({ vendors: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH() {
  return NextResponse.json({ error: "Use /api/v1/vendors/:id or /api/v1/vendors/:id/approval" }, { status: 400 });
}
