"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Navigation,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/ToastProvider";

interface BatchItemDetail {
  id: string;
  device_id: string;
  device_code: string;
  brand: string;
  model: string;
  condition: string;
  estimated_value: number;
  final_value: number | null;
  device_status: string;
  item_status: string;
  identifier_masked: string | null;
  identifier_for_verification?: string | null;
  ownership_declared: boolean;
  fraud_risk_level: string;
  fraud_notes: string | null;
  business_name: string;
  address: string;
  verification_code?: string | null;
}

interface BatchHeader {
  id: string;
  batch_code: string;
  status: string;
  assignment_status: string | null;
  category_name: string;
  verification_checklist: string[];
  total_devices: number;
  accepted_devices: number;
  rejected_devices: number;
  estimated_value: number;
  verified_value: number;
  collection_address: string;
}

export default function AgentVerifyPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [batches, setBatches] = useState<Array<{ batch_id: string; batch_code: string; status: string }>>([]);
  const [batchId, setBatchId] = useState("");
  const [batch, setBatch] = useState<BatchHeader | null>(null);
  const [items, setItems] = useState<BatchItemDetail[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeItem, setActiveItem] = useState<BatchItemDetail | null>(null);
  const [actualCondition, setActualCondition] = useState<"like_new" | "good" | "fair" | "poor">("good");
  const [screenOk, setScreenOk] = useState(true);
  const [batteryOk, setBatteryOk] = useState(true);
  const [functionalOk, setFunctionalOk] = useState(true);
  const [identifierVerified, setIdentifierVerified] = useState(true);
  const [ownershipVerified, setOwnershipVerified] = useState(true);
  const [riskStatus, setRiskStatus] = useState<"clear" | "flagged" | "manual_review_required">("clear");
  const [decision, setDecision] = useState<"accepted" | "rejected" | "manual_review">("accepted");
  const [finalVal, setFinalVal] = useState(0);
  const [discrepancyNotes, setDiscrepancyNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [photoFileName, setPhotoFileName] = useState("");
  const [savingVerify, setSavingVerify] = useState(false);

  const [closeOpen, setCloseOpen] = useState(false);
  const [closeOutcome, setCloseOutcome] = useState<"completed" | "partially_collected" | "failed" | "rescheduled">("completed");
  const [closeNotes, setCloseNotes] = useState("");
  const [rescheduleDate, setRescheduleDate] = useState("");

  const [verificationCode, setVerificationCode] = useState("");

  const loadBatchDetails = useCallback(async (targetId: string) => {
    if (!targetId) return;
    const res = await fetch(`/api/v1/batches/${targetId}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setBatch(json.batch);
      setItems(json.items || []);
    }
  }, []);

  useEffect(() => {
    const paramId = new URLSearchParams(window.location.search).get("batchId") || "";
    fetch("/api/v1/agents/me/assignments", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const list = d.assignments || [];
        setBatches(list);
        const initial =
          paramId ||
          list.find((a: { status: string }) => !["Completed", "Failed"].includes(a.status))?.batch_id ||
          list[0]?.batch_id ||
          "";
        setBatchId(initial);
        if (initial) return loadBatchDetails(initial);
      })
      .finally(() => setLoading(false));
  }, [loadBatchDetails]);

  function openDeviceInspector(it: BatchItemDetail) {
    setActiveItem(it);
    setActualCondition((it.condition as typeof actualCondition) || "good");
    setScreenOk(true);
    setBatteryOk(true);
    setFunctionalOk(true);
    setIdentifierVerified(true);
    setOwnershipVerified(it.ownership_declared);
    setRiskStatus(it.fraud_risk_level === "high" ? "flagged" : "clear");
    setDecision("accepted");
    setFinalVal(Number(it.final_value ?? it.estimated_value));
    setDiscrepancyNotes("");
    setRejectionReason("");
    setPhotoFileName("");
    setVerificationCode("");
  }

  async function submitDeviceVerification(e: React.FormEvent) {
    e.preventDefault();
    if (!activeItem || !batch) return;
    if (decision === "rejected" && !rejectionReason.trim()) {
      showToast({ type: "warning", title: "Rejection reason required" });
      return;
    }
    setSavingVerify(true);
    const res = await fetch(`/api/v1/collections/${batch.id}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: activeItem.device_id,
        actualCondition,
        screenOk,
        batteryOk,
        functionalOk,
        identifierVerified,
        ownershipVerified,
        riskStatus,
        decision,
        finalValuation: decision === "rejected" ? 0 : Number(finalVal),
        discrepancyNotes,
        rejectionReason,
        inspectionPhotos: photoFileName ? [`/demo-inspections/${encodeURIComponent(photoFileName)}`] : [],
        verificationCode: verificationCode || undefined,
      }),
    });
    const data = await res.json();
    setSavingVerify(false);
    if (!res.ok) {
      showToast({ type: "error", title: "Verification failed", message: data.error });
      return;
    }
    showToast({
      type: decision === "rejected" ? "warning" : "success",
      title: `${activeItem.device_code} marked ${decision.replace("_", " ")}`,
      message: "Batch progress recalculated.",
    });
    setActiveItem(null);
    loadBatchDetails(batch.id);
  }

  async function submitBatchClose(e: React.FormEvent) {
    e.preventDefault();
    if (!batch) return;
    const res = await fetch(`/api/v1/collections/${batch.id}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        outcome: closeOutcome,
        notes: closeNotes,
        rescheduleDate: rescheduleDate || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Unable to close batch", message: data.error });
      return;
    }
    showToast({
      type: "success",
      title: `Batch ${batch.batch_code} ${data.result?.status || "updated"}`,
      message:
        data.result?.settlementsCreated > 0
          ? "Settlement ledger record created for verified devices."
          : undefined,
    });
    setCloseOpen(false);
    loadBatchDetails(batch.id);
    router.refresh();
  }

  async function quickStatus(endpoint: "start" | "arrive") {
    if (!batch) return;
    const res = await fetch(`/api/v1/collections/${batch.id}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      showToast({ type: "success", title: endpoint === "start" ? "Marked En Route" : "Marked Arrived" });
      loadBatchDetails(batch.id);
    }
  }

  if (loading) return <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />;

  const acceptedCount = items.filter((i) => ["accepted", "collected"].includes(i.item_status)).length;
  const rejectedCount = items.filter((i) => i.item_status === "rejected").length;
  const pendingCount = items.length - acceptedCount - rejectedCount;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Device Verification & Batch Close</h1>
          <p className="text-sm text-gray-600">
            Verify each unit individually. Rejecting a single unit never cancels the rest of the batch.
          </p>
        </div>

        <select
          aria-label="Select assigned batch"
          value={batchId}
          onChange={(e) => {
            setBatchId(e.target.value);
            loadBatchDetails(e.target.value);
          }}
          className="rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm font-semibold"
        >
          {batches.map((b) => (
            <option key={b.batch_id} value={b.batch_id}>
              {b.batch_code} ({b.status})
            </option>
          ))}
        </select>
      </div>

      {!batch ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          Select an assigned batch to begin physical verification.
        </div>
      ) : (
        <>
          {/* Batch Summary & Quick Actions */}
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-lg font-bold text-gray-900">{batch.batch_code}</span>
                  <StatusBadge status={batch.assignment_status || batch.status} />
                </div>
                <p className="text-xs text-gray-600 mt-1">{batch.collection_address}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {["pending", "assigned", "accepted"].includes(batch.status) && (
                  <button
                    type="button"
                    onClick={() => quickStatus("start")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white"
                  >
                    <Navigation className="h-4 w-4" aria-hidden="true" /> En Route
                  </button>
                )}
                {["assigned", "accepted", "en_route"].includes(batch.status) && (
                  <button
                    type="button"
                    onClick={() => quickStatus("arrive")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white"
                  >
                    Mark Arrived
                  </button>
                )}
                {!["completed", "partially_collected", "failed"].includes(batch.status) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCloseOutcome(rejectedCount > 0 && acceptedCount > 0 ? "partially_collected" : "completed");
                      setCloseOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f766e] px-4 py-2.5 text-xs font-bold text-white"
                  >
                    <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Complete / Close Batch
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-[11px] font-semibold text-gray-500">Total Units</p>
                <p className="text-xl font-bold text-gray-900">{items.length}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="text-[11px] font-semibold text-emerald-700">Accepted</p>
                <p className="text-xl font-bold text-emerald-800">{acceptedCount}</p>
              </div>
              <div className="rounded-xl bg-red-50 p-3">
                <p className="text-[11px] font-semibold text-red-700">Rejected</p>
                <p className="text-xl font-bold text-red-800">{rejectedCount}</p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3">
                <p className="text-[11px] font-semibold text-amber-700">Pending Review</p>
                <p className="text-xl font-bold text-amber-800">{pendingCount}</p>
              </div>
            </div>

            {Array.isArray(batch.verification_checklist) && batch.verification_checklist.length > 0 && (
              <div className="rounded-xl border border-teal-100 bg-[#ecfdf9]/70 p-3 text-xs text-gray-700">
                <p className="font-bold text-[#0f766e] mb-1">
                  {batch.category_name} Inspection Checklist:
                </p>
                <ul className="grid sm:grid-cols-2 gap-1 list-disc pl-4">
                  {batch.verification_checklist.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Device Cards (Mobile-First Touch Targets) */}
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((it) => (
              <div
                key={it.id}
                className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-gray-900">{it.device_code}</span>
                      <StatusBadge status={it.item_status} />
                    </div>
                    <h2 className="mt-1 text-base font-bold text-gray-900">
                      {it.brand} {it.model}
                    </h2>
                    <p className="text-xs text-gray-500">
                      Declared: <strong>{it.condition.replace("_", " ")}</strong> · Est. ₹
                      {Number(it.estimated_value).toLocaleString("en-IN")}
                    </p>
                    <p className="mt-1 text-xs font-mono text-gray-700">
                      Verification ID: {it.identifier_for_verification || it.identifier_masked || "N/A"}
                    </p>
                    {it.fraud_risk_level !== "low" && (
                      <p className="mt-1 inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        Risk: {it.fraud_risk_level.toUpperCase()}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openDeviceInspector(it)}
                  className="w-full rounded-xl border border-[#0f766e] bg-[#ecfdf9] px-4 py-3 text-sm font-bold text-[#0f766e] hover:bg-teal-100"
                >
                  {it.item_status === "locked" ? "Inspect & Verify Device" : "Update Verification"}
                </button>

                <p className="mt-1 font-mono text-sm font-black tracking-[0.25em] text-[#0f766e]">
                  6-Digit Code: {it.verification_code || "------"}
                </p>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Device Verification Dialog */}
      <Dialog
        open={Boolean(activeItem)}
        onClose={() => setActiveItem(null)}
        title={activeItem ? `Verify ${activeItem.device_code}` : "Verify Device"}
        subtitle={activeItem ? `${activeItem.brand} ${activeItem.model} · ID: ${activeItem.identifier_for_verification || activeItem.identifier_masked}` : undefined}
      >
        {activeItem && (
          <form onSubmit={submitDeviceVerification} className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                IMEI / identifier verification is an illustrative risk-review workflow and does not constitute conclusive stolen-device registry proof.
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ver-cond" className="block text-xs font-bold text-gray-700 mb-1">
                  Actual Physical Condition
                </label>
                <select
                  id="ver-cond"
                  value={actualCondition}
                  onChange={(e) => setActualCondition(e.target.value as typeof actualCondition)}
                  className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="like_new">Like New</option>
                  <option value="good">Good</option>
                  <option value="fair">Fair</option>
                  <option value="poor">Poor</option>
                </select>
              </div>
              <div>
                <label htmlFor="ver-val" className="block text-xs font-bold text-gray-700 mb-1">
                  Final Valuation (₹)
                </label>
                <input
                  id="ver-val"
                  type="number"
                  min={0}
                  value={decision === "rejected" ? 0 : finalVal}
                  onChange={(e) => setFinalVal(Number(e.target.value))}
                  disabled={decision === "rejected"}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-gray-200 p-3 text-xs font-medium">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={screenOk} onChange={(e) => setScreenOk(e.target.checked)} className="h-4 w-4 accent-[#0f766e]" />
                Screen / Display OK
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={batteryOk} onChange={(e) => setBatteryOk(e.target.checked)} className="h-4 w-4 accent-[#0f766e]" />
                Battery Health OK
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={functionalOk} onChange={(e) => setFunctionalOk(e.target.checked)} className="h-4 w-4 accent-[#0f766e]" />
                Functional Checks OK
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={identifierVerified} onChange={(e) => setIdentifierVerified(e.target.checked)} className="h-4 w-4 accent-[#0f766e]" />
                Identifier Matches
              </label>
              <label className="flex items-center gap-2 col-span-2">
                <input type="checkbox" checked={ownershipVerified} onChange={(e) => setOwnershipVerified(e.target.checked)} className="h-4 w-4 accent-[#0f766e]" />
                Vendor Ownership Declaration Verified
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ver-risk" className="block text-xs font-bold text-gray-700 mb-1">
                  Fraud-Risk Review Status
                </label>
                <select
                  id="ver-risk"
                  value={riskStatus}
                  onChange={(e) => setRiskStatus(e.target.value as typeof riskStatus)}
                  className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="clear">Clear</option>
                  <option value="flagged">Flagged (Discrepancy)</option>
                  <option value="manual_review_required">Requires Admin Review</option>
                </select>
              </div>
              <div>
                <label htmlFor="ver-photo" className="block text-xs font-bold text-gray-700 mb-1">
                  Inspection Photo
                </label>
                <input
                  id="ver-photo"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPhotoFileName(e.target.files?.[0]?.name || "")}
                  className="block w-full text-xs text-gray-600"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-gray-700 mb-1.5">Verification Decision</span>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { val: "accepted", label: "Accept", icon: CheckCircle2 },
                  { val: "rejected", label: "Reject", icon: XCircle },
                  { val: "manual_review", label: "Manual Review", icon: AlertTriangle },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setDecision(opt.val as typeof decision)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold ${
                      decision === opt.val
                        ? opt.val === "accepted"
                          ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                          : opt.val === "rejected"
                            ? "border-red-600 bg-red-50 text-red-800"
                            : "border-amber-600 bg-amber-50 text-amber-800"
                        : "border-gray-200 bg-white text-gray-700"
                    }`}
                  >
                    <opt.icon className="h-4 w-4" aria-hidden="true" />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {decision === "rejected" && (
              <div>
                <label htmlFor="ver-rej" className="block text-xs font-bold text-red-700 mb-1">
                  Rejection Reason <span className="text-red-600">*</span>
                </label>
                <input
                  id="ver-rej"
                  type="text"
                  required
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Cracked OLED panel / IMEI mismatch"
                  className="w-full rounded-xl border border-red-300 px-3 py-2.5 text-sm"
                />
              </div>
            )}

            <div>
              <label htmlFor="ver-notes" className="block text-xs font-bold text-gray-700 mb-1">
                Discrepancy / Inspection Remarks
              </label>
              <input
                id="ver-notes"
                type="text"
                value={discrepancyNotes}
                onChange={(e) => setDiscrepancyNotes(e.target.value)}
                placeholder="Optional field notes"
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={savingVerify}
                className="w-full sm:w-auto rounded-xl bg-[#0f766e] px-5 py-3 text-sm font-bold text-white hover:bg-[#115e59]"
              >
                {savingVerify ? "Saving..." : "Confirm Verification"}
              </button>
            </div>

            {/* Verification Code Section */}
            <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50 to-white p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0f766e]">Transparent 6-Digit IMEI Verification</p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-gray-600">Vendor/agent verification code</p>
                  <p className="mt-1 font-mono text-3xl font-black tracking-[0.35em] text-gray-950">
                    {activeItem.verification_code || "------"}
                  </p>
                </div>
              </div>
              <label htmlFor="verification-code" className="mt-3 block text-xs font-bold text-gray-700">
                Enter/scan the 6-digit code
              </label>
              <input
                id="verification-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="mt-1 w-full rounded-xl border border-teal-300 px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.35em] text-gray-900"
              />
            </div>
          </form>
        )}
      </Dialog>

      {/* Complete / Partial Close Dialog */}
      <Dialog
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        title={`Close Batch ${batch?.batch_code || ""}`}
        subtitle={`Accepted: ${acceptedCount} · Rejected: ${rejectedCount} · Uninspected: ${pendingCount}`}
      >
        <form onSubmit={submitBatchClose} className="space-y-4">
          <div>
            <label htmlFor="close-outcome" className="block text-xs font-bold text-gray-700 mb-1">
              Collection Outcome
            </label>
            <select
              id="close-outcome"
              value={closeOutcome}
              onChange={(e) => setCloseOutcome(e.target.value as typeof closeOutcome)}
              className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="completed">Completed (Full Collection)</option>
              <option value="partially_collected">Partially Collected (With Rejected / Skipped Units)</option>
              <option value="rescheduled">Rescheduled</option>
              <option value="failed">Failed Collection</option>
            </select>
          </div>

          {closeOutcome === "rescheduled" && (
            <div>
              <label htmlFor="close-resched" className="block text-xs font-bold text-gray-700 mb-1">
                New Scheduled Date
              </label>
              <input
                id="close-resched"
                type="date"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="close-notes" className="block text-xs font-bold text-gray-700 mb-1">
              Collection Confirmation / Operational Notes
            </label>
            <textarea
              id="close-notes"
              rows={3}
              value={closeNotes}
              onChange={(e) => setCloseNotes(e.target.value)}
              placeholder="Handover confirmation, vendor remarks, or partial rejection summary"
              className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-[#0f766e] px-5 py-3 text-sm font-bold text-white hover:bg-[#115e59]"
          >
            Confirm & Generate Settlement
          </button>
        </form>
      </Dialog>
    </div>
  );
}
