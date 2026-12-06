"use client";

import React, { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";

export default function VendorProfilePage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [vendorId, setVendorId] = useState("");
  const [approvalStatus, setApprovalStatus] = useState("");
  const [clusterZone, setClusterZone] = useState("");
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    businessName: "",
    businessType: "",
    gstNumber: "",
    address: "",
    city: "",
    pincode: "",
    preferredSlot: "10:00 AM - 01:00 PM",
  });

  useEffect(() => {
    fetch("/api/v1/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.vendorProfile) {
          setVendorId(d.vendorProfile.id);
          setApprovalStatus(d.vendorProfile.approval_status);
          setClusterZone(d.vendorProfile.cluster_zone);
          setForm({
            fullName: d.user?.full_name || "",
            phone: d.user?.phone || "",
            businessName: d.vendorProfile.business_name || "",
            businessType: d.vendorProfile.business_type || "",
            gstNumber: d.vendorProfile.gst_number || "",
            address: d.vendorProfile.address || "",
            city: d.vendorProfile.city || "",
            pincode: d.vendorProfile.pincode || "",
            preferredSlot: d.vendorProfile.preferred_slot || "10:00 AM - 01:00 PM",
          });
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch(`/api/v1/vendors/${vendorId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setSaving(false);
    if (!res.ok) {
      showToast({ type: "error", title: "Failed to save profile" });
      return;
    }
    showToast({ type: "success", title: "Business profile updated" });
  }

  if (loading) return <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />;

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Vendor Profile & Business Details</h1>
          <p className="text-sm text-gray-600">Assigned Cluster: {clusterZone}</p>
        </div>
        <StatusBadge status={approvalStatus} />
      </div>

      <form onSubmit={handleSave} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prof-name" className="block text-sm font-semibold text-gray-800 mb-1">Owner Name</label>
            <input
              id="prof-name"
              type="text"
              value={form.fullName}
              onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-sm font-semibold text-gray-800 mb-1">Phone</label>
            <input
              id="prof-phone"
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="prof-bname" className="block text-sm font-semibold text-gray-800 mb-1">Business Name</label>
            <input
              id="prof-bname"
              type="text"
              value={form.businessName}
              onChange={(e) => setForm((p) => ({ ...p, businessName: e.target.value }))}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="prof-gst" className="block text-sm font-semibold text-gray-800 mb-1">GSTIN</label>
            <input
              id="prof-gst"
              type="text"
              value={form.gstNumber}
              onChange={(e) => setForm((p) => ({ ...p, gstNumber: e.target.value }))}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label htmlFor="prof-addr" className="block text-sm font-semibold text-gray-800 mb-1">Shop Address</label>
          <input
            id="prof-addr"
            type="text"
            value={form.address}
            onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="prof-city" className="block text-sm font-semibold text-gray-800 mb-1">City</label>
            <input
              id="prof-city"
              type="text"
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="prof-pin" className="block text-sm font-semibold text-gray-800 mb-1">PIN Code</label>
            <input
              id="prof-pin"
              type="text"
              value={form.pincode}
              onChange={(e) => setForm((p) => ({ ...p, pincode: e.target.value }))}
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="prof-slot" className="block text-sm font-semibold text-gray-800 mb-1">Preferred Slot</label>
            <select
              id="prof-slot"
              value={form.preferredSlot}
              onChange={(e) => setForm((p) => ({ ...p, preferredSlot: e.target.value }))}
              className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option>10:00 AM - 01:00 PM</option>
              <option>01:00 PM - 04:00 PM</option>
              <option>04:00 PM - 07:00 PM</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115e59]"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? "Saving..." : "Save Business Profile"}
          </button>
        </div>
      </form>
    </div>
  );
}
