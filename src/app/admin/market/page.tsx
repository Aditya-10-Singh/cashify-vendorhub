"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Boxes, Navigation, Sparkles } from "lucide-react";
import { GeoClusterMap, type MapVendorNode } from "@/components/ui/GeoClusterMap";
import { useToast } from "@/components/ui/ToastProvider";

interface ClusterData {
  clusterId: string;
  zoneName: string;
  city: string;
  totalDevices: number;
  totalEstimatedValue: number;
  recommendedBatchReady: boolean;
  vendors: Array<{ id: string; name: string; deviceCount: number; estimatedValue: number }>;
  suggestedRoute: {
    totalDistanceKm: number;
    estimatedDurationMin: number;
    estimatedCostInr: number;
    heuristicNote: string;
    orderedStops: Array<{ vendorId: string; vendorName: string; lat: number; lng: number; deviceCount: number; sequenceOrder: number }>;
  };
}

interface PoolDevice {
  id: string;
  vendor_id: string;
  category_id: string;
  category_name: string;
}

export default function AdminMarketIntelligencePage() {
  const { showToast } = useToast();
  const [clusters, setClusters] = useState<ClusterData[]>([]);
  const [allVendors, setAllVendors] = useState<MapVendorNode[]>([]);
  const [eligiblePool, setEligiblePool] = useState<PoolDevice[]>([]);
  const [radiusKm, setRadiusKm] = useState(8);
  const [loading, setLoading] = useState(true);

  const loadClusters = useCallback(async () => {
    setLoading(true);
    const [cRes, gRes] = await Promise.all([
      fetch("/api/v1/clusters", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/v1/analytics/collections?range=90d", { cache: "no-store" }).then((r) => r.json()),
    ]);
    setClusters(cRes.clusters || []);
    setRadiusKm(cRes.settings?.maxCollectionRadiusKm ?? 8);
    setEligiblePool(cRes.eligiblePool || []);
    setAllVendors(gRes.geoSupplyMap || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadClusters();
  }, [loadClusters]);

  async function createClusteredBatch(cluster: ClusterData) {
    const vendorIds = new Set(cluster.vendors.map((v) => v.id));
    const matching = eligiblePool.filter((d) => vendorIds.has(d.vendor_id));
    if (matching.length === 0) {
      showToast({ type: "warning", title: "No unbatched eligible devices in this cluster" });
      return;
    }

    // Group by dominant category in cluster
    const primaryCat = matching[0].category_id;
    const devIds = matching.filter((d) => d.category_id === primaryCat).map((d) => d.id);

    const res = await fetch("/api/v1/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "clustered",
        categoryId: primaryCat,
        deviceIds: devIds,
        clusterZone: cluster.zoneName,
        notes: `Clustered batch via Smart Market Clustering (${cluster.vendors.length} vendors)`,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Cluster batch failed", message: data.error });
      return;
    }
    showToast({
      type: "success",
      title: `Clustered Batch ${data.batch.batchCode} Created`,
      message: `${data.batch.deviceCount} devices consolidated across ${cluster.zoneName}.`,
    });
    loadClusters();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Smart Market Clustering & Route Intelligence</h1>
        <p className="text-sm text-gray-600">
          Proximity-based clustering within configurable <strong>{radiusKm} km</strong> radius to consolidate neighboring shops into single-visit bulk runs.
        </p>
      </div>

      {loading ? (
        <div className="h-80 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <>
          <GeoClusterMap
            vendors={allVendors}
            routeStops={clusters[0]?.suggestedRoute?.orderedStops || []}
            title="Market Cluster Supply Map & Suggested Route"
          />

          <div className="grid gap-4 md:grid-cols-2">
            {clusters.length === 0 ? (
              <div className="col-span-2 rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
                No unbatched eligible inventory clusters right now. Register devices or reset demo data to inspect cluster formation.
              </div>
            ) : (
              clusters.map((cl) => (
                <div key={cl.clusterId} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#0f766e]">
                        {cl.clusterId} · {cl.city}
                      </span>
                      <h2 className="text-base font-bold text-gray-900">{cl.zoneName}</h2>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        cl.recommendedBatchReady
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {cl.recommendedBatchReady ? "Cluster Ready" : "Building Volume"}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center rounded-xl bg-gray-50 p-3 text-xs">
                    <div>
                      <p className="text-gray-500">Vendors</p>
                      <p className="font-bold text-gray-900">{cl.vendors.length}</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Eligible Units</p>
                      <p className="font-bold text-[#0f766e]">{cl.totalDevices}</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Est. Route</p>
                      <p className="font-bold text-gray-900">{cl.suggestedRoute.totalDistanceKm} km</p>
                    </div>
                  </div>

                  <ul className="space-y-1 text-xs text-gray-700">
                    {cl.vendors.map((v) => (
                      <li key={v.id} className="flex justify-between">
                        <span>{v.name}</span>
                        <span className="font-semibold">{v.deviceCount} devices</span>
                      </li>
                    ))}
                  </ul>

                  <p className="text-[11px] text-gray-500 flex items-start gap-1.5">
                    <Navigation className="h-3.5 w-3.5 shrink-0 text-[#0f766e] mt-0.5" aria-hidden="true" />
                    {cl.suggestedRoute.heuristicNote}
                  </p>

                  <button
                    type="button"
                    onClick={() => createClusteredBatch(cl)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#115e59]"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Generate Clustered Bulk Batch (₹{cl.totalEstimatedValue.toLocaleString("en-IN")})
                  </button>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
