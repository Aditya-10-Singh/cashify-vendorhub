"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Clock,
  IndianRupee,
  PackageCheck,
  PackagePlus,
  ShieldAlert,
  Smartphone,
  Truck,
  Wallet,
} from "lucide-react";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface VendorDashboardData {
  vendor: {
    id: string;
    vendor_code: string;
    approval_status: string;
    cluster_zone: string;
    business_name: string;
    city: string;
    rejection_reason?: string | null;
  } | null;
  threshold: number;
  cards: {
    totalDevicesRegistered: number;
    eligibleDevices: number;
    unlockedEligibleDevices: number;
    pendingVerification: number;
    devicesInActiveBatches: number;
    estimatedInventoryValue: number;
    totalDevicesCollected: number;
    pendingSettlement: number;
    completedSettlement: number;
    completedCollections: number;
    rejectedCount: number;
    availableInventory: number;
  };
  nextScheduledCollections: Array<{
    id: string;
    batch_code: string;
    status: string;
    preferred_date: string;
    preferred_slot: string;
    total_devices: number;
    estimated_value: number;
    agent_name?: string | null;
    agent_code?: string | null;
  }>;
  recentActivity: Array<{
    action: string;
    entity_type: string;
    created_at: string;
  }>;
}

export default function VendorOverviewPage() {
  const [data, setData] = useState<VendorDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/dashboard/vendor", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-2xl bg-gray-200/70 animate-pulse" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-gray-200/70 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!data || !data.vendor) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-6 text-sm text-red-700">
        Unable to load vendor dashboard. Please sign in as a vendor partner.
      </div>
    );
  }

  const { vendor, cards, threshold } = data;
  const progressPct = Math.min(100, Math.round((cards.unlockedEligibleDevices / Math.max(1, threshold)) * 100));
  const remainingToBatch = Math.max(0, threshold - cards.unlockedEligibleDevices);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{vendor.business_name}</h1>
            <StatusBadge status={vendor.approval_status} />
            <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-mono font-semibold text-gray-700">
              {vendor.vendor_code}
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-600">
            Cluster: <strong className="text-gray-900">{vendor.cluster_zone}</strong> · {vendor.city}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/vendor/add-device"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#115e59]"
          >
            <PackagePlus className="h-4 w-4" aria-hidden="true" />
            Add Device
          </Link>
          <Link
            href="/vendor/inventory"
            className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50"
          >
            View Inventory
          </Link>
          <Link
            href="/vendor/batches"
            className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50"
          >
            View Batches
          </Link>
        </div>
      </div>

      {/* Account Approval Status Notice */}
      {vendor.approval_status !== "approved" && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-sm text-amber-900"
        >
          <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-bold">
              Account Status: {vendor.approval_status.replace(/_/g, " ").toUpperCase()}
            </p>
            <p className="mt-0.5 text-xs">
              {vendor.approval_status === "pending_approval"
                ? "Your onboarding KYC is pending Cashify Admin review. You may save drafts, and eligible batch submission activates immediately upon approval."
                : vendor.rejection_reason || "Please contact Cashify Partner Support for account reactivation."}
            </p>
          </div>
        </div>
      )}

      {/* Collection Readiness Indicator */}
      <div className="rounded-2xl border border-teal-200 bg-gradient-to-r from-[#ecfdf9] to-white p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#0f766e]">
              Smart Batch Readiness Indicator
            </p>
            <h2 className="mt-1 text-base sm:text-lg font-bold text-gray-900">
              {remainingToBatch === 0
                ? "Threshold met — your unbatched eligible stock is collection-ready!"
                : `${cards.unlockedEligibleDevices} of ${threshold} eligible unbatched devices registered (${remainingToBatch} more triggers automatic batch creation)`}
            </h2>
          </div>
          <Link
            href="/vendor/add-device"
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#0f766e] px-4 py-2 text-xs font-bold text-white hover:bg-[#115e59]"
          >
            Register Next Device <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-teal-100">
          <div
            className="h-full rounded-full bg-[#0f766e] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* 8 Summary Cards from Actual Database Values */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Devices Registered"
          value={cards.totalDevicesRegistered}
          subtext={`${cards.rejectedCount} rejected across history`}
          icon={Smartphone}
          accent="teal"
        />
        <KpiCard
          label="Eligible Devices"
          value={cards.eligibleDevices}
          subtext={`${cards.unlockedEligibleDevices} ready in current queue`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <KpiCard
          label="Pending Verification"
          value={cards.pendingVerification}
          subtext="Drafts & under-inspection units"
          icon={Clock}
          accent="amber"
        />
        <KpiCard
          label="Devices in Active Batches"
          value={cards.devicesInActiveBatches}
          subtext="Batch-locked or assigned pickup"
          icon={Boxes}
          accent="blue"
        />
        <KpiCard
          label="Estimated Inventory Value"
          value={`₹${cards.estimatedInventoryValue.toLocaleString("en-IN")}`}
          subtext="Configured pricing rules"
          icon={IndianRupee}
          accent="teal"
        />
        <KpiCard
          label="Total Devices Collected"
          value={cards.totalDevicesCollected}
          subtext="Verified & handed to Cashify"
          icon={PackageCheck}
          accent="emerald"
        />
        <KpiCard
          label="Pending Settlement"
          value={`₹${cards.pendingSettlement.toLocaleString("en-IN")}`}
          subtext={`₹${cards.completedSettlement.toLocaleString("en-IN")} settled`}
          icon={Wallet}
          accent="amber"
        />
        <KpiCard
          label="Completed Collections"
          value={cards.completedCollections}
          subtext="Closed bulk pickup visits"
          icon={Truck}
          accent="slate"
        />
        <KpiCard
          label="Available Inventory"
          value={cards.availableInventory}
          subtext="Phones remaining at your store; collected units are removed"
          icon={Boxes}
          accent="teal"
        />
      </div>

      {/* Next Scheduled Collection & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-gray-900">Next Scheduled Collections</h2>
            <Link href="/vendor/tracking" className="text-xs font-semibold text-[#0f766e] hover:underline">
              Track Pickups →
            </Link>
          </div>
          {data.nextScheduledCollections.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
              No active pickup batches scheduled. Register eligible devices to auto-generate a batch.
            </div>
          ) : (
            <div className="space-y-3">
              {data.nextScheduledCollections.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-gray-900">{b.batch_code}</span>
                      <StatusBadge status={b.status} />
                    </div>
                    <p className="mt-1 text-xs text-gray-600">
                      {b.total_devices} devices · Est. ₹{Number(b.estimated_value).toLocaleString("en-IN")} ·{" "}
                      {b.preferred_date || "Date TBD"} ({b.preferred_slot})
                    </p>
                    {b.agent_name && (
                      <p className="mt-1 text-xs font-medium text-[#0f766e]">
                        Assigned Agent: {b.agent_name} ({b.agent_code})
                      </p>
                    )}
                  </div>
                  <Link
                    href="/vendor/batches"
                    className="shrink-0 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Open Batch
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-gray-900 mb-4">Recent Activity</h2>
          {data.recentActivity.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              No recent activity recorded yet.
            </div>
          ) : (
            <ul className="space-y-3">
              {data.recentActivity.slice(0, 6).map((act, idx) => (
                <li key={idx} className="flex items-start justify-between gap-3 border-b border-gray-100 pb-2.5 last:border-0">
                  <div>
                    <p className="text-xs font-semibold text-gray-900">{act.action.replace(/_/g, " ")}</p>
                    <p className="text-[11px] text-gray-500 capitalize">{act.entity_type}</p>
                  </div>
                  <span className="text-[11px] text-gray-400 whitespace-nowrap">
                    {new Date(act.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
