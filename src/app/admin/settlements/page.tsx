"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Pause, RefreshCw, ShieldCheck } from "lucide-react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";

interface AdminSettlementRow {
  id: string;
  settlement_code: string;
  business_name: string;
  vendor_code: string;
  batch_code: string;
  estimated_value: number;
  settlement_amount: number;
  accepted_count: number;
  rejected_count: number;
  status: string;
  transaction_ref: string;
  gateway_mode: string;
}

export default function AdminSettlementsPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<AdminSettlementRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const qs = statusFilter !== "all" ? `?status=${statusFilter}` : "";
    const res = await fetch(`/api/v1/settlements${qs}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setRows(json.settlements || []);
    }
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function processAction(id: string, action: "approve" | "hold" | "dispute" | "retry") {
    const res = await fetch(`/api/v1/settlements/${id}/approve`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Action failed", message: data.error });
      return;
    }
    showToast({
      type: action === "approve" || action === "retry" ? "success" : "warning",
      title: `Settlement ${data.result?.status || "updated"}`,
      message: data.result?.transactionRef
        ? `Simulated Ref: ${data.result.transactionRef}`
        : undefined,
    });
    load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Payments & Settlements Ledger</h1>
          <p className="text-sm text-gray-600">
            Idempotent settlement approval queue. All payouts run against a clearly labelled simulated payment gateway.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter settlement status"
          className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="completed">Completed</option>
          <option value="on_hold">On Hold</option>
          <option value="disputed">Disputed</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      <div className="rounded-xl border border-teal-200 bg-[#ecfdf9] px-4 py-3 text-xs text-[#0f766e] flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          <strong>SIMULATED_GATEWAY:</strong> Approving a settlement executes a simulated payout ledger entry with unique idempotency keys (no real money transferred).
        </span>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <ResponsiveTable
          caption="Settlement ledger"
          rows={rows}
          rowKey={(r) => r.id}
          columns={[
            {
              key: "code",
              label: "Settlement",
              isRowHeader: true,
              render: (r) => (
                <div>
                  <p className="font-mono text-xs font-bold">{r.settlement_code}</p>
                  <p className="font-mono text-[11px] text-gray-500">{r.batch_code}</p>
                </div>
              ),
            },
            {
              key: "vendor",
              label: "Vendor",
              render: (r) => (
                <div className="text-xs">
                  <p className="font-semibold text-gray-900">{r.business_name}</p>
                  <p className="text-gray-500">{r.vendor_code}</p>
                </div>
              ),
            },
            {
              key: "amt",
              label: "Settlement Amount",
              render: (r) => (
                <div>
                  <p className="font-bold text-gray-900">
                    ₹{Number(r.settlement_amount).toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {r.accepted_count} acc / {r.rejected_count} rej
                  </p>
                </div>
              ),
            },
            {
              key: "tx",
              label: "Simulated Tx Ref",
              render: (r) => <span className="font-mono text-[11px] text-gray-700">{r.transaction_ref}</span>,
            },
            {
              key: "status",
              label: "Status",
              render: (r) => <StatusBadge status={r.status} />,
            },
            {
              key: "actions",
              label: "Approval Workflow",
              render: (r) => (
                <div className="flex flex-wrap gap-1.5">
                  {["pending", "processing", "on_hold", "disputed"].includes(r.status) && (
                    <button
                      type="button"
                      onClick={() => processAction(r.id, "approve")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0f766e] px-2.5 py-1 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Approve & Pay
                    </button>
                  )}
                  {r.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => processAction(r.id, "hold")}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800"
                    >
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Hold
                    </button>
                  )}
                  {r.status === "failed" && (
                    <button
                      type="button"
                      onClick={() => processAction(r.id, "retry")}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-bold text-white"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
                    </button>
                  )}
                  {r.status === "completed" && (
                    <span className="text-xs font-semibold text-emerald-700">Paid (Simulated)</span>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
