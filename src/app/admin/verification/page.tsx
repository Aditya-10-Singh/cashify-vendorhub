"use client";

import React, { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { KpiCard } from "@/components/ui/KpiCard";

interface FlaggedDevice {
  id: string;
  device_code: string;
  brand: string;
  model: string;
  status: string;
  estimated_value: number;
  fraud_risk_score: number;
  fraud_risk_level: string;
  fraud_notes: string;
  identifier_masked: string | null;
  business_name: string;
  city: string;
}

export default function AdminVerificationRiskPage() {
  const [summary, setSummary] = useState({
    accepted: 0,
    rejected: 0,
    condition_mismatches: 0,
    identity_review_cases: 0,
    pending_verification: 0,
  });
  const [flagged, setFlagged] = useState<FlaggedDevice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/analytics/verification?range=90d", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.summary) setSummary(d.summary);
        setFlagged(d.flaggedDevices || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Verification & Fraud-Risk Review</h1>
        <p className="text-sm text-gray-600">
          Illustrative risk-scoring & condition-mismatch review queue. External IMEI/stolen-registry checks are scoped as integration hooks.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Verified Accepted" value={summary.accepted} icon={ShieldAlert} accent="emerald" />
        <KpiCard label="Rejected Units" value={summary.rejected} icon={ShieldAlert} accent="amber" />
        <KpiCard label="Condition Mismatches" value={summary.condition_mismatches} icon={ShieldAlert} accent="amber" />
        <KpiCard label="Identity Review Cases" value={summary.identity_review_cases} icon={ShieldAlert} accent="slate" />
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <ResponsiveTable
          caption="Flagged and rejected devices for risk review"
          rows={flagged}
          rowKey={(d) => d.id}
          columns={[
            {
              key: "code",
              label: "Device",
              isRowHeader: true,
              render: (d) => (
                <div>
                  <p className="font-mono text-xs font-bold">{d.device_code}</p>
                  <p className="text-xs text-gray-600">
                    {d.brand} {d.model}
                  </p>
                </div>
              ),
            },
            {
              key: "vendor",
              label: "Vendor",
              render: (d) => (
                <span className="text-xs">
                  {d.business_name} ({d.city})
                </span>
              ),
            },
            {
              key: "risk",
              label: "Risk Score",
              render: (d) => (
                <div className="flex items-center gap-2">
                  <StatusBadge status={d.fraud_risk_level} />
                  <span className="font-mono text-xs text-gray-600">{d.fraud_risk_score}/100</span>
                </div>
              ),
            },
            {
              key: "notes",
              label: "Risk / Audit Note",
              render: (d) => <span className="text-xs text-gray-600">{d.fraud_notes}</span>,
            },
            {
              key: "status",
              label: "Status",
              render: (d) => <StatusBadge status={d.status} />,
            },
          ]}
        />
      )}
    </div>
  );
}
