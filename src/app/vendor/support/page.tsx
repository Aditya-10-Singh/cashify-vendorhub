"use client";

import React, { useState } from "react";
import { HelpCircle, Send } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";

export default function VendorSupportPage() {
  const { showToast } = useToast();
  const [topic, setTopic] = useState("Pickup Schedule / Agent Delay");
  const [batchCode, setBatchCode] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    showToast({
      type: "success",
      title: "Support Ticket Logged",
      message: "Cashify Partner Operations will respond within 2 business hours.",
    });
    setMessage("");
    setBatchCode("");
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Partner Support & SLA Guide</h1>
        <p className="text-sm text-gray-600">
          Raise pickup escalations, dispute verification deductions, or review Cashify aggregation rules.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[#0f766e]" aria-hidden="true" />
            Why are devices locked after batching?
          </h2>
          <p className="mt-1.5 text-xs text-gray-600">
            Once devices reach the batch threshold and enter <strong>Batch Locked</strong>, pricing and specs are frozen
            for agent verification. Contact an Admin to unlock an item if a correction is needed.
          </p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[#0f766e]" aria-hidden="true" />
            Partial Batch Rejection Policy
          </h2>
          <p className="mt-1.5 text-xs text-gray-600">
            If an agent rejects one unit on-site due to display or IMEI mismatch, only that unit is excluded. All other
            verified units proceed cleanly to settlement.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-gray-900">Raise Partner Ticket</h2>
        {submitted && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
            Ticket recorded for Partner Operations review.
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sup-topic" className="block text-sm font-semibold text-gray-800 mb-1">Topic</label>
            <select
              id="sup-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option>Pickup Schedule / Agent Delay</option>
              <option>Settlement / Payout Query</option>
              <option>Device Unlock Request</option>
              <option>Verification Dispute</option>
            </select>
          </div>
          <div>
            <label htmlFor="sup-batch" className="block text-sm font-semibold text-gray-800 mb-1">
              Batch or Device Code (optional)
            </label>
            <input
              id="sup-batch"
              type="text"
              value={batchCode}
              onChange={(e) => setBatchCode(e.target.value)}
              placeholder="e.g. BCH-2026-111"
              className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label htmlFor="sup-msg" className="block text-sm font-semibold text-gray-800 mb-1">Details</label>
          <textarea
            id="sup-msg"
            required
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe your request..."
            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115e59]"
        >
          <Send className="h-4 w-4" aria-hidden="true" /> Submit Support Request
        </button>
      </form>
    </div>
  );
}
