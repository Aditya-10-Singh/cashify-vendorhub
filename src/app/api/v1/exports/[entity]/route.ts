import { NextRequest, NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";
import { sanitizeCsvCell } from "@/lib/security";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  try {
    await requireRole(["admin"]);
    const { entity } = await context.params;

    let headers: string[] = [];
    let rows: Array<Record<string, unknown>> = [];

    if (entity === "vendors") {
      headers = ["vendor_code", "business_name", "owner_name", "email", "city", "cluster_zone", "approval_status", "kyc_status"];
      const res = await query(
        `SELECT v.vendor_code, b.business_name, u.full_name AS owner_name, u.email, b.city,
                v.cluster_zone, v.approval_status, b.kyc_status
         FROM vendors v
         JOIN users u ON u.id = v.user_id
         JOIN vendor_business_details b ON b.vendor_id = v.id
         WHERE v.deleted_at IS NULL
         ORDER BY v.created_at DESC`
      );
      rows = res.rows;
    } else if (entity === "devices") {
      headers = ["device_code", "business_name", "category", "brand", "model", "condition", "status", "estimated_value", "final_value", "identifier_masked"];
      const res = await query(
        `SELECT d.device_code, b.business_name, c.name AS category, d.brand, d.model, d.condition,
                d.status, d.estimated_value, d.final_value, d.identifier_masked
         FROM devices d
         JOIN categories c ON c.id = d.category_id
         JOIN vendor_business_details b ON b.vendor_id = d.vendor_id
         WHERE d.deleted_at IS NULL
         ORDER BY d.created_at DESC`
      );
      rows = res.rows;
    } else if (entity === "batches") {
      headers = ["batch_code", "cluster_zone", "category", "status", "total_devices", "accepted_devices", "rejected_devices", "estimated_value", "verified_value", "creation_mode"];
      const res = await query(
        `SELECT bt.batch_code, bt.cluster_zone, c.name AS category, bt.status, bt.total_devices,
                bt.accepted_devices, bt.rejected_devices, bt.estimated_value, bt.verified_value, bt.creation_mode
         FROM batches bt
         JOIN categories c ON c.id = bt.category_id
         ORDER BY bt.created_at DESC`
      );
      rows = res.rows;
    } else if (entity === "collections") {
      headers = ["batch_code", "agent_code", "agent_name", "status", "estimated_distance_km", "estimated_duration_min", "pickup_cost_estimate", "scheduled_date"];
      const res = await query(
        `SELECT bt.batch_code, a.employee_code AS agent_code, u.full_name AS agent_name,
                ca.status, ca.estimated_distance_km, ca.estimated_duration_min, ca.pickup_cost_estimate, ca.scheduled_date
         FROM collection_assignments ca
         JOIN batches bt ON bt.id = ca.batch_id
         JOIN agents a ON a.id = ca.agent_id
         JOIN users u ON u.id = a.user_id
         ORDER BY ca.created_at DESC`
      );
      rows = res.rows;
    } else if (entity === "settlements") {
      headers = ["settlement_code", "business_name", "batch_code", "accepted_count", "rejected_count", "settlement_amount", "status", "transaction_ref", "gateway_mode"];
      const res = await query(
        `SELECT s.settlement_code, b.business_name, bt.batch_code, s.accepted_count, s.rejected_count,
                s.settlement_amount, s.status, s.transaction_ref, s.gateway_mode
         FROM settlements s
         JOIN batches bt ON bt.id = s.batch_id
         JOIN vendor_business_details b ON b.vendor_id = s.vendor_id
         ORDER BY s.created_at DESC`
      );
      rows = res.rows;
    } else {
      return NextResponse.json({ error: "Unsupported export entity" }, { status: 400 });
    }

    const csvLines = [
      headers.map(sanitizeCsvCell).join(","),
      ...rows.map((r) => headers.map((h) => sanitizeCsvCell(r[h])).join(",")),
    ];

    return new NextResponse(csvLines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="cashify-vendorhub-${entity}.csv"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
