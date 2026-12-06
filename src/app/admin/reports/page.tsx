"use client";

import React from "react";
import { Download, FileSpreadsheet } from "lucide-react";

const EXPORT_ITEMS = [
  { entity: "vendors", title: "Vendors Directory CSV", desc: "All onboarded vendors, cluster zones, approval & KYC statuses." },
  { entity: "devices", title: "Registered Devices CSV", desc: "Complete item ledger with masked identifiers, valuations & statuses." },
  { entity: "batches", title: "Collection Batches CSV", desc: "Auto, manual & clustered batches with acceptance and verified values." },
  { entity: "collections", title: "Agent Collections CSV", desc: "Field dispatch metrics, route distances, durations & cost estimates." },
  { entity: "settlements", title: "Settlements Ledger CSV", desc: "Simulated payout records, transaction references & statuses." },
];

export default function AdminReportsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Analytics & CSV Data Exports</h1>
        <p className="text-sm text-gray-600">
          Export formula-sanitized operational datasets directly from PostgreSQL for external BI analysis.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {EXPORT_ITEMS.map((item) => (
          <div key={item.entity} className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4">
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ecfdf9] text-[#0f766e]">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-3 text-base font-bold text-gray-900">{item.title}</h2>
              <p className="mt-1 text-xs text-gray-600">{item.desc}</p>
            </div>
            <a
              href={`/api/v1/exports/${item.entity}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#115e59]"
            >
              <Download className="h-4 w-4" aria-hidden="true" /> Download {item.entity}.csv
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
