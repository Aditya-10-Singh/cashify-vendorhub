"use client";

import React from "react";

const STATUS_STYLES: Record<string, string> = {
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  eligible: "bg-emerald-50 text-emerald-800 border-emerald-200",
  accepted: "bg-emerald-50 text-emerald-800 border-emerald-200",
  completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
  settled: "bg-teal-50 text-teal-800 border-teal-200",
  collected: "bg-teal-50 text-teal-800 border-teal-200",
  available: "bg-emerald-50 text-emerald-800 border-emerald-200",
  clear: "bg-emerald-50 text-emerald-800 border-emerald-200",
  low: "bg-emerald-50 text-emerald-800 border-emerald-200",

  pending: "bg-amber-50 text-amber-800 border-amber-200",
  pending_approval: "bg-amber-50 text-amber-800 border-amber-200",
  pending_validation: "bg-amber-50 text-amber-800 border-amber-200",
  processing: "bg-blue-50 text-blue-800 border-blue-200",
  on_hold: "bg-amber-50 text-amber-800 border-amber-200",
  rescheduled: "bg-amber-50 text-amber-800 border-amber-200",
  partially_collected: "bg-amber-50 text-amber-800 border-amber-200",
  medium: "bg-amber-50 text-amber-800 border-amber-200",
  manual_review: "bg-amber-50 text-amber-800 border-amber-200",

  batch_locked: "bg-indigo-50 text-indigo-800 border-indigo-200",
  assigned: "bg-sky-50 text-sky-800 border-sky-200",
  assigned_for_pickup: "bg-sky-50 text-sky-800 border-sky-200",
  en_route: "bg-cyan-50 text-cyan-800 border-cyan-200",
  on_route: "bg-cyan-50 text-cyan-800 border-cyan-200",
  arrived: "bg-teal-50 text-teal-800 border-teal-200",
  verification_in_progress: "bg-purple-50 text-purple-800 border-purple-200",
  under_inspection: "bg-purple-50 text-purple-800 border-purple-200",
  draft: "bg-gray-100 text-gray-700 border-gray-200",
  submitted: "bg-sky-50 text-sky-800 border-sky-200",

  rejected: "bg-red-50 text-red-800 border-red-200",
  ineligible: "bg-red-50 text-red-800 border-red-200",
  failed: "bg-red-50 text-red-800 border-red-200",
  suspended: "bg-red-50 text-red-800 border-red-200",
  disputed: "bg-rose-50 text-rose-800 border-rose-200",
  high: "bg-red-50 text-red-800 border-red-200",
  flagged: "bg-red-50 text-red-800 border-red-200",
};

export function StatusBadge({ status }: { status: string | null | undefined }) {
  const raw = (status || "unknown").toLowerCase().replace(/\s+/g, "_");
  const cls = STATUS_STYLES[raw] || "bg-gray-100 text-gray-700 border-gray-200";
  const label = (status || "Unknown").replace(/_/g, " ");

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize whitespace-nowrap ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
      {label}
    </span>
  );
}
