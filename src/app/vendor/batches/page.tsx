"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Calendar, Eye, Truck } from "lucide-react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/ToastProvider";

interface BatchRow {
  id: string;
  batch_code: string;
  category_name: string;
  cluster_zone: string;
  status: string;
  total_devices: number;
  accepted_devices: number;
  rejected_devices: number;
  estimated_value: number;
  verified_value: number;
  preferred_date: string | null;
  preferred_slot: string | null;
  agent_name: string | null;
  agent_code: string | null;
  creation_mode: string;
}

interface BatchDetailItem {
  id: string;
  device_code: string;
  brand: string;
  model: string;
  device_status: string;
  item_status: string;
  estimated_value: number;
  final_value: number | null;
  notes: string | null;
}

export default function VendorBatchesPage() {
  const { showToast } = useToast();
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBatch, setSelectedBatch] = useState<BatchRow | null>(null);
  const [batchItems, setBatchItems] = useState<BatchDetailItem[]>([]);
  const [rescheduleTarget, setRescheduleTarget] = useState<BatchRow | null>(null);
  const [newDate, setNewDate] = useState("");
  const [newSlot, setNewSlot] = useState("10:00 AM - 01:00 PM");

  const loadBatches = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/v1/batches", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setBatches(json.batches || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  async function requestManualPickup() {
    const res = await fetch("/api/v1/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "manual", categoryId: "cat-smartphones" }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "warning", title: "Cannot request batch", message: data.error });
      return;
    }
    showToast({
      type: "success",
      title: `Pickup Batch ${data.batch?.batchCode || ""} Requested`,
      message: `${data.batch?.deviceCount || ""} eligible devices consolidated.`,
    });
    loadBatches();
  }

  async function inspectBatch(b: BatchRow) {
    setSelectedBatch(b);
    const res = await fetch(`/api/v1/batches/${b.id}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setBatchItems(json.items || []);
    }
  }

  async function saveReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    const res = await fetch(`/api/v1/batches/${rescheduleTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferredDate: newDate, preferredSlot: newSlot }),
    });
    if (!res.ok) {
      showToast({ type: "error", title: "Reschedule failed" });
      return;
    }
    showToast({ type: "success", title: "Pickup schedule updated" });
    setRescheduleTarget(null);
    loadBatches();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Collection Batches</h1>
          <p className="text-sm text-gray-600">
            View auto-generated or requested bulk pickup batches, assigned agents, and item decisions.
          </p>
        </div>
        <button
          type="button"
          onClick={requestManualPickup}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#115e59]"
        >
          <Truck className="h-4 w-4" aria-hidden="true" />
          Request Pickup for Eligible Stock
        </button>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <ResponsiveTable
          caption="Vendor collection batches"
          rows={batches}
          rowKey={(b) => b.id}
          emptyTitle="No collection batches yet"
          emptyDescription="Once you register eligible devices, Cashify VendorHub groups them into bulk batches."
          columns={[
            {
              key: "code",
              label: "Batch ID",
              isRowHeader: true,
              render: (b) => (
                <div>
                  <p className="font-mono text-xs font-bold text-gray-900">{b.batch_code}</p>
                  <p className="text-[11px] text-gray-500 capitalize">{b.creation_mode}</p>
                </div>
              ),
            },
            {
              key: "category",
              label: "Category & Devices",
              render: (b) => (
                <div>
                  <p className="font-semibold text-gray-900">{b.category_name}</p>
                  <p className="text-xs text-gray-500">
                    {b.total_devices} total · {b.accepted_devices} accepted · {b.rejected_devices} rejected
                  </p>
                </div>
              ),
            },
            {
              key: "value",
              label: "Estimated / Verified",
              render: (b) => (
                <div>
                  <p className="font-semibold">₹{Number(b.estimated_value).toLocaleString("en-IN")}</p>
                  {Number(b.verified_value) > 0 && (
                    <p className="text-xs text-[#0f766e]">
                      Verified: ₹{Number(b.verified_value).toLocaleString("en-IN")}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: "schedule",
              label: "Pickup Window",
              render: (b) => (
                <div className="text-xs">
                  <p className="font-medium text-gray-800">{b.preferred_date || "TBD"}</p>
                  <p className="text-gray-500">{b.preferred_slot || "Standard"}</p>
                </div>
              ),
            },
            {
              key: "agent",
              label: "Assigned Agent",
              render: (b) =>
                b.agent_name ? (
                  <span className="text-xs font-medium text-gray-800">
                    {b.agent_name} ({b.agent_code})
                  </span>
                ) : (
                  <span className="text-xs text-gray-400">Awaiting Assignment</span>
                ),
            },
            {
              key: "status",
              label: "Status",
              render: (b) => <StatusBadge status={b.status} />,
            },
            {
              key: "actions",
              label: "Actions",
              render: (b) => (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => inspectBatch(b)}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Details
                  </button>
                  {["pending", "assigned", "accepted"].includes(b.status) && (
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleTarget(b);
                        setNewDate(b.preferred_date || new Date().toISOString().slice(0, 10));
                        setNewSlot(b.preferred_slot || "10:00 AM - 01:00 PM");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-[#ecfdf9] px-2.5 py-1 text-xs font-semibold text-[#0f766e]"
                    >
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" /> Reschedule
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      <Dialog
        open={Boolean(selectedBatch)}
        onClose={() => setSelectedBatch(null)}
        title={selectedBatch ? `Batch ${selectedBatch.batch_code}` : "Batch Details"}
        subtitle={selectedBatch ? `${selectedBatch.category_name} · ${selectedBatch.cluster_zone}` : undefined}
      >
        <div className="space-y-3">
          {batchItems.map((it) => (
            <div key={it.id} className="rounded-xl border border-gray-200 p-3 flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-gray-900">
                  {it.brand} {it.model}{" "}
                  <span className="font-mono text-xs font-normal text-gray-500">({it.device_code})</span>
                </p>
                <p className="text-xs text-gray-600 mt-0.5">
                  Est: ₹{Number(it.estimated_value).toLocaleString("en-IN")}
                  {it.final_value !== null && ` · Final: ₹${Number(it.final_value).toLocaleString("en-IN")}`}
                </p>
                {it.notes && <p className="text-xs text-amber-700 mt-1">Note: {it.notes}</p>}
              </div>
              <StatusBadge status={it.item_status} />
            </div>
          ))}
        </div>
      </Dialog>

      <Dialog
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title={`Reschedule ${rescheduleTarget?.batch_code || "Batch"}`}
      >
        <form onSubmit={saveReschedule} className="space-y-4">
          <div>
            <label htmlFor="resched-date" className="block text-sm font-semibold text-gray-800 mb-1">
              Preferred Pickup Date
            </label>
            <input
              id="resched-date"
              type="date"
              required
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="resched-slot" className="block text-sm font-semibold text-gray-800 mb-1">
              Time Slot
            </label>
            <select
              id="resched-slot"
              value={newSlot}
              onChange={(e) => setNewSlot(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm bg-white"
            >
              <option>10:00 AM - 01:00 PM</option>
              <option>01:00 PM - 04:00 PM</option>
              <option>04:00 PM - 07:00 PM</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="rounded-xl bg-[#0f766e] px-4 py-2 text-xs font-bold text-white"
            >
              Confirm Schedule
            </button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
