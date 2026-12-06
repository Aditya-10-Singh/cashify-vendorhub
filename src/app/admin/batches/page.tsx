"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Boxes, Plus, UserPlus } from "lucide-react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/ToastProvider";

interface AdminBatchRow {
  id: string;
  batch_code: string;
  category_name: string;
  cluster_zone: string;
  status: string;
  total_devices: number;
  accepted_devices: number;
  rejected_devices: number;
  estimated_value: number;
  agent_name: string | null;
  agent_code: string | null;
  creation_mode: string;
  vendor_names: string[];
}

interface AgentOption {
  id: string;
  employee_code: string;
  full_name: string;
  base_city: string;
  max_capacity: number;
  current_load: number;
  availability_status: string;
}

interface EligiblePoolDevice {
  id: string;
  device_code: string;
  category_id: string;
  category_name: string;
  brand: string;
  model: string;
  estimated_value: number;
  business_name: string;
  city: string;
}

export default function AdminBatchesPage() {
  const { showToast } = useToast();
  const [batches, setBatches] = useState<AdminBatchRow[]>([]);
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [eligiblePool, setEligiblePool] = useState<EligiblePoolDevice[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const [assignBatch, setAssignBatch] = useState<AdminBatchRow | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const [selectedDevices, setSelectedDevices] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const qs = statusFilter !== "all" ? `?status=${statusFilter}` : "";
    const [bRes, aRes, cRes] = await Promise.all([
      fetch(`/api/v1/batches${qs}`, { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/v1/agents", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/v1/clusters", { cache: "no-store" }).then((r) => r.json()),
    ]);
    setBatches(bRes.batches || []);
    setAgents(aRes.agents || []);
    setEligiblePool(cRes.eligiblePool || []);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function submitAssignment(autoOptimal: boolean) {
    if (!assignBatch) return;
    const res = await fetch(`/api/v1/batches/${assignBatch.id}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(autoOptimal ? {} : { agentId: selectedAgentId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Assignment failed", message: data.error });
      return;
    }
    showToast({
      type: "success",
      title: `Assigned ${data.assignment.agentName}`,
      message: `Route ~${data.assignment.route.totalDistanceKm} km generated.`,
    });
    setAssignBatch(null);
    loadAll();
  }

  async function submitManualBatch() {
    const chosen = eligiblePool.filter((d) => selectedDevices.includes(d.id));
    if (chosen.length === 0) return;
    const catId = chosen[0].category_id;
    const mismatch = chosen.some((d) => d.category_id !== catId);
    if (mismatch) {
      showToast({ type: "warning", title: "Select devices from a single category per batch" });
      return;
    }

    const res = await fetch("/api/v1/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "manual",
        categoryId: catId,
        deviceIds: selectedDevices,
        notes: "Created manually by Cashify Admin",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Batch creation failed", message: data.error });
      return;
    }
    showToast({ type: "success", title: `Batch ${data.batch.batchCode} Created` });
    setManualOpen(false);
    setSelectedDevices([]);
    loadAll();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Batch Management & Agent Dispatch</h1>
          <p className="text-sm text-gray-600">
            Monitor auto-generated batches, manually consolidate eligible devices, and assign collection agents.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setManualOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#115e59]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Create Manual Batch ({eligiblePool.length} ready)
        </button>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 flex flex-wrap gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter batches by status"
          className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Batch Statuses</option>
          <option value="pending">Pending Assignment</option>
          <option value="assigned">Assigned</option>
          <option value="en_route">En Route</option>
          <option value="arrived">Arrived</option>
          <option value="verification_in_progress">Verification In Progress</option>
          <option value="partially_collected">Partially Collected</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <ResponsiveTable
          caption="All system collection batches"
          rows={batches}
          rowKey={(b) => b.id}
          columns={[
            {
              key: "code",
              label: "Batch",
              isRowHeader: true,
              render: (b) => (
                <div>
                  <p className="font-mono text-xs font-bold">{b.batch_code}</p>
                  <p className="text-[11px] text-gray-500 capitalize">{b.creation_mode}</p>
                </div>
              ),
            },
            {
              key: "vendors",
              label: "Vendors & Zone",
              render: (b) => (
                <div className="text-xs">
                  <p className="font-semibold text-gray-900 truncate max-w-52">
                    {(b.vendor_names || []).filter(Boolean).join(", ")}
                  </p>
                  <p className="text-gray-500">{b.cluster_zone}</p>
                </div>
              ),
            },
            {
              key: "qty",
              label: "Devices",
              render: (b) => (
                <span className="text-xs">
                  <strong>{b.total_devices}</strong> ({b.category_name})
                </span>
              ),
            },
            {
              key: "val",
              label: "Est. Value",
              render: (b) => (
                <span className="font-semibold">₹{Number(b.estimated_value).toLocaleString("en-IN")}</span>
              ),
            },
            {
              key: "agent",
              label: "Agent",
              render: (b) =>
                b.agent_name ? (
                  <span className="text-xs font-medium">
                    {b.agent_name} ({b.agent_code})
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-amber-700">Unassigned</span>
                ),
            },
            {
              key: "status",
              label: "Status",
              render: (b) => <StatusBadge status={b.status} />,
            },
            {
              key: "actions",
              label: "Dispatch",
              render: (b) =>
                !["completed", "partially_collected", "cancelled"].includes(b.status) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAssignBatch(b);
                      setSelectedAgentId(agents[0]?.id || "");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0f766e] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    {b.agent_name ? "Reassign" : "Assign Agent"}
                  </button>
                ) : (
                  <span className="text-xs text-gray-400">Closed</span>
                ),
            },
          ]}
        />
      )}

      {/* Assign Agent Dialog */}
      <Dialog
        open={Boolean(assignBatch)}
        onClose={() => setAssignBatch(null)}
        title={`Assign Agent to ${assignBatch?.batch_code || ""}`}
        subtitle={assignBatch ? `${assignBatch.total_devices} devices · ${assignBatch.cluster_zone}` : undefined}
      >
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => submitAssignment(true)}
            className="w-full rounded-xl border border-[#0f766e] bg-[#ecfdf9] px-4 py-3 text-sm font-bold text-[#0f766e] hover:bg-teal-100"
          >
            Auto-Assign Closest Available Agent (Capacity & Proximity Heuristic)
          </button>

          <div className="border-t border-gray-100 pt-4 space-y-3">
            <label htmlFor="manual-agent-sel" className="block text-xs font-bold text-gray-700">
              Or choose agent manually:
            </label>
            <select
              id="manual-agent-sel"
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.full_name} ({a.employee_code}) · {a.base_city} · Load {a.current_load}/{a.max_capacity}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => submitAssignment(false)}
              className="w-full rounded-xl bg-[#0f766e] px-4 py-2.5 text-sm font-bold text-white"
            >
              Confirm Manual Assignment
            </button>
          </div>
        </div>
      </Dialog>

      {/* Create Manual Batch Dialog */}
      <Dialog
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Create Manual Collection Batch"
        subtitle="Select unlocked eligible devices from the same product category."
      >
        <div className="space-y-3">
          {eligiblePool.length === 0 ? (
            <p className="text-sm text-gray-500">No unlocked eligible devices currently available.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {eligiblePool.map((d) => {
                const checked = selectedDevices.includes(d.id);
                return (
                  <label
                    key={d.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-xs cursor-pointer ${
                      checked ? "border-[#0f766e] bg-[#ecfdf9]" : "border-gray-200"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedDevices((prev) =>
                            checked ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                          )
                        }
                        className="h-4 w-4 accent-[#0f766e]"
                      />
                      <div>
                        <p className="font-bold text-gray-900">
                          {d.device_code} · {d.brand} {d.model}
                        </p>
                        <p className="text-gray-500">
                          {d.business_name} ({d.city}) · {d.category_name}
                        </p>
                      </div>
                    </div>
                    <span className="font-bold">₹{Number(d.estimated_value).toLocaleString("en-IN")}</span>
                  </label>
                );
              })}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={selectedDevices.length === 0}
              onClick={submitManualBatch}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f766e] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              <Boxes className="h-4 w-4" aria-hidden="true" /> Lock {selectedDevices.length} Device(s) into Batch
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
