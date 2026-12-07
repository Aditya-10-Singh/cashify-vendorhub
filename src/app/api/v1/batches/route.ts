import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/db/client";
import { handleApiError, requireRole, requireSession } from "@/lib/auth";
import { createManualOrClusterBatch, evaluateAndAutoBatchVendor } from "@/services/aggregation";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const zone = searchParams.get("zone");

    const conditions: string[] = ["1=1"];
    const params: unknown[] = [];

    if (session.role === "vendor") {
      params.push(session.vendorId);
      conditions.push(`b.id IN (SELECT batch_id FROM batch_items WHERE vendor_id = $${params.length})`);
    } else if (session.role === "agent") {
      params.push(session.agentId);
      conditions.push(`b.assigned_agent_id = $${params.length}`);
    }

    if (status && status !== "all") {
      params.push(status);
      conditions.push(`b.status = $${params.length}`);
    }
    if (zone && zone !== "all") {
      params.push(zone);
      conditions.push(`b.cluster_zone = $${params.length}`);
    }

    const res = await query(
      `SELECT b.*,
              c.name AS category_name, c.slug AS category_slug, c.logistics_type,
              a.employee_code AS agent_code, a.base_lat AS agent_base_lat, a.base_lng AS agent_base_lng,
              au.full_name AS agent_name,
              au.phone AS agent_phone,
              ca.status AS assignment_status,
              ca.estimated_distance_km,
              ca.estimated_duration_min,
              ca.pickup_cost_estimate,
              ca.route_sequence,
              ARRAY_AGG(DISTINCT vbd.business_name) AS vendor_names
       FROM batches b
       JOIN categories c ON c.id = b.category_id
       LEFT JOIN agents a ON a.id = b.assigned_agent_id
       LEFT JOIN users au ON au.id = a.user_id
       LEFT JOIN collection_assignments ca ON ca.batch_id = b.id
       LEFT JOIN batch_items bi ON bi.batch_id = b.id
       LEFT JOIN vendor_business_details vbd ON vbd.vendor_id = bi.vendor_id
       WHERE ${conditions.join(" AND ")}
      GROUP BY b.id, c.name, c.slug, c.logistics_type, a.employee_code, a.base_lat, a.base_lng, au.full_name, au.phone,
                ca.status, ca.estimated_distance_km, ca.estimated_duration_min, ca.pickup_cost_estimate, ca.route_sequence
       ORDER BY b.created_at DESC`,
      params
    );

    return NextResponse.json({ batches: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

const createBatchSchema = z.object({
  mode: z.enum(["manual", "clustered", "auto_vendor"]).default("manual"),
  vendorId: z.string().optional(),
  categoryId: z.string().optional(),
  deviceIds: z.array(z.string()).optional(),
  clusterZone: z.string().optional(),
  preferredDate: z.string().optional(),
  preferredSlot: z.string().optional(),
  notes: z.string().max(400).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(["admin", "vendor"]);
    const body = await req.json();
    const parsed = createBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid batch request" }, { status: 400 });
    }
    const d = parsed.data;

    if (session.role === "vendor") {
      // Vendor can request a pickup / trigger manual batch for their own eligible devices
      if (!session.vendorId || !d.categoryId) {
        return NextResponse.json({ error: "Category is required to request a pickup batch." }, { status: 400 });
      }
      if (d.mode === "auto_vendor") {
        const res = await evaluateAndAutoBatchVendor(session.vendorId, d.categoryId, session.userId);
        return NextResponse.json(res, { status: res.createdBatchId ? 201 : 200 });
      }
      const eligibleRes = await query<{ id: string }>(
        `SELECT id FROM devices
         WHERE vendor_id = $1 AND category_id = $2 AND status = 'eligible' AND batch_id IS NULL AND deleted_at IS NULL`,
        [session.vendorId, d.categoryId]
      );
      const ids = d.deviceIds?.length ? d.deviceIds : eligibleRes.rows.map((r) => r.id);
      if (ids.length === 0) {
        return NextResponse.json({ error: "No eligible unbatched devices available in this category." }, { status: 400 });
      }
      const created = await createManualOrClusterBatch({
        deviceIds: ids,
        categoryId: d.categoryId,
        preferredDate: d.preferredDate,
        preferredSlot: d.preferredSlot,
        creationMode: "manual",
        notes: d.notes || "Vendor requested bulk pickup",
        actorUserId: session.userId,
        actorRole: "vendor",
      });
      return NextResponse.json({ batch: created }, { status: 201 });
    }

    if (!d.categoryId || !d.deviceIds?.length) {
      return NextResponse.json({ error: "Admin batch creation requires categoryId and deviceIds." }, { status: 400 });
    }

    const created = await createManualOrClusterBatch({
      deviceIds: d.deviceIds,
      categoryId: d.categoryId,
      clusterZone: d.clusterZone,
      preferredDate: d.preferredDate,
      preferredSlot: d.preferredSlot,
      creationMode: d.mode === "clustered" ? "clustered" : "manual",
      notes: d.notes,
      actorUserId: session.userId,
      actorRole: "admin",
    });

    return NextResponse.json({ batch: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
