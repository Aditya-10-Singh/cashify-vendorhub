"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, MapPin, Navigation, Play, ShieldCheck } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";

interface AssignmentRow {
  id: string;
  batch_id: string;
  batch_code: string;
  status: string;
  total_devices: number;
  accepted_devices: number;
  rejected_devices: number;
  estimated_value: number;
  cluster_zone: string;
  collection_address: string;
  preferred_date: string | null;
  preferred_slot: string | null;
  estimated_distance_km: number;
  estimated_duration_min: number;
  category_name: string;
}

export default function AgentCollectionsPage() {
  const { showToast } = useToast();
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"active" | "all">("active");

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/v1/agents/me/assignments", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setAssignments(json.assignments || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  async function triggerStep(batchId: string, endpoint: "start" | "arrive", body?: Record<string, unknown>) {
    const res = await fetch(`/api/v1/collections/${batchId}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Action failed", message: data.error });
      return;
    }
    showToast({ type: "success", title: `Status updated to ${data.status}` });
    loadAssignments();
  }

  const visible =
    filter === "active"
      ? assignments.filter((a) => !["Completed", "Failed"].includes(a.status))
      : assignments;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Assigned Collections</h1>
          <p className="text-sm text-gray-600">
            Mobile-first field dispatch queue. Accept, navigate, mark arrival, and verify devices on-site.
          </p>
        </div>
        <div className="flex rounded-xl border border-gray-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setFilter("active")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
              filter === "active" ? "bg-[#0f766e] text-white" : "text-gray-600"
            }`}
          >
            Active Queue
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
              filter === "all" ? "bg-[#0f766e] text-white" : "text-gray-600"
            }`}
          >
            All Assignments
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          No matching collections found.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((a) => (
            <div key={a.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-bold text-gray-900">{a.batch_code}</span>
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="mt-1 text-xs font-medium text-gray-600">
                    {a.category_name} · {a.total_devices} devices · Est. ₹
                    {Number(a.estimated_value).toLocaleString("en-IN")}
                  </p>
                </div>
                <span className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">
                  {a.estimated_distance_km} km
                </span>
              </div>

              <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-700 space-y-1">
                <p className="font-semibold text-gray-900 flex items-start gap-1.5">
                  <MapPin className="h-4 w-4 text-[#0f766e] shrink-0" aria-hidden="true" />
                  <span>{a.collection_address}</span>
                </p>
                <p className="text-gray-500 pl-5">
                  Zone: {a.cluster_zone} · Window: {a.preferred_date} ({a.preferred_slot})
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {a.status === "Assigned" && (
                  <button
                    type="button"
                    onClick={() => triggerStep(a.batch_id, "start", { acceptOnly: true })}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#0f766e] bg-[#ecfdf9] px-4 py-3 text-xs font-bold text-[#0f766e]"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Accept Batch
                  </button>
                )}
                {["Assigned", "Accepted", "Rescheduled"].includes(a.status) && (
                  <button
                    type="button"
                    onClick={() => triggerStep(a.batch_id, "start")}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-3 text-xs font-bold text-white"
                  >
                    <Navigation className="h-4 w-4" aria-hidden="true" /> Start Navigation
                  </button>
                )}
                {a.status === "En Route" && (
                  <button
                    type="button"
                    onClick={() => triggerStep(a.batch_id, "arrive")}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-3 text-xs font-bold text-white"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" /> Mark Arrived at Shop
                  </button>
                )}
                <Link
                  href={`/agent/verify?batchId=${a.batch_id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0f766e] px-4 py-3 text-xs font-bold text-white hover:bg-[#115e59]"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Verify & Close
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
