"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface VendorDashboardAnalytics {
  cards: {
    totalDevicesRegistered: number;
    totalDevicesCollected: number;
    rejectedCount: number;
    completedCollections: number;
    completedSettlement: number;
    pendingSettlement: number;
  };
  categoryBreakdown: Array<{ name: string; count: number; value: number }>;
}

export default function VendorAnalyticsPage() {
  const [data, setData] = useState<VendorDashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/dashboard/vendor", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="h-72 rounded-2xl bg-gray-200/70 animate-pulse" />;
  if (!data) return null;

  const processed = data.cards.totalDevicesCollected + data.cards.rejectedCount;
  const acceptanceRate = processed > 0 ? Math.round((data.cards.totalDevicesCollected / processed) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Vendor Performance Analytics</h1>
        <p className="text-sm text-gray-600">
          Real database metrics across your submitted inventory, verification acceptance rate, and category mix.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-gray-500">Verification Acceptance Rate</p>
          <p className="mt-2 text-3xl font-extrabold text-[#0f766e]">{acceptanceRate}%</p>
          <p className="mt-1 text-xs text-gray-500">
            {data.cards.totalDevicesCollected} accepted / {processed} verified
          </p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-gray-500">Completed Bulk Pickups</p>
          <p className="mt-2 text-3xl font-extrabold text-gray-900">{data.cards.completedCollections}</p>
          <p className="mt-1 text-xs text-gray-500">Consolidated store pickups closed</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-gray-500">Total Settled Payout</p>
          <p className="mt-2 text-3xl font-extrabold text-emerald-700">
            ₹{data.cards.completedSettlement.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-gray-500">Simulated partner ledger</p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-bold text-gray-900 mb-4">Registered Devices & Value by Category</h2>
        {data.categoryBreakdown.length === 0 ? (
          <p className="text-sm text-gray-500">No inventory data yet.</p>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.categoryBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Devices" fill="#0f766e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
