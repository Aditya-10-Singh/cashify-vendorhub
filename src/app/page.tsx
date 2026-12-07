import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  Layers,
  MapPin,
  ShieldCheck,
  Smartphone,
  Truck,
  Wallet,
} from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-[#f5f7f8] text-gray-900">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#42c8b7] font-black text-xl text-slate-950 shadow-xs">
              C
            </div>
            <div>
              <p className="text-base font-extrabold tracking-tight text-gray-900 leading-none">
                Cashify <span className="text-[#0f766e]">VendorHub</span>
              </p>
              <p className="text-xs text-gray-500">B2B2C Device Aggregation & Logistics</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              href="/login"
              className="rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f766e] px-4 py-2 text-sm font-semibold text-white hover:bg-[#115e59]"
            >
              Partner Onboarding
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-14 space-y-12">
        {/* Hero */}
        <section className="grid gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-[#ecfdf9] px-3.5 py-1 text-xs font-bold text-[#0f766e]">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Smart Inventory · Unified Collection · Faster Operations
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-gray-900">
              Consolidate local retail supply into{" "}
              <span className="text-[#0f766e]">bulk collection batches</span>.
            </h1>
            <p className="text-base sm:text-lg text-gray-600 max-w-2xl">
              Cashify VendorHub transforms fragmented single-device doorstep pickups into
              threshold-driven bulk logistics across Smartphones, Laptops, Tablets, TVs,
              and Appliances — lowering cost per device and raising verified devices collected per agent-hour.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0f766e] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#115e59]"
              >
                Launch Interactive Demo
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-5 py-3 text-sm font-bold text-gray-800 hover:bg-gray-50"
              >
                Register Retail Partner
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-gray-500">
                  Core Operational Engine
                </h2>
                <span className="rounded-full bg-[#ecfdf9] px-2.5 py-0.5 text-xs font-bold text-[#0f766e]">
                  Event-Driven
                </span>
              </div>
              <ul className="space-y-3 text-sm">
                {[
                  {
                    icon: Boxes,
                    title: "Smart Inventory Aggregation",
                    desc: "Configurable thresholds automatically lock eligible devices into pickup batches.",
                  },
                  {
                    icon: MapPin,
                    title: "Smart Market Clustering",
                    desc: "Groups nearby retailers by coordinate radius into consolidated Market Zones.",
                  },
                  {
                    icon: Truck,
                    title: "Agent Verification & Partial Close",
                    desc: "Single rejected device never cancels a batch; supports partial settlement.",
                  },
                  {
                    icon: Wallet,
                    title: "Idempotent Settlement Ledger",
                    desc: "Auditable simulated payouts with admin approval & duplicate-payout guards.",
                  },
                ].map((item) => (
                  <li key={item.title} className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ecfdf9] text-[#0f766e]">
                      <item.icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">{item.title}</p>
                      <p className="text-xs text-gray-600">{item.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Three Role Portals */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-gray-900">Three Purpose-Built Role Experiences</h2>
          <div className="grid gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#ecfdf9] text-[#0f766e]">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-gray-900">Vendor Partner Portal</h3>
                <p className="mt-1.5 text-sm text-gray-600">
                  Register multi-category stock, save drafts, track collection readiness progress,
                  monitor agent arrivals, and reconcile settlements.
                </p>
              </div>
              <Link
                href="/login?role=vendor"
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[#0f766e] hover:underline"
              >
                Enter Vendor Demo <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                  <Truck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-gray-900">Collection Agent App</h3>
                <p className="mt-1.5 text-sm text-gray-600">
                  Mobile-first field workflow: route sequences, arrival check-in, device-by-device
                  inspection, IMEI verification, and partial batch close.
                </p>
              </div>
              <Link
                href="/login?role=agent"
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[#0f766e] hover:underline"
              >
                Enter Agent Demo <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-gray-900">Cashify Admin Tower</h3>
                <p className="mt-1.5 text-sm text-gray-600">
                  KYC approvals, configurable batch thresholds, cluster routing, risk review,
                  settlement approvals, event logs, and CSV exports.
                </p>
              </div>
              <Link
                href="/login?role=admin"
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[#0f766e] hover:underline"
              >
                Enter Admin Demo <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-teal-200 bg-[#ecfdf9] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-6 w-6 text-[#0f766e] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-gray-900">
                Pre-seeded Commercial Demo Environment
              </h2>
              <p className="text-sm text-gray-700">
                Includes 20 vendors across 4 Indian market clusters, 5 collection agents, 150 devices,
                20 batches, and full settlement & event histories backed by PostgreSQL.
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="shrink-0 rounded-xl bg-[#0f766e] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#115e59]"
          >
            Sign in to Demo
          </Link>
        </section>
      </main>
    </div>
  );
}
