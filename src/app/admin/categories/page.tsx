"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/ToastProvider";

interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  base_price: number;
  logistics_type: string;
  is_active: boolean;
  device_count: number;
}

export default function AdminCategoriesPage() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [basePrice, setBasePrice] = useState(12000);
  const [logisticsType, setLogisticsType] = useState("standard_parcel");

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/v1/categories", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setCategories(json.categories || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleActive(c: CategoryRow) {
    const res = await fetch("/api/v1/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, isActive: !c.is_active }),
    });
    if (res.ok) {
      showToast({ type: "info", title: `${c.name} ${c.is_active ? "disabled" : "enabled"}` });
      load();
    }
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        description,
        basePrice: Number(basePrice),
        logisticsType,
        attributeSchema: [
          { key: "serial_number", label: "Serial Number", type: "text", required: true, options: [] },
          { key: "functional_status", label: "Functional Status", type: "select", required: true, options: ["Fully Working", "Minor Issue", "Not Working"] },
        ],
        verificationChecklist: ["Verify serial number", "Confirm functional condition"],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Failed to create category", message: data.error });
      return;
    }
    showToast({ type: "success", title: `Category ${name} added` });
    setCreateOpen(false);
    setName("");
    setSlug("");
    setDescription("");
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Category-Agnostic Product Management</h1>
          <p className="text-sm text-gray-600">
            Configure supported categories, base pricing rules, and specialized logistics tiers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-4 py-2.5 text-sm font-bold text-white"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add Product Category
        </button>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((c) => (
            <div key={c.id} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-gray-900">{c.name}</h2>
                  <p className="font-mono text-xs text-gray-400">{c.slug}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleActive(c)}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    c.is_active ? "bg-emerald-50 text-emerald-800" : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {c.is_active ? "Active" : "Inactive"}
                </button>
              </div>
              <p className="text-xs text-gray-600">{c.description}</p>
              <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs">
                <span>
                  Base: <strong>₹{Number(c.base_price).toLocaleString("en-IN")}</strong>
                </span>
                <span className="text-gray-500">{c.device_count} registered</span>
              </div>
              <p className="text-[11px] font-medium text-[#0f766e]">
                Logistics: {c.logistics_type.replace(/_/g, " ")}
              </p>
            </div>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Add Product Category">
        <form onSubmit={createCategory} className="space-y-4">
          <div>
            <label htmlFor="cat-name" className="block text-xs font-bold text-gray-700 mb-1">Category Name</label>
            <input
              id="cat-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Smartwatches"
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="cat-slug" className="block text-xs font-bold text-gray-700 mb-1">Slug</label>
            <input
              id="cat-slug"
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="smartwatches"
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="cat-desc" className="block text-xs font-bold text-gray-700 mb-1">Description</label>
            <input
              id="cat-desc"
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cat-price" className="block text-xs font-bold text-gray-700 mb-1">Base Price (₹)</label>
              <input
                id="cat-price"
                type="number"
                required
                value={basePrice}
                onChange={(e) => setBasePrice(Number(e.target.value))}
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cat-log" className="block text-xs font-bold text-gray-700 mb-1">Logistics Type</label>
              <select
                id="cat-log"
                value={logisticsType}
                onChange={(e) => setLogisticsType(e.target.value)}
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
              >
                <option value="standard_parcel">Standard Parcel</option>
                <option value="fragile_box">Fragile Box</option>
                <option value="heavy_appliance_van">Heavy Appliance Van</option>
                <option value="vehicle_flatbed">Vehicle Flatbed</option>
              </select>
            </div>
          </div>
          <button type="submit" className="w-full rounded-xl bg-[#0f766e] px-4 py-2.5 text-sm font-bold text-white">
            Create Category
          </button>
        </form>
      </Dialog>
    </div>
  );
}
