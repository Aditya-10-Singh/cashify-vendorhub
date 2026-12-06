"use client";

import React from "react";
import {
  BarChart3,
  Boxes,
  HelpCircle,
  LayoutDashboard,
  MapPin,
  PackagePlus,
  Smartphone,
  UserCircle,
  Wallet,
} from "lucide-react";
import { AppShell, type NavItem } from "@/components/ui/AppShell";

const VENDOR_NAV: NavItem[] = [
  { href: "/vendor", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> },
  { href: "/vendor/add-device", label: "Add Inventory", icon: <PackagePlus className="h-4 w-4" aria-hidden="true" /> },
  { href: "/vendor/inventory", label: "My Inventory", icon: <Smartphone className="h-4 w-4" aria-hidden="true" /> },
  { href: "/vendor/batches", label: "Collection Batches", icon: <Boxes className="h-4 w-4" aria-hidden="true" /> },
  { href: "/vendor/tracking", label: "Pickup Tracking", icon: <MapPin className="h-4 w-4" aria-hidden="true" /> },
  { href: "/vendor/payments", label: "Payments & Earnings", icon: <Wallet className="h-4 w-4" aria-hidden="true" /> },
  { href: "/vendor/analytics", label: "Analytics", icon: <BarChart3 className="h-4 w-4" aria-hidden="true" /> },
  { href: "/vendor/profile", label: "Profile", icon: <UserCircle className="h-4 w-4" aria-hidden="true" /> },
  { href: "/vendor/support", label: "Support", icon: <HelpCircle className="h-4 w-4" aria-hidden="true" /> },
];

export default function VendorLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell role="vendor" portalTitle="Vendor Partner Portal" navItems={VENDOR_NAV}>
      {children}
    </AppShell>
  );
}
