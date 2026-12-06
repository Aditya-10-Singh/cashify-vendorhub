"use client";

import React, { useEffect, useState } from "react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface HistoryRow {
  id: string;
  batch_code: string;
  category_name: string;
  cluster_zone: string;
  status: string;
  total_devices: number;
  accepted_devices: number;
  rejected_devices: number;
  verified_value: number;
  scheduled_date: string | null;
}

export default function AgentHistoryPage() {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/agents/me/assignments", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const all = d.assignments || [];
        setRows(
          all.filter((a: HistoryRow) =>
            ["Completed", "Partially Collected", "Failed"].includes(a.status)
          )
        );
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Collection History</h1>
        <p className="text-sm text-gray-600">Completed, partially collected, and closed visits.</p>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <ResponsiveTable
          caption="Agent completed collections"
          rows={rows}
          rowKey={(r) => r.id}
          emptyTitle="No closed collections yet"
          columns={[
            {
              key: "code",
              label: "Batch ID",
              isRowHeader: true,
              render: (r) => <span className="font-mono text-xs font-bold">{r.batch_code}</span>,
            },
            {
              key: "zone",
              label: "Market Zone",
              render: (r) => <span className="text-xs font-medium">{r.cluster_zone}</span>,
            },
            {
              key: "counts",
              label: "Accepted / Rejected",
              render: (r) => (
                <span className="text-xs">
                  {r.accepted_devices} accepted · {r.rejected_devices} rejected / {r.total_devices}
                </span>
              ),
            },
            {
              key: "val",
              label: "Verified Value",
              render: (r) => (
                <span className="font-semibold">₹{Number(r.verified_value).toLocaleString("en-IN")}</span>
              ),
            },
            {
              key: "status",
              label: "Status",
              render: (r) => <StatusBadge status={r.status} />,
            },
            {
              key: "date",
              label: "Date",
              render: (r) => <span className="text-xs text-gray-500">{r.scheduled_date || "—"}</span>,
            },
          ]}
        />
      )}
    </div>
  );
}
