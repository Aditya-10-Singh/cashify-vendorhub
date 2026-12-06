"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Boxes,
  CheckCircle2,
  Download,
  IndianRupee,
  PackageCheck,
  ShieldCheck,
  Smartphone,
  Store,
  Truck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { KpiCard } from "@/components/ui/KpiCard";
import { GeoClusterMap, type MapVendorNode } from "@/components/ui/GeoClusterMap";

const PIE_COLORS = ["#0f766e", "#42c8b7", "#0284c7", "#d97706", "#7c3aed", "#64748b"];

interface OverviewKpis {
  totalDevicesRegistered: number;
  eligibleDevices: number;
  devicesCollected: number;
  activeVendors: number;
  activeAgents: number;
  completedBatches: number;
  avgDevicesPerBatch: number;
  estimatedInventoryValue: number;
  costPerDevice: number;
  verificationSuccessRate: number;
}

export default function AdminOverviewPage() {
  const [range, setRange] = useState("90d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [city, setCity] = useState("all");
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);

  const [kpis, setKpis] = useState<OverviewKpis | null>(null);
  const [dailyTrends, setDailyTrends] = useState<Array<{ day: string; registered: number; collected: number }>>([]);
  const [categoryDist, setCategoryDist] = useState<Array<{ name: string; count: number; total_value: number }>>([]);
  const [pickupEff, setPickupEff] = useState<
    Array<{ agent_name: string; avg_devices_per_visit: number; avg_cost_per_device: number; pickups_count: number }>
  >([]);
  const [vendorPerf, setVendorPerf] = useState<
    Array<{ business_name: string; total_devices: number; verification_success_rate: number }>
  >([]);
  const [geoSupply, setGeoSupply] = useState<MapVendorNode[]>([]);
  const [verSummary, setVerSummary] = useState<{
    accepted: number;
    rejected: number;
    condition_mismatches: number;
    identity_review_cases: number;
    pending_verification: number;
  } | null>(null);
  const [stlSummary, setStlSummary] = useState<{
    total_value: number;
    pending_value: number;
    completed_value: number;
    exception_value: number;
  } | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({ range, city, category });
    if (range === "custom" && fromDate) {
      qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
    }

    const [ov, col, vnd, ver, stl] = await Promise.all([
      fetch(`/api/v1/analytics/overview?${qs.toString()}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/v1/analytics/collections?${qs.toString()}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/v1/analytics/vendors?${qs.toString()}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/v1/analytics/verification?${qs.toString()}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/v1/analytics/settlements`, { cache: "no-store" }).then((r) => r.json()),
    ]);

    setKpis(ov.kpis || null);
    setDailyTrends(col.dailyTrends || []);
    setCategoryDist(col.categoryDistribution || []);
    setPickupEff(col.pickupEfficiency || []);
    setGeoSupply(col.geoSupplyMap || []);
    setVendorPerf((vnd.vendors || []).slice(0, 7));
    setVerSummary(ver.summary || null);
    setStlSummary(stl.summary || null);
    setLoading(false);
  }, [range, fromDate, toDate, city, category]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const verificationChartData = verSummary
    ? [
        { metric: "Accepted", count: verSummary.accepted },
        { metric: "Rejected", count: verSummary.rejected },
        { metric: "Cond. Mismatch", count: verSummary.condition_mismatches },
        { metric: "ID Review", count: verSummary.identity_review_cases },
        { metric: "Pending", count: verSummary.pending_verification },
      ]
    : [];

  const settlementChartData = stlSummary
    ? [
        { stage: "Total Value", amount: stlSummary.total_value },
        { stage: "Completed", amount: stlSummary.completed_value },
        { stage: "Pending", amount: stlSummary.pending_value },
        { stage: "Hold/Disputed", amount: stlSummary.exception_value },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Operations Control Tower</h1>
          <p className="text-sm text-gray-600">
            Live database intelligence across vendor supply, bulk batching, agent efficiency, and settlements.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/v1/exports/devices"
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-800 hover:bg-gray-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export Devices CSV
          </a>
          <a
            href="/api/v1/exports/batches"
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-800 hover:bg-gray-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export Batches CSV
          </a>
        </div>
      </div>

      {/* Global Filters */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 flex flex-wrap items-center gap-3 shadow-xs">
        <select
          aria-label="Date range filter"
          value={range}
          onChange={(e) => setRange(e.target.value)}
          className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-medium"
        >
          <option value="today">Today</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
          <option value="90d">Last 90 Days</option>
          <option value="all">All Time</option>
          <option value="custom">Custom Date Range</option>
        </select>

        {range === "custom" && (
          <>
            <input
              type="date"
              aria-label="Start date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
            <input
              type="date"
              aria-label="End date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </>
        )}

        <select
          aria-label="Location city filter"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-medium"
        >
          <option value="all">All Market Cities</option>
          <option value="Gurugram">Gurugram</option>
          <option value="New Delhi">New Delhi</option>
          <option value="Noida">Noida</option>
          <option value="Bengaluru">Bengaluru</option>
        </select>

        <select
          aria-label="Product category filter"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-medium"
        >
          <option value="all">All Product Categories</option>
          <option value="smartphones">Smartphones</option>
          <option value="laptops">Laptops</option>
          <option value="tablets">Tablets</option>
          <option value="televisions">Televisions</option>
          <option value="appliances">Appliances</option>
          <option value="two-wheelers">Two-Wheelers</option>
        </select>
      </div>

      {/* 10 KPI Cards */}
      {loading || !kpis ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-gray-200/70 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCard label="Total Devices" value={kpis.totalDevicesRegistered} icon={Smartphone} accent="teal" />
          <KpiCard label="Eligible Devices" value={kpis.eligibleDevices} icon={CheckCircle2} accent="emerald" />
          <KpiCard label="Devices Collected" value={kpis.devicesCollected} icon={PackageCheck} accent="teal" />
          <KpiCard label="Active Vendors" value={kpis.activeVendors} icon={Store} accent="blue" />
          <KpiCard label="Active Agents" value={kpis.activeAgents} icon={Truck} accent="slate" />
          <KpiCard label="Completed Batches" value={kpis.completedBatches} icon={Boxes} accent="emerald" />
          <KpiCard label="Avg Devices / Batch" value={kpis.avgDevicesPerBatch} icon={Activity} accent="teal" />
          <KpiCard
            label="Est. Inventory Value"
            value={`₹${kpis.estimatedInventoryValue.toLocaleString("en-IN")}`}
            icon={IndianRupee}
            accent="emerald"
          />
          <KpiCard
            label="Cost / Collected Device"
            value={`₹${kpis.costPerDevice.toLocaleString("en-IN")}`}
            icon={Truck}
            accent="amber"
          />
          <KpiCard
            label="Verification Success"
            value={`${kpis.verificationSuccessRate}%`}
            icon={ShieldCheck}
            accent="teal"
          />
        </div>
      )}

      {/* Charts Row 1: Collection Trends & Category Distribution */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-gray-900 mb-4">1. Device Collection Trends (Daily)</h2>
          {dailyTrends.length === 0 ? (
            <p className="text-sm text-gray-500 py-12 text-center">No trend records in selected filter.</p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="registered" name="Registered" stroke="#0284c7" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="collected" name="Collected" stroke="#0f766e" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-gray-900 mb-4">2. Product Category Distribution</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryDist.filter((c) => c.count > 0)}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {categoryDist
                    .filter((c) => c.count > 0)
                    .map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Vendor Performance & Pickup Efficiency */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-gray-900 mb-4">3. Top Vendors by Device Volume</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={vendorPerf} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="business_name" width={135} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="total_devices" name="Devices" fill="#0f766e" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-gray-900 mb-4">
            4. Pickup Efficiency (Avg Devices/Visit & Cost/Device ₹)
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pickupEff}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="agent_name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="avg_devices_per_visit" name="Avg Devices/Visit" fill="#42c8b7" radius={[6, 6, 0, 0]} />
                <Bar dataKey="avg_cost_per_device" name="Avg Cost/Device (₹)" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Chart 5: Geographical Market Intelligence */}
      <GeoClusterMap
        vendors={geoSupply}
        title="5. Geographical Market Intelligence & Supply Density"
      />

      {/* Charts 6 & 7: Verification Analytics & Settlement Analytics */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-gray-900 mb-4">6. Verification & Risk Analytics</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={verificationChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Units" fill="#0f766e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-gray-900 mb-4">7. Settlement Analytics (Simulated ₹)</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={settlementChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="amount" name="Amount (₹)" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
