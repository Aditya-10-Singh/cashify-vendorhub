"use client";

import React from "react";
import {
  CheckSquare,
  ClipboardList,
  History,
  LayoutDashboard,
  Map,
  TrendingUp,
  UserCircle,
} from "lucide-react";
import { AppShell, type NavItem } from "@/components/ui/AppShell";

const AGENT_NAV: NavItem[] = [
  { href: "/agent", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
  { href: "/agent/collections", label: "Assigned Collections", icon: <ClipboardList className="h-4 w-4" aria-hidden="true" /> },
  { href: "/agent/routes", label: "My Routes", icon: <Map className="h-4 w-4" aria-hidden="true" /> },
  { href: "/agent/verify", label: "Device Verification", icon: <CheckSquare className="h-4 w-4" aria-hidden="true" /> },
  { href: "/agent/history", label: "Collection History", icon: <History className="h-4 w-4" aria-hidden="true" /> },
  { href: "/agent/performance", label: "Performance", icon: <TrendingUp className="h-4 w-4" aria-hidden="true" /> },
  { href: "/agent/profile", label: "Profile", icon: <UserCircle className="h-4 w-4" aria-hidden="true" /> },
];

export default function AgentLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell role="agent" portalTitle="Collection Agent App" navItems={AGENT_NAV}>
      {children}
    </AppShell>
  );
}
