"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, FileText, MapPin } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

const CITY_PRESETS: Record<string, { lat: string; lng: string; state: string }> = {
  Gurugram: { lat: "28.4795", lng: "77.0802", state: "Haryana" },
  "New Delhi": { lat: "28.5494", lng: "77.2519", state: "Delhi" },
  Noida: { lat: "28.5708", lng: "77.3261", state: "Uttar Pradesh" },
  Bengaluru: { lat: "12.9352", lng: "77.6245", state: "Karnataka" },
};

export default function RegisterPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    password: "",
    businessName: "",
    businessType: "Mobile Retailer",
    gstNumber: "",
    address: "",
    city: "Gurugram",
    state: "Haryana",
    pincode: "122002",
    latitude: "28.4810",
    longitude: "77.0825",
    documentName: "shop-gst-registration.pdf",
    preferredSlot: "10:00 AM - 01:00 PM",
    securityDeposit: "5000",
  });

  function updateField(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          role: "vendor",
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Onboarding submission failed.");
        setSubmitting(false);
        return;
      }
      showToast({
        type: "success",
        title: "Onboarding Submitted",
        message: "Account created with Pending Admin Approval status.",
      });
      router.push("/vendor");
    } catch {
      setErrorMsg("Network error submitting onboarding.");
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#f5f7f8] py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="inline-flex items-center gap-2 mb-5 text-sm font-semibold text-gray-600 hover:text-gray-900">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Cashify VendorHub
        </Link>

        <div className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-gray-900">Vendor Partner Onboarding</h1>
          <p className="mt-1 text-sm text-gray-600">
            Complete the 4-step registration. Cashify Admin reviews KYC before activating bulk pickup eligibility.
          </p>

          {/* Stepper */}
          <nav aria-label="Onboarding progress" className="mt-6">
            <ol className="grid grid-cols-4 gap-2 text-xs">
              {[
                { num: 1, label: "Personal" },
                { num: 2, label: "Business" },
                { num: 3, label: "Location" },
                { num: 4, label: "Verification" },
              ].map((s) => (
                <li
                  key={s.num}
                  aria-current={step === s.num ? "step" : undefined}
                  className={`rounded-xl border px-2.5 py-2 text-center font-semibold ${
                    step === s.num
                      ? "border-[#0f766e] bg-[#ecfdf9] text-[#0f766e]"
                      : step > s.num
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-gray-200 bg-gray-50 text-gray-500"
                  }`}
                >
                  {s.num}. {s.label}
                </li>
              ))}
            </ol>
          </nav>

          {errorMsg && (
            <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {step === 1 && (
              <div className="space-y-4">
                <h2 className="text-base font-bold text-gray-900">Step 1: Personal Information</h2>
                <div>
                  <label htmlFor="reg-fullname" className="block text-sm font-semibold text-gray-800 mb-1">
                    Full Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    autoComplete="name"
                    value={form.fullName}
                    onChange={(e) => updateField("fullName", e.target.value)}
                    placeholder="e.g. Rajesh Verma"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                  />
                </div>
                <div>
                  <label htmlFor="reg-phone" className="block text-sm font-semibold text-gray-800 mb-1">
                    Mobile Number <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    inputMode="tel"
                    value={form.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    placeholder="+91 98111 22334"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-sm font-semibold text-gray-800 mb-1">
                    Business Email <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => updateField("email", e.target.value)}
                    placeholder="owner@shopname.in"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                  />
                </div>
                <div>
                  <label htmlFor="reg-password" className="block text-sm font-semibold text-gray-800 mb-1">
                    Password (min 6 chars) <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => updateField("password", e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                  />
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    disabled={!form.fullName || !form.phone || !form.email || form.password.length < 6}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f766e] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115e59] disabled:opacity-50"
                  >
                    Next: Business Info <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <h2 className="text-base font-bold text-gray-900">Step 2: Business Information</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-bname" className="block text-sm font-semibold text-gray-800 mb-1">
                      Shop / Business Name <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="reg-bname"
                      type="text"
                      required
                      value={form.businessName}
                      onChange={(e) => updateField("businessName", e.target.value)}
                      placeholder="e.g. Metro Mobile Junction"
                      className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-btype" className="block text-sm font-semibold text-gray-800 mb-1">
                      Business Type
                    </label>
                    <select
                      id="reg-btype"
                      value={form.businessType}
                      onChange={(e) => updateField("businessType", e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base bg-white"
                    >
                      <option>Mobile Retailer</option>
                      <option>Used-Device Dealer</option>
                      <option>Multi-Brand Store</option>
                      <option>Collection Partner</option>
                      <option>Electronics Dealer</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-gst" className="block text-sm font-semibold text-gray-800 mb-1">
                    GST Number (optional for demo)
                  </label>
                  <input
                    id="reg-gst"
                    type="text"
                    value={form.gstNumber}
                    onChange={(e) => updateField("gstNumber", e.target.value)}
                    placeholder="07AABCU1234R1Z5"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                  />
                </div>

                <div>
                  <label htmlFor="reg-addr" className="block text-sm font-semibold text-gray-800 mb-1">
                    Business Address <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="reg-addr"
                    required
                    rows={2}
                    autoComplete="street-address"
                    value={form.address}
                    onChange={(e) => updateField("address", e.target.value)}
                    placeholder="Shop 24, Ground Floor, Main Market"
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-city" className="block text-sm font-semibold text-gray-800 mb-1">
                      City <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="reg-city"
                      value={form.city}
                      onChange={(e) => {
                        const c = e.target.value;
                        const preset = CITY_PRESETS[c];
                        setForm((p) => ({
                          ...p,
                          city: c,
                          state: preset?.state || p.state,
                          latitude: preset?.lat || p.latitude,
                          longitude: preset?.lng || p.longitude,
                        }));
                      }}
                      className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base bg-white"
                    >
                      <option value="Gurugram">Gurugram</option>
                      <option value="New Delhi">New Delhi</option>
                      <option value="Noida">Noida</option>
                      <option value="Bengaluru">Bengaluru</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="reg-pin" className="block text-sm font-semibold text-gray-800 mb-1">
                      PIN Code <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="reg-pin"
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      required
                      value={form.pincode}
                      onChange={(e) => updateField("pincode", e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                    />
                  </div>
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    disabled={!form.businessName || !form.address}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f766e] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115e59] disabled:opacity-50"
                  >
                    Next: Location <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <h2 className="text-base font-bold text-gray-900">Step 3: Location Coordinates & Pickup Slot</h2>
                <p className="text-xs text-gray-600">
                  Coordinates automatically assign your shop to the closest Smart Market Cluster for consolidated pickups.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-lat" className="block text-sm font-semibold text-gray-800 mb-1">
                      Latitude
                    </label>
                    <input
                      id="reg-lat"
                      type="text"
                      required
                      value={form.latitude}
                      onChange={(e) => updateField("latitude", e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-lng" className="block text-sm font-semibold text-gray-800 mb-1">
                      Longitude
                    </label>
                    <input
                      id="reg-lng"
                      type="text"
                      required
                      value={form.longitude}
                      onChange={(e) => updateField("longitude", e.target.value)}
                      className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-teal-200 bg-[#ecfdf9] p-4 space-y-3">
                  <div>
                    <p className="text-sm font-bold text-[#0f766e]">Vendor Security Deposit</p>
                    <p className="mt-1 text-xs text-gray-600">Deposit funds for a lower-friction selling process. This demo calculates illustrative interest, while no real money moves.</p>
                  </div>
                  <label htmlFor="reg-deposit" className="block text-xs font-bold text-gray-700">Deposit Amount (₹)</label>
                  <input
                    id="reg-deposit"
                    type="number"
                    min="0"
                    max="1000000"
                    value={form.securityDeposit}
                    onChange={(e) => updateField("securityDeposit", e.target.value)}
                    className="w-full rounded-xl border border-teal-300 bg-white px-3.5 py-2.5 text-base"
                  />
                  <p className="text-[11px] text-gray-600">Illustrative interest: 6.5% per annum on the security deposit. Final commercial terms require Admin approval.</p>
                </div>

                <div>
                  <label htmlFor="reg-slot" className="block text-sm font-semibold text-gray-800 mb-1">
                    Preferred Pickup Time Slot
                  </label>
                  <select
                    id="reg-slot"
                    value={form.preferredSlot}
                    onChange={(e) => updateField("preferredSlot", e.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-base bg-white"
                  >
                    <option>10:00 AM - 01:00 PM</option>
                    <option>01:00 PM - 04:00 PM</option>
                    <option>04:00 PM - 07:00 PM</option>
                  </select>
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(4)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f766e] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115e59]"
                  >
                    Next: Verification <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <h2 className="text-base font-bold text-gray-900">Step 4: Business Verification & Activation</h2>
                <div>
                  <label htmlFor="reg-doc" className="block text-sm font-semibold text-gray-800 mb-1">
                    Upload Shop / Trade License Document (Demo File Picker)
                  </label>
                  <input
                    id="reg-doc"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) updateField("documentName", f.name);
                    }}
                    className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#ecfdf9] file:px-4 file:py-2 file:text-xs file:font-bold file:text-[#0f766e]"
                  />
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-gray-600">
                    <FileText className="h-3.5 w-3.5 text-[#0f766e]" aria-hidden="true" />
                    Selected document: <strong>{form.documentName}</strong>
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
                  <p className="font-bold">Admin Review & Account Activation Policy</p>
                  <p>
                    For this demonstration, KYC is controlled by Cashify Admin instead of external government APIs.
                    Once submitted, your account enters <strong>Pending Approval</strong> until approved in Admin → Vendor Management.
                  </p>
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700"
                  >
                    Previous
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115e59] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {submitting ? "Submitting..." : "Submit Onboarding Application"}
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
