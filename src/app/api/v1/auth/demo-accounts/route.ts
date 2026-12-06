import { NextResponse } from "next/server";
import { getEnvConfig } from "@/lib/env";

export async function GET() {
  const { demoMode, demoPassword } = getEnvConfig();
  if (!demoMode) {
    return NextResponse.json({ enabled: false, accounts: [] });
  }
  const pw = demoPassword || "CashifyDemo#2026";
  return NextResponse.json({
    enabled: true,
    password: pw,
    accounts: [
      {
        role: "vendor",
        label: "Vendor Partner (Apex Mobile Mart)",
        email: "vendor@demo.com",
        description: "4 eligible smartphones ready — add 1 more to trigger auto-batching",
      },
      {
        role: "agent",
        label: "Collection Agent (Rohan Verma)",
        email: "agent@demo.com",
        description: "Mobile-first pickup routes, IMEI verification & partial batch support",
      },
      {
        role: "admin",
        label: "Cashify Admin (Ananya Sharma)",
        email: "admin@demo.com",
        description: "Full control tower, market clustering, approvals, settlements & analytics",
      },
    ],
  });
}
