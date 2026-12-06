import { NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";
import { clusterVendorsByProximity, buildMvpCollectionRoute } from "@/lib/clustering";
import { getAggregationSettings } from "@/services/aggregation";

export async function GET() {
  try {
    await requireRole(["admin"]);
    const settings = await getAggregationSettings();

    const vendorsRes = await query<{
      vendor_id: string;
      business_name: string;
      city: string;
      address: string;
      latitude: number;
      longitude: number;
      preferred_slot: string;
      cluster_zone: string;
      eligible_count: number;
      eligible_value: number;
    }>(
      `SELECT v.id AS vendor_id, b.business_name, b.city, b.address, b.latitude, b.longitude,
              b.preferred_slot, v.cluster_zone,
              COUNT(d.id) FILTER (WHERE d.status = 'eligible' AND d.batch_id IS NULL AND d.deleted_at IS NULL)::int AS eligible_count,
              COALESCE(SUM(d.estimated_value) FILTER (WHERE d.status = 'eligible' AND d.batch_id IS NULL AND d.deleted_at IS NULL), 0)::int AS eligible_value
       FROM vendors v
       JOIN vendor_business_details b ON b.vendor_id = v.id
       LEFT JOIN devices d ON d.vendor_id = v.id
       WHERE v.approval_status = 'approved' AND v.deleted_at IS NULL
       GROUP BY v.id, b.id`
    );

    const activeVendors = vendorsRes.rows.filter((v) => v.eligible_count > 0);
    const clusters = clusterVendorsByProximity(
      activeVendors.map((v) => ({
        id: v.vendor_id,
        name: v.business_name,
        city: v.city,
        lat: Number(v.latitude),
        lng: Number(v.longitude),
        deviceCount: Number(v.eligible_count),
        estimatedValue: Number(v.eligible_value),
        preferredSlot: v.preferred_slot,
      })),
      settings.maxCollectionRadiusKm,
      settings.minDevicesPerBatch
    );

    const enriched = clusters.map((c) => {
      const route = buildMvpCollectionRoute(
        c.centroidLat,
        c.centroidLng,
        c.vendors.map((v) => ({
          vendorId: v.id,
          vendorName: v.name,
          lat: v.lat,
          lng: v.lng,
          deviceCount: v.deviceCount,
          preferredSlot: v.preferredSlot,
        }))
      );
      return { ...c, suggestedRoute: route };
    });

    const eligibleDevicesRes = await query<{
      id: string;
      device_code: string;
      vendor_id: string;
      category_id: string;
      category_name: string;
      brand: string;
      model: string;
      estimated_value: number;
      business_name: string;
      city: string;
    }>(
      `SELECT d.id, d.device_code, d.vendor_id, d.category_id, c.name AS category_name,
              d.brand, d.model, d.estimated_value, b.business_name, b.city
       FROM devices d
       JOIN categories c ON c.id = d.category_id
       JOIN vendor_business_details b ON b.vendor_id = d.vendor_id
       WHERE d.status = 'eligible' AND d.batch_id IS NULL AND d.deleted_at IS NULL
       ORDER BY b.city, d.created_at ASC`
    );

    return NextResponse.json({
      settings,
      clusters: enriched,
      allApprovedVendors: vendorsRes.rows,
      eligiblePool: eligibleDevicesRes.rows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
