"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Laptop,
  Package,
  Refrigerator,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  Tv,
  Bike,
} from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

interface CategoryAttr {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "boolean";
  required: boolean;
  options: string[];
}

interface CategoryItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  base_price: number;
  logistics_type: string;
  is_active: boolean;
  attribute_schema: CategoryAttr[];
}

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  smartphones: Smartphone,
  laptops: Laptop,
  tablets: Tablet,
  televisions: Tv,
  appliances: Refrigerator,
  "two-wheelers": Bike,
};

export default function AddDevicePage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedCat, setSelectedCat] = useState<CategoryItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [resultBanner, setResultBanner] = useState<{
    deviceCode: string;
    estimatedValue: number;
    status: string;
    autoBatchCode?: string | null;
    ineligibilityReasons: string[];
    verificationCode?: string;
  } | null>(null);

  const [brand, setBrand] = useState("Apple");
  const [model, setModel] = useState("");
  const [condition, setCondition] = useState<"like_new" | "good" | "fair" | "poor">("good");
  const [ownershipDeclared, setOwnershipDeclared] = useState(true);
  const [invoiceAvailable, setInvoiceAvailable] = useState(true);
  const [remarks, setRemarks] = useState("");
  const [attrs, setAttrs] = useState<Record<string, string>>({});
  const [photoNames, setPhotoNames] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/v1/categories")
      .then((r) => r.json())
      .then((d) => {
        const active = (d.categories || []).filter((c: CategoryItem) => c.is_active);
        setCategories(active);
      })
      .finally(() => setLoading(false));
  }, []);

  function selectCategory(cat: CategoryItem) {
    setSelectedCat(cat);
    setResultBanner(null);
    setErrorMsg("");
    const defaults: Record<string, string> = {};
    for (const a of cat.attribute_schema || []) {
      if (a.type === "select" && a.options?.length) {
        defaults[a.key] = a.options[0];
      } else if (a.key === "purchase_year") {
        defaults[a.key] = "2023";
      } else {
        defaults[a.key] = "";
      }
    }
    setAttrs(defaults);
    setBrand(
      cat.slug === "smartphones"
        ? "Apple"
        : cat.slug === "laptops"
          ? "Dell"
          : cat.slug === "tablets"
            ? "Apple"
            : "LG"
    );
  }

  async function submitDevice(saveAsDraft: boolean) {
    if (!selectedCat) return;
    setErrorMsg("");
    setSubmitting(true);
    try {
      const identifier =
        attrs.imei_1 || attrs.serial_number || attrs.registration_number || "";
      const res = await fetch("/api/v1/inventory/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId: selectedCat.id,
          brand,
          model,
          condition,
          ownershipDeclared,
          invoiceAvailable,
          identifier,
          attributes: attrs,
          remarks,
          photos: photoNames.map((n) => `/demo-uploads/${encodeURIComponent(n)}`),
          saveAsDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to register device.");
        setSubmitting(false);
        return;
      }

      const batchCode = data.autoBatch?.batchCode || null;
      setResultBanner({
        deviceCode: data.device.deviceCode,
        estimatedValue: data.device.estimatedValue,
        status: data.device.status,
        autoBatchCode: batchCode,
        ineligibilityReasons: data.device.ineligibilityReasons || [],
        verificationCode: data.device.verificationCode,
      });

      showToast({
        type: batchCode ? "success" : "info",
        title: batchCode
          ? `Auto-Batch ${batchCode} Created!`
          : `Device ${data.device.deviceCode} Saved`,
        message: batchCode
          ? "Eligible inventory threshold reached. Devices locked into a collection batch."
          : `Indicative valuation: ₹${Number(data.device.estimatedValue).toLocaleString("en-IN")}`,
      });
    } catch {
      setErrorMsg("Network error submitting device.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />;
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Add Inventory Device</h1>
        <p className="mt-1 text-sm text-gray-600">
          Category-agnostic registration: select a product category to load its specific attributes,
          pricing rules, and validation checks.
        </p>
      </div>

      {!selectedCat ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => {
            const Icon = ICONS[cat.slug] || Package;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => selectCategory(cat)}
                className="text-left rounded-2xl border border-gray-200 bg-white p-5 shadow-xs hover:border-[#0f766e] hover:shadow-md transition-all"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#ecfdf9] text-[#0f766e]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-700">
                    Base ₹{Number(cat.base_price).toLocaleString("en-IN")}
                  </span>
                </div>
                <h2 className="mt-4 text-base font-bold text-gray-900">{cat.name}</h2>
                <p className="mt-1 text-xs text-gray-600">{cat.description}</p>
                <p className="mt-3 text-[11px] font-semibold text-[#0f766e]">
                  Logistics: {cat.logistics_type.replace(/_/g, " ")} →
                </p>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0f766e]">
                {selectedCat.name} Registration
              </span>
              <h2 className="text-lg font-bold text-gray-900">Device Specifications & Ownership</h2>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCat(null)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Change Category
            </button>
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          {resultBanner && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                Registered {resultBanner.deviceCode} · Est. Valuation ₹
                {resultBanner.estimatedValue.toLocaleString("en-IN")} · Status:{" "}
                {resultBanner.status.replace(/_/g, " ").toUpperCase()}
              </div>
              {resultBanner.autoBatchCode && (
                <div className="flex items-center gap-2 rounded-lg bg-white border border-teal-200 px-3 py-2 text-xs font-semibold text-[#0f766e]">
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Smart Aggregation Engine created Bulk Batch {resultBanner.autoBatchCode}!
                </div>
              )}
              {resultBanner.ineligibilityReasons.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-red-700">
                  {resultBanner.ineligibilityReasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
              {resultBanner.verificationCode && (
                <div className="rounded-xl border border-teal-300 bg-white px-4 py-3 text-center">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0f766e]">Agent Collection Verification Code</p>
                  <p className="mt-1 font-mono text-3xl font-black tracking-[0.35em] text-gray-950">{resultBanner.verificationCode}</p>
                  <p className="mt-1 text-[11px] text-gray-500">Share this code only with the assigned Cashify agent during physical verification.</p>
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setResultBanner(null);
                    setModel("");
                    setAttrs((p) => ({ ...p, imei_1: "", imei_2: "" }));
                  }}
                  className="rounded-lg bg-[#0f766e] px-3 py-1.5 text-xs font-bold text-white"
                >
                  Add Another {selectedCat.name}
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/vendor/inventory")}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800"
                >
                  View My Inventory
                </button>
              </div>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitDevice(false);
            }}
            className="space-y-5"
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="dev-brand" className="block text-sm font-semibold text-gray-800 mb-1">
                  Brand <span className="text-red-600">*</span>
                </label>
                <input
                  id="dev-brand"
                  type="text"
                  required
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Apple, Samsung, Dell..."
                  className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-base"
                />
              </div>
              <div>
                <label htmlFor="dev-model" className="block text-sm font-semibold text-gray-800 mb-1">
                  Model <span className="text-red-600">*</span>
                </label>
                <input
                  id="dev-model"
                  type="text"
                  required
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. iPhone 14 Pro / XPS 13"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-base"
                />
              </div>
              <div>
                <label htmlFor="dev-condition" className="block text-sm font-semibold text-gray-800 mb-1">
                  Overall Condition <span className="text-red-600">*</span>
                </label>
                <select
                  id="dev-condition"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as typeof condition)}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-base bg-white"
                >
                  <option value="like_new">Like New</option>
                  <option value="good">Good</option>
                  <option value="fair">Fair</option>
                  <option value="poor">Poor</option>
                </select>
              </div>
            </div>

            {/* Category-Specific Dynamic Fields */}
            <div className="grid gap-4 sm:grid-cols-2">
              {(selectedCat.attribute_schema || []).map((field) => (
                <div key={field.key}>
                  <label htmlFor={`attr-${field.key}`} className="block text-sm font-semibold text-gray-800 mb-1">
                    {field.label} {field.required && <span className="text-red-600">*</span>}
                  </label>
                  {field.type === "select" ? (
                    <select
                      id={`attr-${field.key}`}
                      required={field.required}
                      value={attrs[field.key] || ""}
                      onChange={(e) => setAttrs((p) => ({ ...p, [field.key]: e.target.value }))}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-base bg-white"
                    >
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`attr-${field.key}`}
                      type={field.type === "number" ? "number" : "text"}
                      required={field.required}
                      value={attrs[field.key] || ""}
                      onChange={(e) => setAttrs((p) => ({ ...p, [field.key]: e.target.value }))}
                      placeholder={field.key.includes("imei") ? "15-digit IMEI (masked after save)" : ""}
                      className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-base"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <label className="flex items-center gap-2.5 text-sm font-medium text-gray-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ownershipDeclared}
                  onChange={(e) => setOwnershipDeclared(e.target.checked)}
                  className="h-5 w-5 accent-[#0f766e]"
                />
                Ownership & lawful acquisition declared
              </label>
              <label className="flex items-center gap-2.5 text-sm font-medium text-gray-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={invoiceAvailable}
                  onChange={(e) => setInvoiceAvailable(e.target.checked)}
                  className="h-5 w-5 accent-[#0f766e]"
                />
                Original purchase invoice available (+4% valuation)
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="dev-photos" className="block text-sm font-semibold text-gray-800 mb-1">
                  Device Photographs
                </label>
                <input
                  id="dev-photos"
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []).map((f) => f.name);
                    setPhotoNames(files);
                  }}
                  className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#ecfdf9] file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-[#0f766e]"
                />
                {photoNames.length > 0 && (
                  <p className="mt-1 text-xs text-gray-500">Attached: {photoNames.join(", ")}</p>
                )}
              </div>
              <div>
                <label htmlFor="dev-remarks" className="block text-sm font-semibold text-gray-800 mb-1">
                  Additional Remarks
                </label>
                <input
                  id="dev-remarks"
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Box, charger, or minor cosmetic notes"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-base"
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-gray-100">
              <button
                type="button"
                disabled={submitting || !model.trim()}
                onClick={() => submitDevice(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                Save as Draft
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115e59] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {submitting ? "Evaluating & Saving..." : "Register & Check Batch Eligibility"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
