"use client";

import React, { useEffect, useState } from "react";
import { Activity, Database, GitBranch, ShieldCheck, Boxes, Wallet, Store, Users } from "lucide-react";

interface TableNode {
  table: string;
  label: string;
  color: string;
  domain: string;
  count: number;
  fields: string[];
  sampleRows: Array<Record<string, unknown>>;
  unavailable?: boolean;
}

interface Relation {
  from: string;
  to: string;
  type: string;
  label: string;
}

interface EventRow {
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  payload: unknown;
  status: string;
  created_at: string;
}

interface AuditRow {
  action: string;
  entity_type: string;
  entity_id: string;
  details: unknown;
  actor_name: string | null;
  created_at: string;
}

export default function AdminSystemViewPage() {
  const [loading, setLoading] = useState(true);
  const [project, setProject] = useState<Record<string, string>>({});
  const [tables, setTables] = useState<TableNode[]>([]);
  const [selectedTableName, setSelectedTableName] = useState("devices");
  const [relations, setRelations] = useState<Relation[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);

  useEffect(() => {
    fetch("/api/v1/admin/system-view", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        setProject(data.project || {});
        setTables(data.tables || []);
        setRelations(data.relations || []);
        setEvents(data.events || []);
        setAuditLogs(data.auditLogs || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const totalRecords = tables.reduce((sum, item) => sum + item.count, 0);
  const selectedTable = tables.find((table) => table.table === selectedTableName) || tables[0];

  if (loading) return <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">System & Database View</h1>
          <p className="mt-1 text-sm text-gray-600">Live relational model, event outbox, audit trail, and project architecture.</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
          <Activity className="h-3.5 w-3.5" aria-hidden="true" /> Live database data
        </span>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Project", value: project.name || "Cashify VendorHub", icon: Boxes, tone: "teal" },
          { label: "Database Tables", value: tables.filter((t) => !t.unavailable).length, icon: Database, tone: "blue" },
          { label: "Live Records", value: totalRecords.toLocaleString("en-IN"), icon: Activity, tone: "emerald" },
          { label: "Domain Modules", value: new Set(tables.map((t) => t.domain)).size, icon: GitBranch, tone: "amber" },
        ].map((card) => (
          <article key={card.label} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <card.icon className="h-5 w-5 text-[#0f766e]" aria-hidden="true" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{card.label}</span>
            </div>
            <p className="mt-3 text-xl font-black text-gray-950">{card.value}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-[#0f766e]" aria-hidden="true" />
            <h2 className="font-bold text-gray-950">Entity-Relationship Map</h2>
          </div>
          <p className="mt-1 text-xs text-gray-500">Core relationships across vendor, inventory, logistics, verification, settlement, and wallet domains.</p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((table) => (
              <article key={table.table} className="overflow-hidden rounded-xl border" style={{ borderColor: table.color }}>
                <header className="flex items-center justify-between px-3 py-2 text-white" style={{ backgroundColor: table.color }}>
                  <span className="text-xs font-bold">{table.label}</span>
                  <span className="rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">{table.count}</span>
                </header>
                <div className="bg-white px-3 py-2">
                  <p className="font-mono text-[10px] text-gray-500">table: {table.table}</p>
                  <p className="mt-1 text-[11px] font-semibold text-gray-700">{table.domain}</p>
                  <div className="mt-2 space-y-1">
                    {table.fields.slice(0, 6).map((field) => {
                      const [name, keyType] = field.split(":");
                      return (
                        <div key={field} className="flex items-center justify-between gap-2 font-mono text-[10px] text-gray-600">
                          <span>{name}</span>
                          {keyType && <span className="rounded bg-amber-50 px-1 text-[9px] font-bold text-amber-800">{keyType}</span>}
                        </div>
                      );
                    })}
                    {table.fields.length > 6 && <p className="text-[9px] text-gray-400">+{table.fields.length - 6} more fields</p>}
                  </div>
                </div>
              </article>
            ))}
          </div>

          {selectedTable && (
            <div className="mt-5 overflow-hidden rounded-xl border border-gray-200">
              <div className="flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Live Sample Records</h3>
                  <p className="text-[10px] text-gray-500">Showing up to 5 current rows from the selected table.</p>
                </div>
                <span className="font-mono text-[10px] text-gray-500">{selectedTable.table} · {selectedTable.count} rows</span>
              </div>
              <div className="flex gap-1 overflow-x-auto border-b border-gray-200 px-2 py-2">
                {tables.map((table) => (
                  <button
                    key={table.table}
                    type="button"
                    onClick={() => setSelectedTableName(table.table)}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-[10px] font-semibold ${selectedTable.table === table.table ? "bg-white text-gray-900 shadow-sm ring-1 ring-gray-200" : "text-gray-500 hover:bg-white hover:text-gray-800"}`}
                  >
                    {table.label}
                  </button>
                ))}
              </div>
              {selectedTable.sampleRows.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-gray-500">No rows available for this table.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-max text-left text-[10px]">
                    <thead className="bg-white text-gray-500">
                      <tr>{selectedTable.fields.map((field) => <th key={field} className="border-b border-gray-200 px-3 py-2 font-mono font-medium">{field.split(":")[0]}</th>)}</tr>
                    </thead>
                    <tbody>
                      {selectedTable.sampleRows.map((row, rowIndex) => (
                        <tr key={`${selectedTable.table}-${rowIndex}`} className="border-b border-gray-100 last:border-0">
                          {selectedTable.fields.map((field) => {
                            const key = field.split(":")[0];
                            const value = row[key];
                            const displayValue = value == null ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value);
                            return <td key={field} className="max-w-56 truncate px-3 py-2.5 font-mono text-gray-700" title={displayValue}>{displayValue}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="mt-5 rounded-xl border border-gray-200 bg-gray-50 p-3">
            <p className="text-xs font-bold text-gray-700">Relationship key</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {relations.slice(0, 12).map((relation) => (
                <div key={`${relation.from}-${relation.to}-${relation.label}`} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-[11px] text-gray-600">
                  <span className="font-mono font-bold text-gray-900">{relation.from}</span>
                  <span className="mx-1.5 text-[#0f766e]">→</span>
                  <span className="font-mono font-bold text-gray-900">{relation.to}</span>
                  <span className="ml-2 rounded bg-teal-50 px-1.5 py-0.5 font-bold text-[#0f766e]">{relation.type}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <aside className="space-y-5">
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex items-center gap-2">
              <Boxes className="h-5 w-5 text-[#0f766e]" aria-hidden="true" />
              <h2 className="font-bold text-gray-950">Project Details</h2>
            </div>
            <dl className="mt-4 space-y-3 text-xs">
              {[
                ["Product", project.category],
                ["Architecture", project.architecture],
                ["Database", project.database],
                ["Frontend", project.frontend],
                ["Security", project.auth],
                ["Events", project.eventLayer],
                ["Routing", project.optimization],
                ["Primary KPI", project.primaryKpi],
              ].map(([label, value]) => (
                <div key={label} className="grid grid-cols-[92px_1fr] gap-2 border-b border-gray-100 pb-2 last:border-0">
                  <dt className="font-bold text-gray-500">{label}</dt>
                  <dd className="text-gray-900">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="rounded-2xl border border-teal-200 bg-[#ecfdf9] p-5">
            <div className="flex items-center gap-2 text-[#0f766e]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-bold">Primary Business Flow</h2>
            </div>
            <div className="mt-4 space-y-2 text-xs text-gray-700">
              {["Vendor registers device inventory", "Eligibility and pricing engine validates device", "Auto-batch locks units and finds pickup cluster", "Agent verifies, accepts, or rejects each unit", "Settlement ledger pays accepted units", "Wallet points, coupons, and deposit interest update"].map((step, index) => (
                <div key={step} className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0f766e] text-[10px] font-bold text-white">{index + 1}</span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="font-bold text-gray-950">Live Event Outbox</h2>
            <p className="text-xs text-gray-500">Latest domain events written by backend workflows.</p>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-gray-50 text-gray-500">
                <tr><th className="px-4 py-2">Event</th><th className="px-4 py-2">Aggregate</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Time</th></tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={`${event.event_type}-${event.aggregate_id}-${event.created_at}`} className="border-t border-gray-100">
                    <td className="px-4 py-2.5 font-mono font-bold text-gray-900">{event.event_type}</td>
                    <td className="px-4 py-2.5 text-gray-600">{event.aggregate_type}</td>
                    <td className="px-4 py-2.5"><span className="rounded-full bg-emerald-50 px-2 py-1 font-bold text-emerald-700">{event.status}</span></td>
                    <td className="px-4 py-2.5 text-gray-500">{new Date(event.created_at).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="font-bold text-gray-950">Audit Ledger</h2>
            <p className="text-xs text-gray-500">Latest actor, entity, and administrative actions.</p>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-gray-50 text-gray-500">
                <tr><th className="px-4 py-2">Action</th><th className="px-4 py-2">Actor</th><th className="px-4 py-2">Entity</th><th className="px-4 py-2">Time</th></tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={`${log.action}-${log.entity_id}-${log.created_at}`} className="border-t border-gray-100">
                    <td className="px-4 py-2.5 font-mono font-bold text-gray-900">{log.action}</td>
                    <td className="px-4 py-2.5 text-gray-600">{log.actor_name || "System"}</td>
                    <td className="px-4 py-2.5 text-gray-600">{log.entity_type}</td>
                    <td className="px-4 py-2.5 text-gray-500">{new Date(log.created_at).toLocaleString("en-IN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
