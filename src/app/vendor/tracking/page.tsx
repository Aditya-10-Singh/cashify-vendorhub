"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, MapPin, Phone, Truck, User } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { GeoClusterMap, type MapRouteStop, type MapVendorNode } from "@/components/ui/GeoClusterMap";

interface BatchTrackRow {
  id: string;
  batch_code: string;
  category_name: string;
  cluster_zone: string;
  status: string;
  assignment_status: string | null;
  total_devices: number;
  accepted_devices: number;
  rejected_devices: number;
  preferred_date: string | null;
  preferred_slot: string | null;
  agent_name: string | null;
  agent_code: string | null;
  agent_phone: string | null;
  estimated_distance_km: number | null;
  collection_lat: number;
  collection_lng: number;
  agent_base_lat: number | null;
  agent_base_lng: number | null;
  route_sequence: Array<{
    vendorId: string;
    vendorName: string;
    lat: number;
    lng: number;
    deviceCount: number;
    sequenceOrder: number;
  }> | null;
}

const TIMELINE_STEPS = [
  { key: "pending", label: "Batch Created" },
  { key: "assigned", label: "Agent Assigned" },
  { key: "en_route", label: "Agent En Route" },
  { key: "arrived", label: "Arrived at Shop" },
  { key: "verification_in_progress", label: "Verifying Devices" },
  { key: "completed", label: "Collection Closed" },
];

function getStepIndex(status: string) {
  if (status === "completed" || status === "partially_collected") return 5;
  if (status === "verification_in_progress") return 4;
  if (status === "arrived") return 3;
  if (status === "en_route") return 2;
  if (status === "assigned" || status === "accepted") return 1;
  return 0;
}

export default function VendorTrackingPage() {
  const [batches, setBatches] = useState<BatchTrackRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/batches", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setBatches(d.batches || []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />;
  }

  const activePickup = batches.find((batch) =>
    ["assigned", "accepted", "en_route", "arrived", "verification_in_progress"].includes(batch.status) &&
    (batch.route_sequence?.length || batch.collection_lat != null)
  );
  const riderStatus = activePickup?.status === "arrived" || activePickup?.status === "verification_in_progress"
    ? "arrived"
    : activePickup?.status === "en_route"
      ? "en_route"
      : "assigned";
  const routeStops: MapRouteStop[] = (activePickup?.route_sequence || []).map((stop) => ({
    vendorId: stop.vendorId,
    vendorName: stop.vendorName,
    lat: Number(stop.lat),
    lng: Number(stop.lng),
    deviceCount: Number(stop.deviceCount),
    sequenceOrder: Number(stop.sequenceOrder),
  }));
  const routeVendors: MapVendorNode[] = (activePickup?.route_sequence || []).map((stop) => ({
    id: `${activePickup?.id}-${stop.vendorId}`,
    business_name: stop.vendorName,
    city: activePickup?.cluster_zone.split(" ")[0] || "Market",
    cluster_zone: activePickup?.cluster_zone || "Assigned Route",
    latitude: Number(stop.lat),
    longitude: Number(stop.lng),
    eligible_devices: Number(stop.deviceCount),
    total_devices: Number(stop.deviceCount),
    collection_ready: true,
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Pickup Tracking</h1>
        <p className="text-sm text-gray-600">
          Live pickup milestones, assigned Cashify collection agent info, and completed handoffs.
        </p>
      </div>

      {batches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          No pickups scheduled yet.
        </div>
      ) : (
        <div className="space-y-4">
          {activePickup && routeStops.length > 0 && (
            <GeoClusterMap
              vendors={routeVendors}
              routeStops={routeStops}
              routeOrigin={activePickup.agent_base_lat != null && activePickup.agent_base_lng != null
                ? { lat: Number(activePickup.agent_base_lat), lng: Number(activePickup.agent_base_lng), name: "Agent base" }
                : undefined}
              riderMoving={riderStatus === "en_route"}
              riderStatus={riderStatus}
              title="Your Pickup Rider"
              heightClass="h-[420px]"
            />
          )}
          {batches.map((b) => {
            const curStep = getStepIndex(b.status);
            return (
              <div key={b.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-base font-bold text-gray-900">{b.batch_code}</span>
                      <StatusBadge status={b.assignment_status || b.status} />
                    </div>
                    <p className="mt-1 text-xs text-gray-600">
                      {b.category_name} · {b.total_devices} devices · Window:{" "}
                      <strong>{b.preferred_date || "TBD"}</strong> ({b.preferred_slot || "Standard"})
                    </p>
                  </div>

                  {b.agent_name ? (
                    <div className="rounded-xl border border-teal-200 bg-[#ecfdf9] px-3.5 py-2 text-xs">
                      <p className="font-bold text-[#0f766e] flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5" aria-hidden="true" />
                        {b.agent_name} ({b.agent_code})
                      </p>
                      <p className="mt-0.5 text-gray-700 flex items-center gap-1.5">
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        {b.agent_phone || "Assigned"}
                        {b.estimated_distance_km ? ` · ~${b.estimated_distance_km} km route` : ""}
                      </p>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600">
                      <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                      Awaiting Agent Assignment
                    </span>
                  )}
                </div>

                {/* Progress Stepper */}
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2">
                  {TIMELINE_STEPS.map((st, idx) => {
                    const done = idx <= curStep;
                    return (
                      <div
                        key={st.key}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold flex items-center gap-1.5 ${
                          done
                            ? "border-teal-200 bg-[#ecfdf9] text-[#0f766e]"
                            : "border-gray-200 bg-gray-50 text-gray-400"
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{st.label}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <MapPin className="h-3.5 w-3.5 text-[#0f766e]" aria-hidden="true" />
                  Cluster Zone: <strong>{b.cluster_zone}</strong> · Accepted: {b.accepted_devices} · Rejected:{" "}
                  {b.rejected_devices}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
