"use client";

import React, { useEffect, useState } from "react";
import { IndianRupee, ShieldCheck, Wallet } from "lucide-react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { KpiCard } from "@/components/ui/KpiCard";

interface SettlementRow {
  id: string;
  settlement_code: string;
  batch_code: string;
  estimated_value: number;
  final_verified_value: number;
  accepted_count: number;
  rejected_count: number;
  settlement_amount: number;
  status: string;
  transaction_ref: string;
  gateway_mode: string;
  settled_at: string | null;
  created_at: string;
}

export default function VendorPaymentsPage() {
  const [rows, setRows] = useState<SettlementRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/settlements", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setRows(d.settlements || []))
      .finally(() => setLoading(false));
  }, []);

  const totalPaid = rows
    .filter((r) => r.status === "completed")
    .reduce((s, r) => s + Number(r.settlement_amount), 0);
  const pendingAmt = rows
    .filter((r) => ["pending", "processing", "on_hold"].includes(r.status))
    .reduce((s, r) => s + Number(r.settlement_amount), 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Payments & Earnings</h1>
        <p className="text-sm text-gray-600">
          Auditable settlement ledger after accepted-device verification. All gateway transactions are clearly labelled as simulated for demo purposes.
        </p>
      </div>

      <div className="rounded-xl border border-teal-200 bg-[#ecfdf9] px-4 py-3 text-xs text-[#0f766e] flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          <strong>Commercial Demo Model:</strong> B2B Aggregation Supplier settlement via{" "}
          <code>SIMULATED_GATEWAY</code>. No real bank transfer occurs in demo mode.
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total Settled Earnings"
          value={`₹${totalPaid.toLocaleString("en-IN")}`}
          icon={IndianRupee}
          accent="emerald"
        />
        <KpiCard
          label="Pending / Processing"
          value={`₹${pendingAmt.toLocaleString("en-IN")}`}
          icon={Wallet}
          accent="amber"
        />
        <KpiCard
          label="Total Settlement Batches"
          value={rows.length}
          icon={ShieldCheck}
          accent="teal"
        />
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <ResponsiveTable
          caption="Vendor settlement history"
          rows={rows}
          rowKey={(r) => r.id}
          emptyTitle="No settlements generated yet"
          emptyDescription="Settlements are automatically created once an agent completes verification on your batch."
          columns={[
            {
              key: "code",
              label: "Settlement ID",
              isRowHeader: true,
              render: (r) => <span className="font-mono text-xs font-bold">{r.settlement_code}</span>,
            },
            {
              key: "batch",
              label: "Batch",
              render: (r) => <span className="font-mono text-xs">{r.batch_code}</span>,
            },
            {
              key: "counts",
              label: "Accepted / Rejected",
              render: (r) => (
                <span className="text-xs">
                  <strong className="text-emerald-700">{r.accepted_count}</strong> accepted ·{" "}
                  <strong className="text-red-700">{r.rejected_count}</strong> rejected
                </span>
              ),
            },
            {
              key: "values",
              label: "Est. → Final Settlement",
              render: (r) => (
                <div className="text-xs">
                  <span className="text-gray-500">₹{Number(r.estimated_value).toLocaleString("en-IN")} → </span>
                  <strong className="text-gray-900">₹{Number(r.settlement_amount).toLocaleString("en-IN")}</strong>
                </div>
              ),
            },
            {
              key: "tx",
              label: "Simulated Ref",
              render: (r) => (
                <div>
                  <p className="font-mono text-[11px] text-gray-700">{r.transaction_ref}</p>
                  <p className="text-[10px] text-gray-400">{r.gateway_mode}</p>
                </div>
              ),
            },
            {
              key: "status",
              label: "Payment Status",
              render: (r) => <StatusBadge status={r.status} />,
            },
            {
              key: "date",
              label: "Date",
              render: (r) => (
                <span className="text-xs text-gray-600">
                  {new Date(r.settled_at || r.created_at).toLocaleDateString("en-IN")}
                </span>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
