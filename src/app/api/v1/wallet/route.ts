import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";

const rewardCatalog = [
  { id: "reward-tally", name: "Tally Prime Software Coupon", partner_name: "Tally Solutions", reward_type: "software_coupon", points_required: 500, benefit_value: 500, terms: "Demo coupon. Redeem for Tally partner offer or accounting software plan credit.", is_active: true },
  { id: "reward-cashify", name: "Cashify Collection Boost", partner_name: "Cashify VendorHub", reward_type: "collection_credit", points_required: 1000, benefit_value: 1000, terms: "Demo vendor reward credit. Can be applied to future collection-related charges.", is_active: true },
  { id: "reward-supply", name: "Bulk Supply Cashback Voucher", partner_name: "Cashify Market", reward_type: "cashback_voucher", points_required: 1500, benefit_value: 1500, terms: "Illustrative cashback voucher for high-volume aggregation partners.", is_active: true },
];

export async function GET() {
  try {
    const session = await requireRole(["vendor"]);
    if (!session.vendorId) return NextResponse.json({ error: "Vendor profile missing." }, { status: 400 });

    await withTransaction(async (tx) => {
      await tx.query("INSERT INTO vendor_wallets (vendor_id) VALUES ($1) ON CONFLICT (vendor_id) DO NOTHING", [session.vendorId]);
      await tx.query(`INSERT INTO reward_catalog (id,name,partner_name,reward_type,points_required,benefit_value,terms,is_active)
        SELECT $1,$2,$3,$4,$5,$6,$7,TRUE WHERE NOT EXISTS (SELECT 1 FROM reward_catalog WHERE id=$1)`,
        [rewardCatalog[0].id,rewardCatalog[0].name,rewardCatalog[0].partner_name,rewardCatalog[0].reward_type,rewardCatalog[0].points_required,rewardCatalog[0].benefit_value,rewardCatalog[0].terms]);
      await tx.query(`INSERT INTO reward_catalog (id,name,partner_name,reward_type,points_required,benefit_value,terms,is_active)
        SELECT $1,$2,$3,$4,$5,$6,$7,TRUE WHERE NOT EXISTS (SELECT 1 FROM reward_catalog WHERE id=$1)`,
        [rewardCatalog[1].id,rewardCatalog[1].name,rewardCatalog[1].partner_name,rewardCatalog[1].reward_type,rewardCatalog[1].points_required,rewardCatalog[1].benefit_value,rewardCatalog[1].terms]);
      await tx.query(`INSERT INTO reward_catalog (id,name,partner_name,reward_type,points_required,benefit_value,terms,is_active)
        SELECT $1,$2,$3,$4,$5,$6,$7,TRUE WHERE NOT EXISTS (SELECT 1 FROM reward_catalog WHERE id=$1)`,
        [rewardCatalog[2].id,rewardCatalog[2].name,rewardCatalog[2].partner_name,rewardCatalog[2].reward_type,rewardCatalog[2].points_required,rewardCatalog[2].benefit_value,rewardCatalog[2].terms]);

      const walletRes = await tx.query<{ reward_points: number; security_deposit: number; accrued_interest: number; interest_rate: number; last_interest_at: string | null }>(
        "SELECT * FROM vendor_wallets WHERE vendor_id=$1", [session.vendorId]
      );
      const wallet = walletRes.rows[0];
      const base = wallet.last_interest_at ? new Date(wallet.last_interest_at).getTime() : Date.now();
      const elapsedDays = Math.max(0, (Date.now() - base) / 86400000);
      const calculated = Number(wallet.security_deposit) * Number(wallet.interest_rate) / 100 * elapsedDays / 365;
      if (calculated >= 0.01) {
        const rounded = Math.round(calculated * 100) / 100;
        await tx.query("UPDATE vendor_wallets SET accrued_interest=accrued_interest+$1,last_interest_at=NOW(),updated_at=NOW() WHERE vendor_id=$2", [rounded,session.vendorId]);
        await tx.query("INSERT INTO wallet_transactions (id,vendor_id,transaction_type,amount,points,description,reference_id) VALUES ($1,$2,'interest_accrued',$3,0,$4,$5)", [crypto.randomUUID(),session.vendorId,rounded,"Security deposit interest accrued","interest:daily"]);
      }
    });

    const walletRes = await query("SELECT * FROM vendor_wallets WHERE vendor_id=$1", [session.vendorId]);
    const wallet = walletRes.rows[0] ?? { reward_points: 0, security_deposit: 0, accrued_interest: 0, interest_rate: 6.5 };
    const txRes = await query("SELECT * FROM wallet_transactions WHERE vendor_id=$1 ORDER BY created_at DESC LIMIT 30", [session.vendorId]);
    const rewardsRes = await query("SELECT * FROM reward_catalog WHERE is_active=TRUE ORDER BY points_required ASC");
    const redemptionsRes = await query("SELECT rr.*, rc.name, rc.partner_name, rc.reward_type, rc.benefit_value FROM reward_redemptions rr JOIN reward_catalog rc ON rc.id=rr.reward_id WHERE rr.vendor_id=$1 ORDER BY rr.redeemed_at DESC", [session.vendorId]);

    return NextResponse.json({ wallet, transactions: txRes.rows, rewards: rewardsRes.rows, redemptions: redemptionsRes.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(["vendor"]);
    if (!session.vendorId) return NextResponse.json({ error: "Vendor profile missing." }, { status: 400 });
    const body = await req.json();
    const parsed = z.object({ action: z.enum(["redeem","deposit"]), rewardId: z.string().optional(), amount: z.coerce.number().min(1).max(1000000).optional() }).safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid wallet request." }, { status: 400 });

    const result = await withTransaction(async (tx) => {
      await tx.query("INSERT INTO vendor_wallets (vendor_id) VALUES ($1) ON CONFLICT (vendor_id) DO NOTHING", [session.vendorId]);
      if (parsed.data.action === "deposit") {
        const amount = parsed.data.amount || 0;
        await tx.query("UPDATE vendor_wallets SET security_deposit=security_deposit+$1,last_interest_at=COALESCE(last_interest_at,NOW()),updated_at=NOW() WHERE vendor_id=$2", [amount,session.vendorId]);
        await tx.query("INSERT INTO wallet_transactions (id,vendor_id,transaction_type,amount,points,description,reference_id) VALUES ($1,$2,'deposit_added',$3,0,$4,$5)", [crypto.randomUUID(),session.vendorId,amount,"Simulated security deposit added","DEP-SIM-"+crypto.randomBytes(3).toString("hex").toUpperCase()]);
        return { status: "deposit_added", amount };
      }

      const rewardRes = await tx.query<{ id: string; name: string; partner_name: string; points_required: number; benefit_value: number }>("SELECT * FROM reward_catalog WHERE id=$1 AND is_active=TRUE", [parsed.data.rewardId]);
      const reward = rewardRes.rows[0];
      if (!reward) throw Object.assign(new Error("Reward not found."), { status: 404 });
      const walletRes = await tx.query<{ reward_points: number }>("SELECT reward_points FROM vendor_wallets WHERE vendor_id=$1", [session.vendorId]);
      const points = walletRes.rows[0]?.reward_points || 0;
      if (points < reward.points_required) throw Object.assign(new Error("More reward points are required."), { status: 409 });

      await tx.query("UPDATE vendor_wallets SET reward_points=reward_points-$1,updated_at=NOW() WHERE vendor_id=$2", [reward.points_required,session.vendorId]);
      const couponCode = `${reward.partner_name.slice(0,3).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      await tx.query("INSERT INTO reward_redemptions (id,vendor_id,reward_id,points_used,coupon_code,status,expires_at) VALUES ($1,$2,$3,$4,$5,'active',NOW()+INTERVAL '180 days')", [crypto.randomUUID(),session.vendorId,reward.id,reward.points_required,couponCode]);
      await tx.query("INSERT INTO wallet_transactions (id,vendor_id,transaction_type,amount,points,description,reference_id) VALUES ($1,$2,'points_redeemed',$3,$4,$5,$6)", [crypto.randomUUID(),session.vendorId,0,-reward.points_required,`Redeemed ${reward.name}`,couponCode]);
      return { status: "redeemed", couponCode, rewardName: reward.name, pointsUsed: reward.points_required };
    });

    return NextResponse.json({ result });
  } catch (err) {
    return handleApiError(err);
  }
}
