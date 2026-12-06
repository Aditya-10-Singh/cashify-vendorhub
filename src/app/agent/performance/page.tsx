"use client";

import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, PackageCheck } from "lucide-react";
import { KpiCard } from "@/components/ui/KpiCard";

export default function AgentPerformancePage() {
  const [agent, setAgent] = useState<{ rating: number; completed_pickups: number; max_capacity: number } | null>(null);
  const [stats, setStats] = useState({ completed_collections: 0, total_devices_collected: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/dashboard/agent", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setAgent(d.agent);
        setStats(d.stats);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="h-48 rounded-2xl bg-gray-200/70 animate-pulse" />;

  const avgPerPickup =
    stats.completed_collections > 0
      ? (stats.total_devices_collected / stats.completed_collections).toFixed(1)
      : "0";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Field Productivity & SLA</h1>
        <p className="text-sm text-gray-600">
          Measures verified devices collected per consolidated visit compared to single-device pickups.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Agent Rating" value={`${agent?.rating ?? 4.85} / 5.0`} icon={Award} accent="teal" />
        <KpiCard
          label="Avg Devices / Bulk Visit"
          value={avgPerPickup}
          subtext="vs. 1.0 in conventional pickups"
          icon={PackageCheck}
          accent="emerald"
        />
        <KpiCard
          label="Lifetime Pickups"
          value={(agent?.completed_pickups ?? 0) + stats.completed_collections}
          icon={CheckCircle2}
          accent="blue"
        />
      </div>
    </div>
  );
}
