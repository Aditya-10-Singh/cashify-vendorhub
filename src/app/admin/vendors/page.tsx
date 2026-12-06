"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, PauseCircle, RefreshCw, XCircle } from "lucide-react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";

interface VendorAdminRow {
  id: string;
  vendor_code: string;
  business_name: string;
  owner_name: string;
  email: string;
  city: string;
  cluster_zone: string;
  approval_status: string;
  kyc_status: string;
  total_devices: number;
  eligible_devices: number;
}

export default function AdminVendorsPage() {
  const { showToast } = useToast();
  const [vendors, setVendors] = useState<VendorAdminRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const loadVendors = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (statusFilter !== "all") qs.set("status", statusFilter);
    if (search.trim()) qs.set("q", search.trim());
    const res = await fetch(`/api/v1/vendors?${qs.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setVendors(json.vendors || []);
    }
    setLoading(false);
  }, [statusFilter, search]);

  useEffect(() => {
    loadVendors();
  }, [loadVendors]);

  async function handleApproval(vendorId: string, action: "approve" | "reject" | "suspend" | "reactivate") {
    const res = await fetch(`/api/v1/vendors/${vendorId}/approval`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        reason: action === "reject" ? "KYC verification discrepancy" : undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Action failed", message: data.error });
      return;
    }
    showToast({
      type: "success",
      title: `Vendor ${action}d`,
      message: `Status is now ${data.vendor?.approvalStatus}`,
    });
    loadVendors();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Vendor Management & KYC Approvals</h1>
        <p className="text-sm text-gray-600">
          Approve partner applications, manage active retail stores, and monitor unbatched eligible supply.
        </p>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search shop name, owner, code, cluster..."
          aria-label="Search vendors"
          className="flex-1 min-w-52 rounded-xl border border-gray-300 px-3 py-2 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter vendor status"
          className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <ResponsiveTable
          caption="Registered vendor partners"
          rows={vendors}
          rowKey={(v) => v.id}
          columns={[
            {
              key: "code",
              label: "Vendor",
              isRowHeader: true,
              render: (v) => (
                <div>
                  <p className="font-bold text-gray-900">{v.business_name}</p>
                  <p className="text-xs text-gray-500">
                    {v.vendor_code} · {v.owner_name}
                  </p>
                </div>
              ),
            },
            {
              key: "zone",
              label: "Cluster & City",
              render: (v) => (
                <div className="text-xs">
                  <p className="font-medium text-gray-800">{v.cluster_zone}</p>
                  <p className="text-gray-500">{v.city}</p>
                </div>
              ),
            },
            {
              key: "supply",
              label: "Supply",
              render: (v) => (
                <span className="text-xs">
                  <strong className="text-[#0f766e]">{v.eligible_devices}</strong> eligible / {v.total_devices} total
                </span>
              ),
            },
            {
              key: "status",
              label: "Approval Status",
              render: (v) => <StatusBadge status={v.approval_status} />,
            },
            {
              key: "actions",
              label: "Admin Actions",
              render: (v) => (
                <div className="flex flex-wrap gap-1.5">
                  {v.approval_status === "pending_approval" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleApproval(v.id, "approve")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproval(v.id, "reject")}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Reject
                      </button>
                    </>
                  )}
                  {v.approval_status === "approved" && (
                    <button
                      type="button"
                      onClick={() => handleApproval(v.id, "suspend")}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800"
                    >
                      <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" /> Suspend
                    </button>
                  )}
                  {(v.approval_status === "suspended" || v.approval_status === "rejected") && (
                    <button
                      type="button"
                      onClick={() => handleApproval(v.id, "reactivate")}
                      className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-[#ecfdf9] px-2.5 py-1 text-xs font-bold text-[#0f766e]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Reactivate
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
