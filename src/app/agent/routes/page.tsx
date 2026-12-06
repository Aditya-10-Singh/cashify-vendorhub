"use client";

import React, { useEffect, useState } from "react";
import { MapPin, Navigation } from "lucide-react";
import { GeoClusterMap, type MapRouteStop, type MapVendorNode } from "@/components/ui/GeoClusterMap";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface AssignmentRouteRow {
  id: string;
  batch_id: string;
  batch_code: string;
  status: string;
  cluster_zone: string;
  estimated_distance_km: number;
  estimated_duration_min: number;
  route_sequence: Array<{
    vendorId: string;
    vendorName: string;
    address?: string;
    lat: number;
    lng: number;
    deviceCount: number;
    distanceFromPrevKm: number;
    sequenceOrder: number;
  }>;
}

export default function AgentRoutesPage() {
  const [assignments, setAssignments] = useState<AssignmentRouteRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/agents/me/assignments", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setAssignments(d.assignments || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="h-72 rounded-2xl bg-gray-200/70 animate-pulse" />;

  const active = assignments.filter((a) => !["Completed", "Failed"].includes(a.status));
  const mapVendors: MapVendorNode[] = [];
  const routeStops: MapRouteStop[] = [];

  for (const a of active) {
    for (const stop of a.route_sequence || []) {
      mapVendors.push({
        id: `${a.id}-${stop.vendorId}`,
        business_name: stop.vendorName,
        city: a.cluster_zone.split(" ")[0] || "Hub",
        cluster_zone: a.cluster_zone,
        latitude: stop.lat,
        longitude: stop.lng,
        eligible_devices: stop.deviceCount,
        total_devices: stop.deviceCount,
        collection_ready: true,
      });
      routeStops.push({
        vendorId: stop.vendorId,
        vendorName: stop.vendorName,
        lat: stop.lat,
        lng: stop.lng,
        deviceCount: stop.deviceCount,
        sequenceOrder: stop.sequenceOrder,
      });
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">My Collection Routes</h1>
        <p className="text-sm text-gray-600">
          Clustered vendor pickup sequence (MVP coordinate distance & slot heuristic — not live GPS traffic).
        </p>
      </div>

      <GeoClusterMap
        vendors={mapVendors}
        routeStops={routeStops}
        title="Assigned Pickup Route Visualization"
      />

      <div className="space-y-3">
        {active.map((a) => (
          <div key={a.id} className="rounded-2xl border border-gray-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Navigation className="h-4 w-4 text-[#0f766e]" aria-hidden="true" />
                <span className="font-mono text-sm font-bold">{a.batch_code}</span>
                <StatusBadge status={a.status} />
              </div>
              <span className="text-xs font-semibold text-gray-600">
                ~{a.estimated_distance_km} km · ~{a.estimated_duration_min} mins
              </span>
            </div>

            <ol className="space-y-2">
              {(a.route_sequence || []).map((st) => (
                <li
                  key={`${a.id}-${st.sequenceOrder}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0f766e] text-white font-bold">
                      {st.sequenceOrder}
                    </span>
                    <div>
                      <p className="font-bold text-gray-900">{st.vendorName}</p>
                      <p className="text-gray-500 flex items-center gap-1">
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        {st.address || `${st.lat.toFixed(4)}, ${st.lng.toFixed(4)}`}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-[#0f766e]">{st.deviceCount} devices</p>
                    <p className="text-gray-400">+{st.distanceFromPrevKm} km</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}
