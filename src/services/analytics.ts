import { query } from "@/db/client";

export interface AnalyticsFilter {
  range?: string | null;
  from?: string | null;
  to?: string | null;
  city?: string | null;
  category?: string | null;
}

export function resolveDateBounds(filter: AnalyticsFilter): { startIso: string; endIso: string } {
  const now = new Date();
  let end = now;
  let start = new Date(now.getTime() - 90 * 86400000);

  const range = filter.range || "30d";
  if (range === "today") {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  } else if (range === "7d") {
    start = new Date(now.getTime() - 7 * 86400000);
  } else if (range === "30d") {
    start = new Date(now.getTime() - 30 * 86400000);
  } else if (range === "90d") {
    start = new Date(now.getTime() - 90 * 86400000);
  } else if (range === "all") {
    start = new Date("2020-01-01T00:00:00Z");
  } else if (range === "custom" && filter.from) {
    start = new Date(filter.from);
    if (filter.to) {
      end = new Date(`${filter.to}T23:59:59Z`);
    }
  }
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

export async function getAdminAnalyticsOverview(filter: AnalyticsFilter) {
  const { startIso, endIso } = resolveDateBounds(filter);
  const city = filter.city && filter.city !== "all" ? filter.city : null;
  const category = filter.category && filter.category !== "all" ? filter.category : null;

  const devRes = await query<{
    total_registered: number;
    eligible_devices: number;
    collected_devices: number;
    pending_verification: number;
    estimated_inventory_value: number;
  }>(
    `SELECT
      COUNT(*)::int AS total_registered,
      COUNT(*) FILTER (WHERE d.status IN ('eligible','batch_locked','assigned_for_pickup'))::int AS eligible_devices,
      COUNT(*) FILTER (WHERE d.status IN ('collected','settled','accepted'))::int AS collected_devices,
      COUNT(*) FILTER (WHERE d.status IN ('pending_validation','under_inspection'))::int AS pending_verification,
      COALESCE(SUM(d.estimated_value), 0)::int AS estimated_inventory_value
     FROM devices d
     JOIN categories c ON c.id = d.category_id
     JOIN vendor_business_details vbd ON vbd.vendor_id = d.vendor_id
     WHERE d.deleted_at IS NULL
       AND d.created_at BETWEEN $1 AND $2
       AND ($3::text IS NULL OR vbd.city = $3)
       AND ($4::text IS NULL OR c.slug = $4)`,
    [startIso, endIso, city, category]
  );

  const vendorAgentRes = await query<{ active_vendors: number; active_agents: number }>(
    `SELECT
      (SELECT COUNT(*)::int FROM vendors v JOIN vendor_business_details b ON b.vendor_id = v.id
       WHERE v.approval_status = 'approved' AND v.deleted_at IS NULL AND ($1::text IS NULL OR b.city = $1)) AS active_vendors,
      (SELECT COUNT(*)::int FROM agents a WHERE a.availability_status <> 'off_duty' AND ($1::text IS NULL OR a.base_city = $1)) AS active_agents`,
    [city]
  );

  const batchStatsRes = await query<{
    completed_batches: number;
    avg_devices_per_batch: number;
    total_pickup_cost: number;
    total_batch_collected: number;
  }>(
    `SELECT
      COUNT(*) FILTER (WHERE b.status IN ('completed','partially_collected'))::int AS completed_batches,
      COALESCE(ROUND(AVG(b.total_devices)::numeric, 1), 0)::float AS avg_devices_per_batch,
      COALESCE(SUM(ca.pickup_cost_estimate), 0)::int AS total_pickup_cost,
      COALESCE(SUM(b.accepted_devices), 0)::int AS total_batch_collected
     FROM batches b
     JOIN categories c ON c.id = b.category_id
     LEFT JOIN collection_assignments ca ON ca.batch_id = b.id
     WHERE b.created_at BETWEEN $1 AND $2
       AND ($3::text IS NULL OR b.cluster_zone ILIKE '%' || $3 || '%')
       AND ($4::text IS NULL OR c.slug = $4)`,
    [startIso, endIso, city, category]
  );

  const verRateRes = await query<{ accepted: number; rejected: number; manual_review: number }>(
    `SELECT
      COUNT(*) FILTER (WHERE vr.decision = 'accepted')::int AS accepted,
      COUNT(*) FILTER (WHERE vr.decision = 'rejected')::int AS rejected,
      COUNT(*) FILTER (WHERE vr.decision = 'manual_review')::int AS manual_review
     FROM verification_records vr
     JOIN devices d ON d.id = vr.device_id
     JOIN categories c ON c.id = d.category_id
     JOIN vendor_business_details vbd ON vbd.vendor_id = d.vendor_id
     WHERE vr.created_at BETWEEN $1 AND $2
       AND ($3::text IS NULL OR vbd.city = $3)
       AND ($4::text IS NULL OR c.slug = $4)`,
    [startIso, endIso, city, category]
  );

  const dev = devRes.rows[0];
  const va = vendorAgentRes.rows[0];
  const bs = batchStatsRes.rows[0];
  const vr = verRateRes.rows[0];

  const verTotal = vr.accepted + vr.rejected;
  const verificationSuccessRate = verTotal > 0 ? Math.round((vr.accepted / verTotal) * 1000) / 10 : 0;
  const costPerDevice =
    bs.total_batch_collected > 0
      ? Math.round(bs.total_pickup_cost / bs.total_batch_collected)
      : 0;

  return {
    kpis: {
      totalDevicesRegistered: dev.total_registered,
      eligibleDevices: dev.eligible_devices,
      devicesCollected: dev.collected_devices,
      pendingVerification: dev.pending_verification,
      activeVendors: va.active_vendors,
      activeAgents: va.active_agents,
      completedBatches: bs.completed_batches,
      avgDevicesPerBatch: bs.avg_devices_per_batch,
      estimatedInventoryValue: dev.estimated_inventory_value,
      costPerDevice,
      verificationSuccessRate,
    },
    dateRange: { startIso, endIso },
  };
}

export async function getCollectionAndCategoryAnalytics(filter: AnalyticsFilter) {
  const { startIso, endIso } = resolveDateBounds(filter);
  const city = filter.city && filter.city !== "all" ? filter.city : null;
  const category = filter.category && filter.category !== "all" ? filter.category : null;

  const dailyTrends = await query<{ day: string; registered: number; collected: number; value: number }>(
    `SELECT
      TO_CHAR(DATE_TRUNC('day', d.created_at), 'YYYY-MM-DD') AS day,
      COUNT(*)::int AS registered,
      COUNT(*) FILTER (WHERE d.status IN ('collected','settled','accepted'))::int AS collected,
      COALESCE(SUM(d.estimated_value), 0)::int AS value
     FROM devices d
     JOIN categories c ON c.id = d.category_id
     JOIN vendor_business_details vbd ON vbd.vendor_id = d.vendor_id
     WHERE d.deleted_at IS NULL
       AND d.created_at BETWEEN $1 AND $2
       AND ($3::text IS NULL OR vbd.city = $3)
       AND ($4::text IS NULL OR c.slug = $4)
     GROUP BY DATE_TRUNC('day', d.created_at)
     ORDER BY day ASC`,
    [startIso, endIso, city, category]
  );

  const categoryDist = await query<{ name: string; slug: string; count: number; total_value: number }>(
    `SELECT c.name, c.slug, COUNT(d.id)::int AS count, COALESCE(SUM(d.estimated_value), 0)::int AS total_value
     FROM categories c
     LEFT JOIN devices d ON d.category_id = c.id AND d.deleted_at IS NULL AND d.created_at BETWEEN $1 AND $2
     LEFT JOIN vendor_business_details vbd ON vbd.vendor_id = d.vendor_id
     WHERE ($3::text IS NULL OR vbd.city = $3 OR d.id IS NULL)
     GROUP BY c.id
     ORDER BY count DESC`,
    [startIso, endIso, city]
  );

  const pickupEfficiency = await query<{
    agent_name: string;
    employee_code: string;
    pickups_count: number;
    avg_devices_per_visit: number;
    avg_duration_min: number;
    avg_cost_per_device: number;
    failed_pct: number;
  }>(
    `SELECT
      u.full_name AS agent_name,
      a.employee_code,
      COUNT(ca.id)::int AS pickups_count,
      COALESCE(ROUND(AVG(b.total_devices)::numeric, 1), 0)::float AS avg_devices_per_visit,
      COALESCE(ROUND(AVG(ca.estimated_duration_min)::numeric, 0), 0)::int AS avg_duration_min,
      COALESCE(ROUND(SUM(ca.pickup_cost_estimate)::numeric / NULLIF(SUM(GREATEST(b.accepted_devices, b.total_devices)), 0), 0), 0)::int AS avg_cost_per_device,
      COALESCE(ROUND((COUNT(*) FILTER (WHERE ca.status = 'Failed')::numeric * 100.0) / NULLIF(COUNT(ca.id), 0), 1), 0)::float AS failed_pct
     FROM agents a
     JOIN users u ON u.id = a.user_id
     LEFT JOIN collection_assignments ca ON ca.agent_id = a.id
     LEFT JOIN batches b ON b.id = ca.batch_id
     WHERE ($1::text IS NULL OR a.base_city = $1)
     GROUP BY a.id, u.full_name
     ORDER BY pickups_count DESC`,
    [city]
  );

  const geoPoints = await query(
    `SELECT v.id, v.vendor_code, v.approval_status, v.cluster_zone, v.collection_ready,
            vbd.business_name, vbd.city, vbd.latitude, vbd.longitude,
            COUNT(d.id) FILTER (WHERE d.deleted_at IS NULL)::int AS total_devices,
            COUNT(d.id) FILTER (WHERE d.status = 'eligible' AND d.batch_id IS NULL AND d.deleted_at IS NULL)::int AS eligible_devices,
            COUNT(d.id) FILTER (WHERE d.status IN ('batch_locked','assigned_for_pickup','under_inspection') AND d.deleted_at IS NULL)::int AS active_batch_devices
     FROM vendors v
     JOIN vendor_business_details vbd ON vbd.vendor_id = v.id
     LEFT JOIN devices d ON d.vendor_id = v.id
     WHERE v.deleted_at IS NULL AND ($1::text IS NULL OR vbd.city = $1)
     GROUP BY v.id, vbd.id
     ORDER BY total_devices DESC`,
    [city]
  );

  return {
    dailyTrends: dailyTrends.rows,
    categoryDistribution: categoryDist.rows,
    pickupEfficiency: pickupEfficiency.rows,
    geoSupplyMap: geoPoints.rows,
  };
}

export async function getVendorPerformanceAnalytics(filter: AnalyticsFilter) {
  const city = filter.city && filter.city !== "all" ? filter.city : null;
  const rows = await query(
    `SELECT v.id, v.vendor_code, vbd.business_name, vbd.city, v.cluster_zone, v.approval_status,
            COUNT(d.id) FILTER (WHERE d.deleted_at IS NULL)::int AS total_devices,
            COUNT(d.id) FILTER (WHERE d.status IN ('accepted','collected','settled') AND d.deleted_at IS NULL)::int AS accepted_devices,
            COUNT(d.id) FILTER (WHERE d.status = 'rejected' AND d.deleted_at IS NULL)::int AS rejected_devices,
            COALESCE(SUM(d.estimated_value) FILTER (WHERE d.deleted_at IS NULL), 0)::int AS total_value,
            COALESCE(ROUND((COUNT(d.id) FILTER (WHERE d.status IN ('accepted','collected','settled'))::numeric * 100.0) /
              NULLIF(COUNT(d.id) FILTER (WHERE d.status IN ('accepted','collected','settled','rejected')), 0), 1), 0)::float AS verification_success_rate,
            COUNT(DISTINCT b.id) FILTER (WHERE b.status IN ('failed','cancelled'))::int AS cancelled_batches,
            COUNT(DISTINCT b.id)::int AS total_batches
     FROM vendors v
     JOIN vendor_business_details vbd ON vbd.vendor_id = v.id
     LEFT JOIN devices d ON d.vendor_id = v.id
     LEFT JOIN batch_items bi ON bi.vendor_id = v.id
     LEFT JOIN batches b ON b.id = bi.batch_id
     WHERE v.deleted_at IS NULL AND ($1::text IS NULL OR vbd.city = $1)
     GROUP BY v.id, vbd.id
     ORDER BY total_devices DESC
     LIMIT 20`,
    [city]
  );
  return { vendors: rows.rows };
}

export async function getVerificationAnalytics(filter: AnalyticsFilter) {
  const { startIso, endIso } = resolveDateBounds(filter);
  const summaryRes = await query(
    `SELECT
      COUNT(*) FILTER (WHERE decision = 'accepted')::int AS accepted,
      COUNT(*) FILTER (WHERE decision = 'rejected')::int AS rejected,
      COUNT(*) FILTER (WHERE decision = 'manual_review')::int AS manual_review,
      COUNT(*) FILTER (WHERE declared_condition <> actual_condition)::int AS condition_mismatches,
      COUNT(*) FILTER (WHERE risk_status IN ('flagged','manual_review_required'))::int AS identity_review_cases
     FROM verification_records
     WHERE created_at BETWEEN $1 AND $2`,
    [startIso, endIso]
  );
  const pendingRes = await query<{ cnt: number }>(
    "SELECT COUNT(*)::int AS cnt FROM devices WHERE status IN ('pending_validation','under_inspection') AND deleted_at IS NULL"
  );
  const flaggedDevices = await query(
    `SELECT d.id, d.device_code, d.brand, d.model, d.condition, d.status, d.estimated_value,
            d.fraud_risk_score, d.fraud_risk_level, d.fraud_notes, d.identifier_masked,
            vbd.business_name, vbd.city
     FROM devices d
     JOIN vendor_business_details vbd ON vbd.vendor_id = d.vendor_id
     WHERE d.deleted_at IS NULL AND (d.fraud_risk_level IN ('medium','high') OR d.status = 'rejected')
     ORDER BY d.fraud_risk_score DESC, d.updated_at DESC
     LIMIT 40`
  );

  return {
    summary: {
      ...summaryRes.rows[0],
      pending_verification: pendingRes.rows[0]?.cnt ?? 0,
    },
    flaggedDevices: flaggedDevices.rows,
  };
}

export async function getSettlementAnalytics() {
  const summaryRes = await query(
    `SELECT
      COALESCE(SUM(settlement_amount), 0)::int AS total_value,
      COALESCE(SUM(settlement_amount) FILTER (WHERE status IN ('pending','processing')), 0)::int AS pending_value,
      COALESCE(SUM(settlement_amount) FILTER (WHERE status = 'completed'), 0)::int AS completed_value,
      COALESCE(SUM(settlement_amount) FILTER (WHERE status IN ('failed','on_hold','disputed')), 0)::int AS exception_value,
      COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count,
      COUNT(*) FILTER (WHERE status = 'processing')::int AS processing_count,
      COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_count,
      COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_count,
      COUNT(*) FILTER (WHERE status = 'on_hold')::int AS on_hold_count,
      COUNT(*) FILTER (WHERE status = 'disputed')::int AS disputed_count
     FROM settlements`
  );
  return { summary: summaryRes.rows[0] };
}
