"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Edit3, Lock, PackagePlus, Trash2 } from "lucide-react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/ToastProvider";

interface DeviceRow {
  id: string;
  device_code: string;
  category_name: string;
  category_slug: string;
  brand: string;
  model: string;
  condition: string;
  estimated_value: number;
  final_value: number | null;
  status: string;
  identifier_masked: string | null;
  batch_code: string | null;
  unlocked_by_admin: boolean;
  remarks: string | null;
  verification_code: string | null;
}

const LOCKED = new Set([
  "batch_locked",
  "assigned_for_pickup",
  "collected",
  "under_inspection",
  "accepted",
  "rejected",
  "settled",
]);

export default function VendorInventoryPage() {
  const { showToast } = useToast();
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<DeviceRow | null>(null);
  const [editCondition, setEditCondition] = useState("good");
  const [editRemarks, setEditRemarks] = useState("");

  const loadDevices = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (search.trim()) params.set("q", search.trim());

    const res = await fetch(`/api/v1/inventory?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setDevices(json.devices || []);
    }
    setLoading(false);
  }, [statusFilter, categoryFilter, search]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setSearch(q);
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  async function saveEdit(submitDraft = false) {
    if (!editing) return;
    const res = await fetch(`/api/v1/inventory/devices/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        condition: editCondition,
        remarks: editRemarks,
        submitDraft,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Update blocked", message: data.error });
      return;
    }
    showToast({
      type: "success",
      title: `Updated ${editing.device_code}`,
      message: data.autoBatch?.batchCode
        ? `Auto-batch ${data.autoBatch.batchCode} created!`
        : `Status: ${data.status}`,
    });
    setEditing(null);
    loadDevices();
  }

  async function deleteDevice(dev: DeviceRow) {
    const res = await fetch(`/api/v1/inventory/devices/${dev.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Cannot remove", message: data.error });
      return;
    }
    showToast({ type: "info", title: `Removed ${dev.device_code}` });
    loadDevices();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Inventory</h1>
          <p className="text-sm text-gray-600">
            Track device eligibility, masked identifiers, indicative valuations, and batch locks.
          </p>
        </div>
        <Link
          href="/vendor/add-device"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#115e59]"
        >
          <PackagePlus className="h-4 w-4" aria-hidden="true" />
          Add Device
        </Link>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search code, brand, model..."
          aria-label="Filter inventory by keyword"
          className="rounded-xl border border-gray-300 px-3 py-2 text-sm flex-1 min-w-48"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="eligible">Eligible</option>
          <option value="draft">Draft</option>
          <option value="pending_validation">Pending Validation</option>
          <option value="batch_locked">Batch Locked</option>
          <option value="assigned_for_pickup">Assigned for Pickup</option>
          <option value="collected">Collected</option>
          <option value="rejected">Rejected</option>
          <option value="settled">Settled</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Categories</option>
          <option value="smartphones">Smartphones</option>
          <option value="laptops">Laptops</option>
          <option value="tablets">Tablets</option>
          <option value="televisions">Televisions</option>
          <option value="appliances">Appliances</option>
        </select>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <ResponsiveTable
          caption="Vendor registered inventory devices"
          rows={devices}
          rowKey={(d) => d.id}
          emptyTitle="No devices match your filters"
          emptyDescription="Add a device or clear filters to view your registered inventory."
          columns={[
            {
              key: "code",
              label: "Device ID",
              isRowHeader: true,
              render: (d) => <span className="font-mono text-xs font-bold">{d.device_code}</span>,
            },
            {
              key: "device",
              label: "Product",
              render: (d) => (
                <div>
                  <p className="font-semibold text-gray-900">
                    {d.brand} {d.model}
                  </p>
                  <p className="text-xs text-gray-500">
                    {d.category_name} · {d.condition.replace("_", " ")}
                  </p>
                </div>
              ),
            },
            {
              key: "id",
              label: "Masked Identifier",
              render: (d) => (
                <div>
                  <span className="font-mono text-xs text-gray-600">{d.identifier_masked || "—"}</span>
                  {d.verification_code && (
                    <p className="mt-1 rounded-md bg-teal-50 px-2 py-1 text-center font-mono text-sm font-black tracking-[0.18em] text-[#0f766e]">
                      {d.verification_code}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: "value",
              label: "Est. / Final Value",
              render: (d) => (
                <div>
                  <p className="font-semibold text-gray-900">
                    ₹{Number(d.estimated_value).toLocaleString("en-IN")}
                  </p>
                  {d.final_value !== null && (
                    <p className="text-xs text-[#0f766e]">
                      Final: ₹{Number(d.final_value).toLocaleString("en-IN")}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: "status",
              label: "Status",
              render: (d) => <StatusBadge status={d.status} />,
            },
            {
              key: "batch",
              label: "Batch",
              render: (d) =>
                d.batch_code ? (
                  <span className="font-mono text-xs font-semibold text-indigo-700">{d.batch_code}</span>
                ) : (
                  <span className="text-xs text-gray-400">Unbatched</span>
                ),
            },
            {
              key: "actions",
              label: "Actions",
              render: (d) => {
                const isLocked = LOCKED.has(d.status) && !d.unlocked_by_admin;
                return isLocked ? (
                  <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Locked
                  </span>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(d);
                        setEditCondition(d.condition);
                        setEditRemarks(d.remarks || "");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDevice(d)}
                      aria-label={`Delete ${d.device_code}`}
                      className="inline-flex items-center rounded-lg border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              },
            },
          ]}
        />
      )}

      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Edit ${editing.device_code}` : "Edit Device"}
        subtitle={editing ? `${editing.brand} ${editing.model}` : undefined}
      >
        {editing && (
          <div className="space-y-4">
            <div>
              <label htmlFor="edit-cond" className="block text-sm font-semibold text-gray-800 mb-1">
                Device Condition
              </label>
              <select
                id="edit-cond"
                value={editCondition}
                onChange={(e) => setEditCondition(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm bg-white"
              >
                <option value="like_new">Like New</option>
                <option value="good">Good</option>
                <option value="fair">Fair</option>
                <option value="poor">Poor</option>
              </select>
            </div>
            <div>
              <label htmlFor="edit-rem" className="block text-sm font-semibold text-gray-800 mb-1">
                Remarks
              </label>
              <input
                id="edit-rem"
                type="text"
                value={editRemarks}
                onChange={(e) => setEditRemarks(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              {editing.status === "draft" && (
                <button
                  type="button"
                  onClick={() => saveEdit(true)}
                  className="rounded-xl bg-[#0f766e] px-4 py-2 text-xs font-bold text-white"
                >
                  Submit Draft & Evaluate
                </button>
              )}
              <button
                type="button"
                onClick={() => saveEdit(false)}
                className="rounded-xl border border-gray-300 bg-white px-4 py-2 text-xs font-bold text-gray-800"
              >
                Save Changes
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
