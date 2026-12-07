"use client";

import React from "react";
import {
  Activity,
  BarChart3,
  Boxes,
  Database,
  FileSpreadsheet,
  Globe2,
  Layers,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  Smartphone,
  Store,
  Truck,
  Wallet,
} from "lucide-react";
import { AppShell, type NavItem } from "@/components/ui/AppShell";

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/vendors", label: "Vendor Management", icon: <Store className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/inventory", label: "Inventory Management", icon: <Smartphone className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/batches", label: "Batch Management", icon: <Boxes className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/agents", label: "Agent Management", icon: <Truck className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/collections", label: "Collection Monitoring", icon: <Activity className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/market", label: "Market Intelligence", icon: <Globe2 className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/verification", label: "Verification & Risk", icon: <ShieldAlert className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/settlements", label: "Payments & Settlements", icon: <Wallet className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/reports", label: "Analytics & Reports", icon: <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/categories", label: "Category Management", icon: <Layers className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/settings", label: "Settings", icon: <Settings className="h-4 w-4" aria-hidden="true" /> },
  { href: "/admin/system", label: "System & Database", icon: <Database className="h-4 w-4" aria-hidden="true" /> },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell role="admin" portalTitle="Cashify Admin Control Tower" navItems={ADMIN_NAV}>
      {children}
    </AppShell>
  );
}
