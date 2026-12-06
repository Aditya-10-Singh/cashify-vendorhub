"use client";

import React, { useEffect, useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function AgentProfilePage() {
  const [profile, setProfile] = useState<{
    full_name: string;
    email: string;
    phone: string;
    employee_code: string;
    vehicle_type: string;
    base_city: string;
    max_capacity: number;
    availability_status: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/v1/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.agentProfile) {
          setProfile({ ...d.agentProfile, full_name: d.user?.full_name, email: d.user?.email });
        }
      });
  }, []);

  if (!profile) return <div className="h-48 rounded-2xl bg-gray-200/70 animate-pulse" />;

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Agent Profile</h1>
        <StatusBadge status={profile.availability_status} />
      </div>
      <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3 text-sm">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-gray-500">Full Name</p>
            <p className="font-bold text-gray-900">{profile.full_name}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Employee Code</p>
            <p className="font-mono font-bold text-gray-900">{profile.employee_code}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Email</p>
            <p className="font-medium text-gray-800">{profile.email}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Phone</p>
            <p className="font-medium text-gray-800">{profile.phone}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Assigned Vehicle</p>
            <p className="font-medium text-gray-800">{profile.vehicle_type}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Max Capacity / Hub</p>
            <p className="font-medium text-gray-800">
              {profile.max_capacity} units · {profile.base_city}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
