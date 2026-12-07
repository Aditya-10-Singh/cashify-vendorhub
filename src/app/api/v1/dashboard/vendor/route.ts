import { NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";
import { getAggregationSettings } from "@/services/aggregation";

export async function GET() {
  try {
    const session = await requireRole(["vendor"]);
    if (!session.vendorId) {
      return NextResponse.json({ error: "Vendor profile missing." }, { status: 400 });
    }

    const settings = await getAggregationSettings();

    const vendorRes = await query(
      `SELECT v.*, b.business_name, b.city, b.address, b.cluster_zone_override, b.preferred_slot
       FROM (
         SELECT v.*, b.business_name, b.city, b.address, b.preferred_slot, NULL::text AS cluster_zone_override
         FROM vendors v
         JOIN vendor_business_details b ON b.vendor_id = v.id
         WHERE v.id = $1
       ) v
       JOIN vendor_business_details b ON b.vendor_id = v.id`,
      [session.vendorId]
    ).catch(async () => {
      return query(
        `SELECT v.*, b.business_name, b.city, b.address, b.preferred_slot
         FROM vendors v
         JOIN vendor_business_details b ON b.vendor_id = v.id
         WHERE v.id = $1`,
        [session.vendorId]
      );
    });

    const summaryRes = await query<{
      total_registered: number;
      eligible_devices: number;
      unlocked_eligible: number;
      pending_verification: number;
      in_active_batches: number;
      estimated_inventory_value: number;
      total_collected: number;
      rejected_count: number;
      available_inventory: number;
    }>(
      `SELECT
        COUNT(*)::int AS total_registered,
        COUNT(*) FILTER (WHERE status = 'eligible')::int AS eligible_devices,
        COUNT(*) FILTER (WHERE status = 'eligible' AND batch_id IS NULL)::int AS unlocked_eligible,
        COUNT(*) FILTER (WHERE status IN ('pending_validation','under_inspection','submitted'))::int AS pending_verification,
        COUNT(*) FILTER (WHERE status IN ('batch_locked','assigned_for_pickup'))::int AS in_active_batches,
        COALESCE(SUM(estimated_value), 0)::int AS estimated_inventory_value,
        COUNT(*) FILTER (WHERE status IN ('collected','settled','accepted'))::int AS total_collected,
        COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected_count,
        COUNT(*) FILTER (WHERE status IN ('eligible', 'pending_validation', 'under_inspection', 'submitted'))::int AS available_inventory
       FROM devices
       WHERE vendor_id = $1 AND deleted_at IS NULL`,
      [session.vendorId]
    );

    const stlRes = await query<{
      pending_settlement_amount: number;
      completed_settlement_amount: number;
      completed_collections: number;
    }>(
      `SELECT
        COALESCE((SELECT SUM(settlement_amount) FROM settlements WHERE vendor_id = $1 AND status IN ('pending','processing','on_hold')), 0)::int AS pending_settlement_amount,
        COALESCE((SELECT SUM(settlement_amount) FROM settlements WHERE vendor_id = $1 AND status = 'completed'), 0)::int AS completed_settlement_amount,
        (SELECT COUNT(DISTINCT b.id)::int FROM batches b JOIN batch_items bi ON bi.batch_id = b.id
         WHERE bi.vendor_id = $1 AND b.status IN ('completed','partially_collected')) AS completed_collections`,
      [session.vendorId]
    );

    const nextPickupRes = await query(
      `SELECT DISTINCT b.id, b.batch_code, b.status, b.preferred_date, b.preferred_slot,
              b.total_devices, b.estimated_value, b.created_at,
              au.full_name AS agent_name, a.employee_code AS agent_code
       FROM batches b
       JOIN batch_items bi ON bi.batch_id = b.id
       LEFT JOIN agents a ON a.id = b.assigned_agent_id
       LEFT JOIN users au ON au.id = a.user_id
       WHERE bi.vendor_id = $1 AND b.status IN ('pending','assigned','accepted','en_route','arrived','verification_in_progress')
       ORDER BY b.created_at DESC
       LIMIT 3`,
      [session.vendorId]
    );

    const recentActivity = await query(
      `SELECT action, entity_type, details, created_at
       FROM audit_logs
       WHERE actor_user_id = $1 OR entity_id = $2
       ORDER BY created_at DESC
       LIMIT 10`,
      [session.userId, session.vendorId]
    );

    const catBreakdown = await query(
      `SELECT c.name, COUNT(d.id)::int AS count, COALESCE(SUM(d.estimated_value), 0)::int AS value
       FROM devices d
       JOIN categories c ON c.id = d.category_id
       WHERE d.vendor_id = $1 AND d.deleted_at IS NULL
       GROUP BY c.name
       ORDER BY count DESC`,
      [session.vendorId]
    );

    const s = summaryRes.rows[0];
    const stl = stlRes.rows[0];

    return NextResponse.json({
      vendor: vendorRes.rows[0] ?? null,
      threshold: settings.minDevicesPerBatch,
      cards: {
        totalDevicesRegistered: s.total_registered,
        eligibleDevices: s.eligible_devices,
        unlockedEligibleDevices: s.unlocked_eligible,
        pendingVerification: s.pending_verification,
        devicesInActiveBatches: s.in_active_batches,
        estimatedInventoryValue: s.estimated_inventory_value,
        totalDevicesCollected: s.total_collected,
        pendingSettlement: stl.pending_settlement_amount,
        completedSettlement: stl.completed_settlement_amount,
        completedCollections: stl.completed_collections,
        rejectedCount: s.rejected_count,
        availableInventory: s.available_inventory,
      },
      nextScheduledCollections: nextPickupRes.rows,
      recentActivity: recentActivity.rows,
      categoryBreakdown: catBreakdown.rows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
