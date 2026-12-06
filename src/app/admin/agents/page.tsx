"use client";

import React, { useEffect, useState } from "react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface AgentRow {
  id: string;
  employee_code: string;
  full_name: string;
  phone: string;
  vehicle_type: string;
  base_city: string;
  max_capacity: number;
  current_load: number;
  availability_status: string;
  rating: number;
  active_batches: number;
  completed_batches: number;
}

export default function AdminAgentsPage() {
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/agents", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setAgents(d.agents || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Collection Agent Fleet</h1>
        <p className="text-sm text-gray-600">
          Monitor agent vehicle capacity, live batch load, and regional hub assignments.
        </p>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <ResponsiveTable
          caption="Cashify collection agents"
          rows={agents}
          rowKey={(a) => a.id}
          columns={[
            {
              key: "agent",
              label: "Agent",
              isRowHeader: true,
              render: (a) => (
                <div>
                  <p className="font-bold text-gray-900">{a.full_name}</p>
                  <p className="font-mono text-xs text-gray-500">
                    {a.employee_code} · {a.phone}
                  </p>
                </div>
              ),
            },
            {
              key: "city",
              label: "Hub & Vehicle",
              render: (a) => (
                <div className="text-xs">
                  <p className="font-semibold text-gray-800">{a.base_city}</p>
                  <p className="text-gray-500">{a.vehicle_type}</p>
                </div>
              ),
            },
            {
              key: "load",
              label: "Capacity Load",
              render: (a) => (
                <span className="text-xs font-semibold">
                  {a.current_load} / {a.max_capacity} units
                </span>
              ),
            },
            {
              key: "batches",
              label: "Batches",
              render: (a) => (
                <span className="text-xs">
                  {a.active_batches} active · {a.completed_batches} closed
                </span>
              ),
            },
            {
              key: "rating",
              label: "Rating",
              render: (a) => <span className="text-xs font-bold text-[#0f766e]">{a.rating} ★</span>,
            },
            {
              key: "status",
              label: "Status",
              render: (a) => <StatusBadge status={a.availability_status} />,
            },
          ]}
        />
      )}
    </div>
  );
}
