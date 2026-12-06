import crypto from "node:crypto";
import { withTransaction, query, type DbExecutor } from "@/db/client";
import { recordAuditLog, recordEvent, createNotification } from "@/lib/events";
import { buildMvpCollectionRoute } from "@/lib/clustering";

export interface AggregationSettings {
  minDevicesPerBatch: number;
  maxDevicesPerBatch: number;
  minEstimatedValue: number;
  maxCollectionRadiusKm: number;
  preferredCollectionDays: string[];
  availableTimeSlots: string[];
  categoryRestrictions: string[];
  agentDefaultCapacity: number;
  autoBatchEnabled: boolean;
}

export const DEFAULT_AGGREGATION_SETTINGS: AggregationSettings = {
  minDevicesPerBatch: 5,
  maxDevicesPerBatch: 25,
  minEstimatedValue: 15000,
  maxCollectionRadiusKm: 8,
  preferredCollectionDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  availableTimeSlots: [
    "10:00 AM - 01:00 PM",
    "01:00 PM - 04:00 PM",
    "04:00 PM - 07:00 PM",
  ],
  categoryRestrictions: [],
  agentDefaultCapacity: 30,
  autoBatchEnabled: true,
};

export async function getAggregationSettings(tx?: DbExecutor): Promise<AggregationSettings> {
  const exec = tx ? tx.query.bind(tx) : query;
  const res = await exec<{ value: AggregationSettings }>(
    "SELECT value FROM system_settings WHERE key = 'aggregation_rules'"
  );
  if (res.rows[0]?.value) {
    return { ...DEFAULT_AGGREGATION_SETTINGS, ...res.rows[0].value };
  }
  return DEFAULT_AGGREGATION_SETTINGS;
}

/**
 * Evaluates a vendor's eligible inventory for a category and triggers idempotent
 * automatic batch generation if thresholds and capacity checks pass.
 */
export async function evaluateAndAutoBatchVendor(
  vendorId: string,
  categoryId: string,
  actorUserId?: string
): Promise<{ createdBatchId: string | null; batchCode: string | null; collectionReady: boolean }> {
  return withTransaction(async (tx) => {
    const settings = await getAggregationSettings(tx);

    const vendorRes = await tx.query<{
      id: string;
      user_id: string;
      approval_status: string;
      cluster_zone: string;
      business_name: string;
      address: string;
      city: string;
      latitude: number;
      longitude: number;
      preferred_slot: string;
    }>(
      `SELECT v.id, v.user_id, v.approval_status, v.cluster_zone,
              b.business_name, b.address, b.city, b.latitude, b.longitude, b.preferred_slot
       FROM vendors v
       JOIN vendor_business_details b ON b.vendor_id = v.id
       WHERE v.id = $1 AND v.deleted_at IS NULL`,
      [vendorId]
    );

    const vendor = vendorRes.rows[0];
    if (!vendor || vendor.approval_status !== "approved") {
      return { createdBatchId: null, batchCode: null, collectionReady: false };
    }

    const catRes = await tx.query<{ id: string; slug: string; name: string; is_active: boolean }>(
      "SELECT id, slug, name, is_active FROM categories WHERE id = $1",
      [categoryId]
    );
    const category = catRes.rows[0];
    if (!category || !category.is_active) {
      return { createdBatchId: null, batchCode: null, collectionReady: false };
    }

    if (
      settings.categoryRestrictions.length > 0 &&
      settings.categoryRestrictions.includes(category.slug)
    ) {
      return { createdBatchId: null, batchCode: null, collectionReady: false };
    }

    // Select unlocked eligible devices ordered oldest first
    const eligibleRes = await tx.query<{
      id: string;
      device_code: string;
      estimated_value: number;
    }>(
      `SELECT id, device_code, estimated_value
       FROM devices
       WHERE vendor_id = $1
         AND category_id = $2
         AND status = 'eligible'
         AND batch_id IS NULL
         AND deleted_at IS NULL
       ORDER BY created_at ASC
       LIMIT $3`,
      [vendorId, categoryId, settings.maxDevicesPerBatch]
    );

    const eligibleCount = eligibleRes.rows.length;
    const totalValue = eligibleRes.rows.reduce((sum, d) => sum + Number(d.estimated_value), 0);
    const meetsThreshold =
      eligibleCount >= settings.minDevicesPerBatch && totalValue >= settings.minEstimatedValue;

    await tx.query(
      "UPDATE vendors SET collection_ready = $1, updated_at = NOW() WHERE id = $2",
      [meetsThreshold, vendorId]
    );

    if (!meetsThreshold || !settings.autoBatchEnabled) {
      return { createdBatchId: null, batchCode: null, collectionReady: meetsThreshold };
    }

    // Idempotency guard: avoid duplicate pending automatic batch for same vendor+category within same minute/set
    const existingPending = await tx.query<{ id: string }>(
      `SELECT b.id
       FROM batches b
       JOIN batch_items bi ON bi.batch_id = b.id
       WHERE bi.vendor_id = $1
         AND b.category_id = $2
         AND b.status = 'pending'
         AND b.total_devices >= $3
       LIMIT 1`,
      [vendorId, categoryId, settings.maxDevicesPerBatch]
    );
    if (existingPending.rows.length > 0) {
      return { createdBatchId: null, batchCode: null, collectionReady: true };
    }

    // Check available agent capacity in system
    const agentCapRes = await tx.query<{ avail_count: string }>(
      "SELECT COUNT(*)::text AS avail_count FROM agents WHERE availability_status IN ('available', 'on_route')"
    );
    if (Number(agentCapRes.rows[0]?.avail_count ?? "0") === 0) {
      return { createdBatchId: null, batchCode: null, collectionReady: true };
    }

    const deviceIds = eligibleRes.rows.map((d) => d.id);
    const sortedKey = [...deviceIds].sort().join(",");
    const idemHash = crypto.createHash("sha256").update(sortedKey).digest("hex").slice(0, 12);

    const batchId = crypto.randomUUID();
    const batchCode = `BCH-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    await recordEvent(tx, {
      eventType: "BatchThresholdReached",
      aggregateType: "vendor",
      aggregateId: vendorId,
      idempotencyKey: `threshold:${vendorId}:${categoryId}:${idemHash}`,
      payload: {
        vendorId,
        categoryId,
        eligibleCount,
        totalValue,
      },
    });

    await tx.query(
      `INSERT INTO batches (
        id, batch_code, category_id, cluster_zone, status, total_devices,
        estimated_value, collection_address, collection_lat, collection_lng,
        preferred_date, preferred_slot, creation_mode, notes, created_by
      ) VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8, $9, $10, $11, 'automatic', $12, $13)`,
      [
        batchId,
        batchCode,
        categoryId,
        vendor.cluster_zone,
        eligibleCount,
        totalValue,
        `${vendor.business_name}, ${vendor.address}, ${vendor.city}`,
        vendor.latitude,
        vendor.longitude,
        new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        vendor.preferred_slot || settings.availableTimeSlots[0],
        "Auto-generated by Smart Inventory Aggregation Engine",
        actorUserId ?? vendor.user_id,
      ]
    );

    let seq = 1;
    let lockedCount = 0;
    for (const dev of eligibleRes.rows) {
      // Atomic conditional lock prevents race-condition double batching
      const lockRes = await tx.query<{ id: string }>(
        `UPDATE devices
         SET status = 'batch_locked', batch_id = $1, unlocked_by_admin = FALSE, updated_at = NOW()
         WHERE id = $2 AND status = 'eligible' AND batch_id IS NULL
         RETURNING id`,
        [batchId, dev.id]
      );
      if (lockRes.rowCount === 0) continue;
      lockedCount++;
      await tx.query(
        `INSERT INTO batch_items (id, batch_id, device_id, vendor_id, item_status, sequence_order)
         VALUES ($1, $2, $3, $4, 'locked', $5)`,
        [crypto.randomUUID(), batchId, dev.id, vendorId, seq++]
      );
    }

    if (lockedCount === 0) {
      throw new Error("Devices were locked concurrently by another batch operation.");
    }

    await tx.query("UPDATE batches SET total_devices = $1 WHERE id = $2", [lockedCount, batchId]);

    // Check remaining unlocked eligible count
    const remRes = await tx.query<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM devices WHERE vendor_id = $1 AND status = 'eligible' AND batch_id IS NULL AND deleted_at IS NULL",
      [vendorId]
    );
    const remainingCount = Number(remRes.rows[0]?.cnt ?? "0");
    await tx.query("UPDATE vendors SET collection_ready = $1, updated_at = NOW() WHERE id = $2", [
      remainingCount >= settings.minDevicesPerBatch,
      vendorId,
    ]);

    await recordEvent(tx, {
      eventType: "BatchCreated",
      aggregateType: "batch",
      aggregateId: batchId,
      idempotencyKey: `batch-created:${batchId}`,
      payload: {
        batchId,
        batchCode,
        vendorId,
        categoryId,
        lockedCount,
        estimatedValue: totalValue,
        mode: "automatic",
      },
    });

    await createNotification(tx, {
      userId: vendor.user_id,
      title: `Batch ${batchCode} Auto-Generated`,
      message: `${lockedCount} eligible ${category.name} devices (est. ₹${totalValue.toLocaleString("en-IN")}) have been consolidated for bulk pickup.`,
      type: "success",
      link: "/vendor/batches",
    });

    await recordAuditLog(tx, {
      actorUserId: actorUserId ?? vendor.user_id,
      actorRole: actorUserId ? "system" : "vendor",
      action: "AUTO_BATCH_CREATED",
      entityType: "batch",
      entityId: batchId,
      details: { batchCode, lockedCount, totalValue },
    });

    return { createdBatchId: batchId, batchCode, collectionReady: remainingCount >= settings.minDevicesPerBatch };
  });
}

export async function createManualOrClusterBatch(params: {
  deviceIds: string[];
  categoryId: string;
  clusterZone?: string;
  preferredDate?: string;
  preferredSlot?: string;
  creationMode: "manual" | "clustered";
  notes?: string;
  actorUserId: string;
  actorRole: string;
}): Promise<{ batchId: string; batchCode: string; deviceCount: number; estimatedValue: number }> {
  return withTransaction(async (tx) => {
    if (params.deviceIds.length === 0) {
      throw new Error("Select at least one eligible device to create a batch.");
    }

    const devRes = await tx.query<{
      id: string;
      vendor_id: string;
      user_id: string;
      estimated_value: number;
      category_id: string;
      cluster_zone: string;
      business_name: string;
      address: string;
      city: string;
      latitude: number;
      longitude: number;
      preferred_slot: string;
    }>(
      `SELECT d.id, d.vendor_id, v.user_id, d.estimated_value, d.category_id, v.cluster_zone,
              b.business_name, b.address, b.city, b.latitude, b.longitude, b.preferred_slot
       FROM devices d
       JOIN vendors v ON v.id = d.vendor_id
       JOIN vendor_business_details b ON b.vendor_id = v.id
       WHERE d.id = ANY($1::text[])
         AND d.status = 'eligible'
         AND d.batch_id IS NULL
         AND d.deleted_at IS NULL
         AND v.approval_status = 'approved'`,
      [params.deviceIds]
    );

    if (devRes.rows.length === 0) {
      throw new Error("No eligible unlocked devices found for the selected IDs.");
    }

    const mismatch = devRes.rows.find((d) => d.category_id !== params.categoryId);
    if (mismatch) {
      throw new Error("All devices in a batch must belong to the same product category.");
    }

    const first = devRes.rows[0];
    const uniqueVendors = new Map<string, (typeof devRes.rows)[number]>();
    for (const row of devRes.rows) {
      if (!uniqueVendors.has(row.vendor_id)) uniqueVendors.set(row.vendor_id, row);
    }

    const avgLat =
      Array.from(uniqueVendors.values()).reduce((s, v) => s + Number(v.latitude), 0) /
      uniqueVendors.size;
    const avgLng =
      Array.from(uniqueVendors.values()).reduce((s, v) => s + Number(v.longitude), 0) /
      uniqueVendors.size;

    const batchId = crypto.randomUUID();
    const batchCode = `BCH-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const totalValue = devRes.rows.reduce((s, d) => s + Number(d.estimated_value), 0);
    const zone = params.clusterZone || first.cluster_zone || `${first.city} Hub`;
    const addressSummary =
      uniqueVendors.size === 1
        ? `${first.business_name}, ${first.address}, ${first.city}`
        : `${zone} (${uniqueVendors.size} clustered vendors led by ${first.business_name})`;

    await tx.query(
      `INSERT INTO batches (
        id, batch_code, category_id, cluster_zone, status, total_devices,
        estimated_value, collection_address, collection_lat, collection_lng,
        preferred_date, preferred_slot, creation_mode, notes, created_by
      ) VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        batchId,
        batchCode,
        params.categoryId,
        zone,
        devRes.rows.length,
        totalValue,
        addressSummary,
        avgLat,
        avgLng,
        params.preferredDate || new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        params.preferredSlot || first.preferred_slot || "10:00 AM - 01:00 PM",
        params.creationMode,
        params.notes || null,
        params.actorUserId,
      ]
    );

    let seq = 1;
    for (const dev of devRes.rows) {
      const lockRes = await tx.query<{ id: string }>(
        `UPDATE devices
         SET status = 'batch_locked', batch_id = $1, unlocked_by_admin = FALSE, updated_at = NOW()
         WHERE id = $2 AND status = 'eligible' AND batch_id IS NULL
         RETURNING id`,
        [batchId, dev.id]
      );
      if (lockRes.rowCount === 0) {
        throw new Error(`Device ${dev.id} is already locked in another batch.`);
      }
      await tx.query(
        `INSERT INTO batch_items (id, batch_id, device_id, vendor_id, item_status, sequence_order)
         VALUES ($1, $2, $3, $4, 'locked', $5)`,
        [crypto.randomUUID(), batchId, dev.id, dev.vendor_id, seq++]
      );
    }

    await recordEvent(tx, {
      eventType: "BatchCreated",
      aggregateType: "batch",
      aggregateId: batchId,
      idempotencyKey: `batch-created:${batchId}`,
      payload: {
        batchId,
        batchCode,
        deviceCount: devRes.rows.length,
        vendorCount: uniqueVendors.size,
        estimatedValue: totalValue,
        mode: params.creationMode,
      },
    });

    for (const v of uniqueVendors.values()) {
      await createNotification(tx, {
        userId: v.user_id,
        title: `Included in Batch ${batchCode}`,
        message: `Your eligible devices have been scheduled into ${params.creationMode} batch ${batchCode} (${zone}).`,
        type: "info",
        link: "/vendor/batches",
      });
    }

    await recordAuditLog(tx, {
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: "BATCH_CREATED",
      entityType: "batch",
      entityId: batchId,
      details: { batchCode, mode: params.creationMode, deviceCount: devRes.rows.length },
    });

    return {
      batchId,
      batchCode,
      deviceCount: devRes.rows.length,
      estimatedValue: totalValue,
    };
  });
}

export async function assignAgentToBatch(params: {
  batchId: string;
  agentId?: string;
  scheduledDate?: string;
  actorUserId: string;
  actorRole: string;
}) {
  return withTransaction(async (tx) => {
    const batchRes = await tx.query<{
      id: string;
      batch_code: string;
      status: string;
      total_devices: number;
      collection_lat: number;
      collection_lng: number;
      cluster_zone: string;
      preferred_date: string;
    }>("SELECT * FROM batches WHERE id = $1", [params.batchId]);
    const batch = batchRes.rows[0];
    if (!batch) throw new Error("Batch not found.");
    if (["completed", "cancelled"].includes(batch.status)) {
      throw new Error(`Cannot assign agent to a ${batch.status} batch.`);
    }

    let targetAgentId = params.agentId;
    if (!targetAgentId) {
      // Auto-pick closest available agent with sufficient remaining capacity
      const agentsRes = await tx.query<{
        id: string;
        base_lat: number;
        base_lng: number;
        max_capacity: number;
        current_load: number;
        availability_status: string;
      }>(
        `SELECT id, base_lat, base_lng, max_capacity, current_load, availability_status
         FROM agents
         WHERE availability_status IN ('available', 'on_route')
           AND (max_capacity - current_load) >= $1`,
        [batch.total_devices]
      );
      if (agentsRes.rows.length === 0) {
        throw new Error("No available agents have sufficient vehicle capacity for this batch.");
      }
      agentsRes.rows.sort((a, b) => {
        const da = Math.hypot(a.base_lat - batch.collection_lat, a.base_lng - batch.collection_lng);
        const db = Math.hypot(b.base_lat - batch.collection_lat, b.base_lng - batch.collection_lng);
        return da - db;
      });
      targetAgentId = agentsRes.rows[0].id;
    }

    const agentRes = await tx.query<{
      id: string;
      user_id: string;
      employee_code: string;
      base_lat: number;
      base_lng: number;
      max_capacity: number;
      current_load: number;
      full_name: string;
    }>(
      `SELECT a.*, u.full_name
       FROM agents a
       JOIN users u ON u.id = a.user_id
       WHERE a.id = $1`,
      [targetAgentId]
    );
    const agent = agentRes.rows[0];
    if (!agent) throw new Error("Selected collection agent not found.");

    // Build stop list from batch_items grouped by vendor
    const stopsRes = await tx.query<{
      vendor_id: string;
      business_name: string;
      address: string;
      latitude: number;
      longitude: number;
      preferred_slot: string;
      device_count: string;
      user_id: string;
    }>(
      `SELECT bi.vendor_id, b.business_name, b.address, b.latitude, b.longitude, b.preferred_slot,
              v.user_id, COUNT(*)::text AS device_count
       FROM batch_items bi
       JOIN vendors v ON v.id = bi.vendor_id
       JOIN vendor_business_details b ON b.vendor_id = v.id
       WHERE bi.batch_id = $1
       GROUP BY bi.vendor_id, b.business_name, b.address, b.latitude, b.longitude, b.preferred_slot, v.user_id`,
      [params.batchId]
    );

    const route = buildMvpCollectionRoute(
      Number(agent.base_lat),
      Number(agent.base_lng),
      stopsRes.rows.map((s) => ({
        vendorId: s.vendor_id,
        vendorName: s.business_name,
        address: s.address,
        lat: Number(s.latitude),
        lng: Number(s.longitude),
        deviceCount: Number(s.device_count),
        preferredSlot: s.preferred_slot,
      }))
    );

    const schedDate = params.scheduledDate || batch.preferred_date || new Date().toISOString().slice(0, 10);

    await tx.query(
      `INSERT INTO collection_assignments (
        id, batch_id, agent_id, status, route_sequence,
        estimated_distance_km, estimated_duration_min, pickup_cost_estimate, scheduled_date
      ) VALUES ($1, $2, $3, 'Assigned', $4::jsonb, $5, $6, $7, $8)
      ON CONFLICT (batch_id) DO UPDATE SET
        agent_id = EXCLUDED.agent_id,
        status = 'Assigned',
        route_sequence = EXCLUDED.route_sequence,
        estimated_distance_km = EXCLUDED.estimated_distance_km,
        estimated_duration_min = EXCLUDED.estimated_duration_min,
        pickup_cost_estimate = EXCLUDED.pickup_cost_estimate,
        scheduled_date = EXCLUDED.scheduled_date,
        updated_at = NOW()`,
      [
        crypto.randomUUID(),
        params.batchId,
        agent.id,
        JSON.stringify(route.orderedStops),
        route.totalDistanceKm,
        route.estimatedDurationMin,
        route.estimatedCostInr,
        schedDate,
      ]
    );

    await tx.query(
      `UPDATE batches
       SET assigned_agent_id = $1, status = 'assigned', preferred_date = $2, scheduled_at = NOW(), updated_at = NOW()
       WHERE id = $3`,
      [agent.id, schedDate, params.batchId]
    );

    await tx.query(
      `UPDATE devices
       SET status = 'assigned_for_pickup', updated_at = NOW()
       WHERE batch_id = $1 AND status = 'batch_locked'`,
      [params.batchId]
    );

    await tx.query(
      `UPDATE agents
       SET current_load = LEAST(max_capacity, current_load + $1), updated_at = NOW()
       WHERE id = $2`,
      [batch.total_devices, agent.id]
    );

    await recordEvent(tx, {
      eventType: "AgentAssigned",
      aggregateType: "batch",
      aggregateId: params.batchId,
      idempotencyKey: `agent-assigned:${params.batchId}:${agent.id}:${Date.now()}`,
      payload: {
        batchId: params.batchId,
        batchCode: batch.batch_code,
        agentId: agent.id,
        agentName: agent.full_name,
        estimatedDistanceKm: route.totalDistanceKm,
      },
    });

    await createNotification(tx, {
      userId: agent.user_id,
      title: `New Collection Assigned: ${batch.batch_code}`,
      message: `${batch.total_devices} devices across ${stopsRes.rows.length} stop(s) in ${batch.cluster_zone}. Est. ${route.totalDistanceKm} km.`,
      type: "info",
      link: "/agent/collections",
    });

    for (const stop of stopsRes.rows) {
      await createNotification(tx, {
        userId: stop.user_id,
        title: `Agent Assigned to ${batch.batch_code}`,
        message: `${agent.full_name} (${agent.employee_code}) is scheduled for pickup on ${schedDate}.`,
        type: "info",
        link: "/vendor/tracking",
      });
    }

    await recordAuditLog(tx, {
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: "AGENT_ASSIGNED",
      entityType: "batch",
      entityId: params.batchId,
      details: { agentId: agent.id, agentName: agent.full_name, route },
    });

    return {
      batchId: params.batchId,
      agentId: agent.id,
      agentName: agent.full_name,
      route,
    };
  });
}
