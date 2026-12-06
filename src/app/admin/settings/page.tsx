"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw, Save } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

export default function AdminSettingsPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [rules, setRules] = useState({
    minDevicesPerBatch: 5,
    maxDevicesPerBatch: 25,
    minEstimatedValue: 15000,
    maxCollectionRadiusKm: 8,
    agentDefaultCapacity: 30,
    autoBatchEnabled: true,
    preferredCollectionDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    availableTimeSlots: ["10:00 AM - 01:00 PM", "01:00 PM - 04:00 PM", "04:00 PM - 07:00 PM"],
    categoryRestrictions: [] as string[],
  });

  useEffect(() => {
    fetch("/api/v1/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.settings?.aggregation_rules) {
          setRules((prev) => ({ ...prev, ...d.settings.aggregation_rules }));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: "aggregation_rules", value: rules }),
    });
    setSaving(false);
    if (!res.ok) {
      showToast({ type: "error", title: "Failed to save settings" });
      return;
    }
    showToast({
      type: "success",
      title: "Aggregation Engine Rules Saved",
      message: `Batch threshold set to ${rules.minDevicesPerBatch}–${rules.maxDevicesPerBatch} devices.`,
    });
  }

  async function handleResetDemo() {
    setResetting(true);
    const res = await fetch("/api/v1/demo/reset", { method: "POST" });
    const data = await res.json();
    setResetting(false);
    if (!res.ok) {
      showToast({ type: "error", title: "Reset failed", message: data.error });
      return;
    }
    showToast({ type: "success", title: "Demo Database Reset", message: data.message });
  }

  if (loading) return <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Aggregation Engine & System Settings</h1>
        <p className="text-sm text-gray-600">
          Configure dynamic batch thresholds, clustering radius, pickup time slots, and demo state.
        </p>
      </div>

      <form onSubmit={saveSettings} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="set-min-dev" className="block text-sm font-semibold text-gray-800 mb-1">
              Min Devices Per Batch
            </label>
            <input
              id="set-min-dev"
              type="number"
              min={1}
              max={100}
              value={rules.minDevicesPerBatch}
              onChange={(e) => setRules((p) => ({ ...p, minDevicesPerBatch: Number(e.target.value) }))}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="set-max-dev" className="block text-sm font-semibold text-gray-800 mb-1">
              Max Devices Per Batch
            </label>
            <input
              id="set-max-dev"
              type="number"
              min={1}
              max={200}
              value={rules.maxDevicesPerBatch}
              onChange={(e) => setRules((p) => ({ ...p, maxDevicesPerBatch: Number(e.target.value) }))}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="set-min-val" className="block text-sm font-semibold text-gray-800 mb-1">
              Minimum Estimated Inventory Value (₹)
            </label>
            <input
              id="set-min-val"
              type="number"
              min={0}
              value={rules.minEstimatedValue}
              onChange={(e) => setRules((p) => ({ ...p, minEstimatedValue: Number(e.target.value) }))}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="set-radius" className="block text-sm font-semibold text-gray-800 mb-1">
              Max Market Clustering Radius (km)
            </label>
            <input
              id="set-radius"
              type="number"
              min={1}
              max={50}
              value={rules.maxCollectionRadiusKm}
              onChange={(e) => setRules((p) => ({ ...p, maxCollectionRadiusKm: Number(e.target.value) }))}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm font-medium text-gray-800 pt-1">
          <input
            type="checkbox"
            checked={rules.autoBatchEnabled}
            onChange={(e) => setRules((p) => ({ ...p, autoBatchEnabled: e.target.checked }))}
            className="h-5 w-5 accent-[#0f766e]"
          />
          Enable Automatic Batch Generation when vendor eligible supply hits threshold
        </label>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115e59]"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? "Saving..." : "Save Configuration"}
          </button>
        </div>
      </form>

      {/* Admin-Only Reset Demo Data */}
      <div className="rounded-2xl border border-red-200 bg-white p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-red-800">Reset Demonstration Dataset</h2>
          <p className="text-xs text-gray-600 mt-0.5">
            Truncates all tables and reseeds the 20 vendors, 5 agents, 150 devices, 20 batches, and sample settlements. Accessible to Admin only.
          </p>
        </div>
        <button
          type="button"
          disabled={resetting}
          onClick={handleResetDemo}
          className="shrink-0 inline-flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {resetting ? "Resetting..." : "Reset Demo Data"}
        </button>
      </div>
    </div>
  );
}
