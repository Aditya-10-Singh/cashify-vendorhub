"use client";

import React, { useEffect, useState } from "react";
import { Activity, Shield } from "lucide-react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface EventRow {
  id: string;
  event_id: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  status: string;
  attempts: number;
  idempotency_key: string;
  payload: Record<string, unknown>;
  created_at: string;
}

interface AuditRow {
  id: string;
  actor_name: string | null;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
}

export default function AdminCollectionsMonitoringPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [tab, setTab] = useState<"events" | "audit">("events");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/events", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setEvents(d.events || []);
        setAuditLogs(d.auditLogs || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Collection Monitoring & Event Outbox</h1>
          <p className="text-sm text-gray-600">
            Idempotent event-driven pipeline logs (DeviceAdded → BatchThresholdReached → BatchCreated → SettlementApproved).
          </p>
        </div>

        <div className="flex rounded-xl border border-gray-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab("events")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold ${
              tab === "events" ? "bg-[#0f766e] text-white" : "text-gray-600"
            }`}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" /> Event Outbox ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("audit")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold ${
              tab === "audit" ? "bg-[#0f766e] text-white" : "text-gray-600"
            }`}
          >
            <Shield className="h-3.5 w-3.5" aria-hidden="true" /> Audit Trail ({auditLogs.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : tab === "events" ? (
        <ResponsiveTable
          caption="Event-driven outbox stream"
          rows={events}
          rowKey={(e) => e.id}
          columns={[
            {
              key: "evt",
              label: "Event Type",
              isRowHeader: true,
              render: (e) => (
                <div>
                  <p className="font-bold text-[#0f766e]">{e.event_type}</p>
                  <p className="font-mono text-[11px] text-gray-500">{e.event_id}</p>
                </div>
              ),
            },
            {
              key: "agg",
              label: "Aggregate",
              render: (e) => (
                <span className="font-mono text-xs text-gray-700">
                  {e.aggregate_type} · {e.aggregate_id.slice(0, 14)}
                </span>
              ),
            },
            {
              key: "payload",
              label: "Payload Summary",
              render: (e) => (
                <code className="block max-w-xs truncate rounded bg-gray-50 px-2 py-1 text-[11px] text-gray-700">
                  {JSON.stringify(e.payload)}
                </code>
              ),
            },
            {
              key: "status",
              label: "Status",
              render: (e) => <StatusBadge status={e.status} />,
            },
            {
              key: "time",
              label: "Timestamp",
              render: (e) => (
                <span className="text-xs text-gray-500">
                  {new Date(e.created_at).toLocaleString("en-IN")}
                </span>
              ),
            },
          ]}
        />
      ) : (
        <ResponsiveTable
          caption="Security audit logs"
          rows={auditLogs}
          rowKey={(a) => a.id}
          columns={[
            {
              key: "act",
              label: "Action",
              isRowHeader: true,
              render: (a) => <span className="font-mono text-xs font-bold">{a.action}</span>,
            },
            {
              key: "actor",
              label: "Actor",
              render: (a) => (
                <span className="text-xs">
                  {a.actor_name || "System"} ({a.actor_role})
                </span>
              ),
            },
            {
              key: "entity",
              label: "Target",
              render: (a) => (
                <span className="font-mono text-xs text-gray-600">
                  {a.entity_type} · {a.entity_id.slice(0, 14)}
                </span>
              ),
            },
            {
              key: "time",
              label: "Timestamp",
              render: (a) => (
                <span className="text-xs text-gray-500">
                  {new Date(a.created_at).toLocaleString("en-IN")}
                </span>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
