"use client";

import React, { useEffect, useState } from "react";
import { Gift, IndianRupee, Percent, ShieldCheck, Wallet } from "lucide-react";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { KpiCard } from "@/components/ui/KpiCard";
import { useToast } from "@/components/ui/ToastProvider";

interface SettlementRow {
  id: string;
  settlement_code: string;
  batch_code: string;
  estimated_value: number;
  final_verified_value: number;
  accepted_count: number;
  rejected_count: number;
  settlement_amount: number;
  status: string;
  transaction_ref: string;
  gateway_mode: string;
  settled_at: string | null;
  created_at: string;
}

interface WalletReward {
  id: string;
  name: string;
  partner_name: string;
  reward_type: string;
  points_required: number;
  benefit_value: number;
  terms: string;
}

interface WalletData {
  reward_points: number;
  security_deposit: number;
  accrued_interest: number;
  interest_rate: number;
}

interface Redemption {
  coupon_code: string;
  name: string;
  partner_name: string;
  status: string;
  redeemed_at: string;
  expires_at: string;
}

export default function VendorPaymentsPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<SettlementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState<WalletData>({ reward_points: 0, security_deposit: 0, accrued_interest: 0, interest_rate: 6.5 });
  const [rewards, setRewards] = useState<WalletReward[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);

  useEffect(() => {
    Promise.all([
      fetch("/api/v1/settlements", { cache: "no-store" }),
      fetch("/api/v1/wallet", { cache: "no-store" }),
    ])
      .then(async ([settlementsRes, walletRes]) => {
        const settlements = await settlementsRes.json();
        const walletData = await walletRes.json();
        setRows(settlements.settlements || []);
        if (walletData.wallet) setWallet(walletData.wallet);
        setRewards(walletData.rewards || []);
        setRedemptions(walletData.redemptions || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const totalPaid = rows
    .filter((r) => r.status === "completed")
    .reduce((s, r) => s + Number(r.settlement_amount), 0);
  const pendingAmt = rows
    .filter((r) => ["pending", "processing", "on_hold"].includes(r.status))
    .reduce((s, r) => s + Number(r.settlement_amount), 0);

  async function redeemReward(rewardId: string) {
    const res = await fetch("/api/v1/wallet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "redeem", rewardId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast({ type: "error", title: "Reward unavailable", message: data.error });
      return;
    }
    showToast({ type: "success", title: "Reward redeemed", message: `Coupon ${data.result.couponCode} generated.` });
    const walletRes = await fetch("/api/v1/wallet", { cache: "no-store" });
    const walletData = await walletRes.json();
    setWallet(walletData.wallet);
    setRedemptions(walletData.redemptions || []);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Payments & Earnings</h1>
        <p className="text-sm text-gray-600">
          Auditable settlement ledger after accepted-device verification. All gateway transactions are clearly labelled as simulated for demo purposes.
        </p>
      </div>

      <div className="rounded-xl border border-teal-200 bg-[#ecfdf9] px-4 py-3 text-xs text-[#0f766e] flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          <strong>Commercial Demo Model:</strong> B2B Aggregation Supplier settlement via{" "}
          <code>SIMULATED_GATEWAY</code>. No real bank transfer occurs in demo mode.
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total Settled Earnings"
          value={`₹${totalPaid.toLocaleString("en-IN")}`}
          icon={IndianRupee}
          accent="emerald"
        />
        <KpiCard
          label="Pending / Processing"
          value={`₹${pendingAmt.toLocaleString("en-IN")}`}
          icon={Wallet}
          accent="amber"
        />
        <KpiCard
          label="Total Settlement Batches"
          value={rows.length}
          icon={ShieldCheck}
          accent="teal"
        />
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-gray-200/70 animate-pulse" />
      ) : (
        <ResponsiveTable
          caption="Vendor settlement history"
          rows={rows}
          rowKey={(r) => r.id}
          emptyTitle="No settlements generated yet"
          emptyDescription="Settlements are automatically created once an agent completes verification on your batch."
          columns={[
            {
              key: "code",
              label: "Settlement ID",
              isRowHeader: true,
              render: (r) => <span className="font-mono text-xs font-bold">{r.settlement_code}</span>,
            },
            {
              key: "batch",
              label: "Batch",
              render: (r) => <span className="font-mono text-xs">{r.batch_code}</span>,
            },
            {
              key: "counts",
              label: "Accepted / Rejected",
              render: (r) => (
                <span className="text-xs">
                  <strong className="text-emerald-700">{r.accepted_count}</strong> accepted ·{" "}
                  <strong className="text-red-700">{r.rejected_count}</strong> rejected
                </span>
              ),
            },
            {
              key: "values",
              label: "Est. → Final Settlement",
              render: (r) => (
                <div className="text-xs">
                  <span className="text-gray-500">₹{Number(r.estimated_value).toLocaleString("en-IN")} → </span>
                  <strong className="text-gray-900">₹{Number(r.settlement_amount).toLocaleString("en-IN")}</strong>
                </div>
              ),
            },
            {
              key: "tx",
              label: "Simulated Ref",
              render: (r) => (
                <div>
                  <p className="font-mono text-[11px] text-gray-700">{r.transaction_ref}</p>
                  <p className="text-[10px] text-gray-400">{r.gateway_mode}</p>
                </div>
              ),
            },
            {
              key: "status",
              label: "Payment Status",
              render: (r) => <StatusBadge status={r.status} />,
            },
            {
              key: "date",
              label: "Date",
              render: (r) => (
                <span className="text-xs text-gray-600">
                  {new Date(r.settled_at || r.created_at).toLocaleDateString("en-IN")}
                </span>
              ),
            },
          ]}
        />
      )}

      <section className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <div className="rounded-2xl border border-teal-200 bg-linear-to-br from-[#ecfdf9] to-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#0f766e]">Vendor Wallet</p>
              <p className="mt-1 text-3xl font-black text-gray-950">{Number(wallet.reward_points).toLocaleString("en-IN")} pts</p>
            </div>
            <Gift className="h-9 w-9 text-[#0f766e]" aria-hidden="true" />
          </div>
          <div className="mt-4 h-2.5 rounded-full bg-teal-100">
            <div className="h-full rounded-full bg-[#0f766e]" style={{ width: `${Math.min(100, (wallet.reward_points / 500) * 100)}%` }} />
          </div>
          <p className="mt-2 text-xs text-gray-600">Earn 20 points for every full ₹2,00,000 of verified settlement. {Math.max(0, 500 - wallet.reward_points)} points to the first ₹500 reward coupon.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-gray-200 bg-white p-3">
              <p className="text-[11px] text-gray-500">Security Deposit</p>
              <p className="mt-1 font-bold text-gray-900">₹{Number(wallet.security_deposit).toLocaleString("en-IN")}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-3">
              <p className="text-[11px] text-gray-500">Interest at {Number(wallet.interest_rate)}%</p>
              <p className="mt-1 font-bold text-emerald-700">₹{Number(wallet.accrued_interest).toLocaleString("en-IN")}</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-[#0f766e]" aria-hidden="true" />
            <h2 className="font-bold text-gray-900">Reward Store & Coupons</h2>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {rewards.map((reward) => (
              <article key={reward.id} className="rounded-xl border border-gray-200 p-3">
                <p className="text-xs font-bold text-[#0f766e]">{reward.partner_name}</p>
                <h3 className="mt-1 text-sm font-bold text-gray-900">{reward.name}</h3>
                <p className="mt-1 text-xs text-gray-600">₹{Number(reward.benefit_value).toLocaleString("en-IN")} benefit</p>
                <button
                  type="button"
                  onClick={() => redeemReward(reward.id)}
                  disabled={wallet.reward_points < reward.points_required}
                  className="mt-3 w-full rounded-lg bg-[#0f766e] px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500"
                >
                  Redeem · {reward.points_required} pts
                </button>
              </article>
            ))}
          </div>
          {redemptions.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="text-xs font-bold text-amber-900">My Active Coupons</p>
              <div className="mt-2 space-y-2">
                {redemptions.map((r) => (
                  <div key={r.coupon_code} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2">
                    <div><p className="text-xs font-bold text-gray-900">{r.name}</p><p className="text-[11px] text-gray-500">Expires {new Date(r.expires_at).toLocaleDateString("en-IN")}</p></div>
                    <code className="rounded-md border border-dashed border-teal-400 bg-teal-50 px-2 py-1 text-xs font-black text-[#0f766e]">{r.coupon_code}</code>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
