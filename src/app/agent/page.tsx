"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ClipboardList, MapPin, PackageCheck, Truck, Users } from "lucide-react";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface AgentAssignment {
  id: string;
  batch_id: string;
  batch_code: string;
  status: string;
  total_devices: number;
  accepted_devices: number;
  rejected_devices: number;
  cluster_zone: string;
  collection_address: string;
  preferred_date: string | null;
  preferred_slot: string | null;
  estimated_distance_km: number;
  category_name: string;
}

export default function AgentHomePage() {
  const [agent, setAgent] = useState<{
    full_name: string;
    employee_code: string;
    vehicle_type: string;
    max_capacity: number;
    current_load: number;
    base_city: string;
  } | null>(null);
  const [stats, setStats] = useState({
    assigned_today: 0,
    pending_collections: 0,
    completed_collections: 0,
    total_devices_collected: 0,
    assigned_vendors: 0,
  });
  const [assignments, setAssignments] = useState<AgentAssignment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/v1/dashboard/agent", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/v1/agents/me/assignments", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([dash, assign]) => {
        if (dash) {
          setAgent(dash.agent);
          setStats(dash.stats);
        }
        if (assign) {
          setAssignments(assign.assignments || []);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />;

  const activeQueue = assignments.filter((a) => !["Completed", "Failed"].includes(a.status));

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0f766e]">
            {agent?.employee_code} · {agent?.vehicle_type}
          </p>
          <h1 className="mt-0.5 text-xl sm:text-2xl font-bold text-gray-900">
            Field Operations — {agent?.full_name}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Base: {agent?.base_city} · Vehicle Load: {agent?.current_load}/{agent?.max_capacity} units
          </p>
        </div>
        <Link
          href="/agent/collections"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-5 py-3 text-sm font-bold text-white hover:bg-[#115e59]"
        >
          Open Active Queue <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-5">
        <KpiCard label="Today's Assigned" value={stats.assigned_today} icon={ClipboardList} accent="teal" />
        <KpiCard label="Pending Pickups" value={stats.pending_collections} icon={Truck} accent="amber" />
        <KpiCard label="Completed Batches" value={stats.completed_collections} icon={CheckCircle2} accent="emerald" />
        <KpiCard label="Devices Collected" value={stats.total_devices_collected} icon={PackageCheck} accent="teal" />
        <KpiCard label="Assigned Vendors" value={stats.assigned_vendors} icon={Users} accent="blue" />
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-gray-900">Active Route Queue</h2>
          <Link href="/agent/routes" className="text-xs font-semibold text-[#0f766e] hover:underline">
            View Route Map →
          </Link>
        </div>

        {activeQueue.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
            No pending collections in your queue. Check Collection History for completed visits.
          </div>
        ) : (
          <div className="space-y-3">
            {activeQueue.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-gray-900">{a.batch_code}</span>
                    <StatusBadge status={a.status} />
                    <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-700">
                      {a.total_devices} {a.category_name}
                    </span>
                  </div>
                  <p className="text-xs text-gray-700 flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#0f766e] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{a.collection_address}</span>
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {a.cluster_zone} · Est. {a.estimated_distance_km} km · Slot: {a.preferred_slot}
                  </p>
                </div>
                <Link
                  href={`/agent/verify?batchId=${a.batch_id}`}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0f766e] px-4 py-3 text-sm font-bold text-white hover:bg-[#115e59]"
                >
                  Open Pickup Workflow <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
