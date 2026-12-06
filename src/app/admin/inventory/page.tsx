"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lock, Unlock } from "lucide-react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";

interface AdminDeviceRow {
  id: string;
  device_code: string;
  business_name: string;
  city: string;
  category_name: string;
  brand: string;
  model: string;
  condition: string;
  estimated_value: number;
  status: string;
  identifier_masked: string | null;
  batch_code: string | null;
  unlocked_by_admin: boolean;
}

export default function AdminInventoryPage() {
  const { showToast } = useToast();
  const [devices, setDevices] = useState<AdminDeviceRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({ limit: "100" });
    if (statusFilter !== "all") qs.set("status", statusFilter);
    if (categoryFilter !== "all") qs.set("category", categoryFilter);
    if (search.trim()) qs.set("q", search.trim());
    const res = await fetch(`/api/v1/inventory?${qs.toString()}`, { cache: "no-store" });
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
    load();
  }, [load]);

  async function toggleUnlock(dev: AdminDeviceRow) {
    const res = await fetch(`/api/v1/inventory/devices/${dev.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminUnlock: !dev.unlocked_by_admin }),
    });
    if (res.ok) {
      showToast({
        type: "info",
        title: dev.unlocked_by_admin ? `Relocked ${dev.device_code}` : `Unlocked ${dev.device_code} for edit`,
      });
      load();
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Global Inventory Management</h1>
        <p className="text-sm text-gray-600">
          Inspect device stock across all retail partners and cities. Identifiers remain masked in list view.
        </p>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search device code, brand, vendor..."
          aria-label="Search global inventory"
          className="flex-1 min-w-52 rounded-xl border border-gray-300 px-3 py-2 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter status"
          className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="eligible">Eligible</option>
          <option value="batch_locked">Batch Locked</option>
          <option value="assigned_for_pickup">Assigned</option>
          <option value="collected">Collected</option>
          <option value="rejected">Rejected</option>
          <option value="settled">Settled</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter category"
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
          caption="Global device inventory"
          rows={devices}
          rowKey={(d) => d.id}
          columns={[
            {
              key: "code",
              label: "Device",
              isRowHeader: true,
              render: (d) => (
                <div>
                  <p className="font-mono text-xs font-bold">{d.device_code}</p>
                  <p className="text-xs text-gray-600">
                    {d.brand} {d.model}
                  </p>
                </div>
              ),
            },
            {
              key: "vendor",
              label: "Vendor & City",
              render: (d) => (
                <div className="text-xs">
                  <p className="font-semibold text-gray-900">{d.business_name}</p>
                  <p className="text-gray-500">{d.city}</p>
                </div>
              ),
            },
            {
              key: "cat",
              label: "Category",
              render: (d) => <span className="text-xs">{d.category_name}</span>,
            },
            {
              key: "val",
              label: "Est. Value",
              render: (d) => (
                <span className="font-semibold">₹{Number(d.estimated_value).toLocaleString("en-IN")}</span>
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
              render: (d) => <span className="font-mono text-xs">{d.batch_code || "—"}</span>,
            },
            {
              key: "lock",
              label: "Edit Lock",
              render: (d) => (
                <button
                  type="button"
                  onClick={() => toggleUnlock(d)}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  {d.unlocked_by_admin ? (
                    <>
                      <Unlock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" /> Unlocked
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Unlock
                    </>
                  )}
                </button>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
