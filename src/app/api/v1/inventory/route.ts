import { NextRequest, NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireSession } from "@/lib/auth";
import { decryptIdentifier } from "@/lib/security";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const category = searchParams.get("category");
    const search = searchParams.get("q");
    const vendorIdFilter = searchParams.get("vendorId");
    const page = Math.max(1, Number(searchParams.get("page") ?? "1"));
    const limit = Math.min(200, Math.max(1, Number(searchParams.get("limit") ?? "50")));
    const offset = (page - 1) * limit;

    const conditions = ["d.deleted_at IS NULL"];
    const params: unknown[] = [];

    if (session.role === "vendor") {
      params.push(session.vendorId);
      conditions.push(`d.vendor_id = $${params.length}`);
    } else if (session.role === "agent") {
      // Agents can only view devices in batches assigned to them
      params.push(session.agentId);
      conditions.push(`d.batch_id IN (SELECT id FROM batches WHERE assigned_agent_id = $${params.length})`);
    } else if (vendorIdFilter && vendorIdFilter !== "all") {
      params.push(vendorIdFilter);
      conditions.push(`d.vendor_id = $${params.length}`);
    }

    if (status && status !== "all") {
      params.push(status);
      conditions.push(`d.status = $${params.length}`);
    }
    if (category && category !== "all") {
      params.push(category);
      conditions.push(`c.slug = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(d.device_code ILIKE $${params.length} OR d.brand ILIKE $${params.length} OR d.model ILIKE $${params.length} OR b.business_name ILIKE $${params.length})`
      );
    }

    const whereClause = conditions.join(" AND ");
    const countRes = await query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
       FROM devices d
       JOIN categories c ON c.id = d.category_id
       JOIN vendors v ON v.id = d.vendor_id
       JOIN vendor_business_details b ON b.vendor_id = v.id
       WHERE ${whereClause}`,
      params
    );

    const listParams = [...params, limit, offset];
    const rowsRes = await query<{
      id: string;
      device_code: string;
      vendor_id: string;
      category_id: string;
      category_name: string;
      category_slug: string;
      brand: string;
      model: string;
      condition: string;
      ownership_declared: boolean;
      invoice_available: boolean;
      estimated_value: number;
      final_value: number | null;
      status: string;
      identifier_masked: string | null;
      identifier_encrypted: string | null;
      verification_code: string | null;
      attributes: Record<string, unknown>;
      remarks: string | null;
      batch_id: string | null;
      batch_code: string | null;
      fraud_risk_score: number;
      fraud_risk_level: string;
      fraud_notes: string | null;
      unlocked_by_admin: boolean;
      business_name: string;
      city: string;
      cluster_zone: string;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT d.id, d.device_code, d.vendor_id, d.category_id, c.name AS category_name, c.slug AS category_slug,
              d.brand, d.model, d.condition, d.ownership_declared, d.invoice_available,
              d.estimated_value, d.final_value, d.status, d.identifier_masked, d.verification_code,
              d.attributes, d.remarks, d.batch_id, bt.batch_code,
              d.fraud_risk_score, d.fraud_risk_level, d.fraud_notes, d.unlocked_by_admin,
              b.business_name, b.city, v.cluster_zone, d.created_at, d.updated_at
       FROM devices d
       JOIN categories c ON c.id = d.category_id
       JOIN vendors v ON v.id = d.vendor_id
       JOIN vendor_business_details b ON b.vendor_id = v.id
       LEFT JOIN batches bt ON bt.id = d.batch_id
       WHERE ${whereClause}
       ORDER BY d.created_at DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    );

    const devices = rowsRes.rows.map((row) => {
      const { identifier_encrypted, ...rest } = row;
      const canReveal = session.role === "admin" || session.role === "agent";
      return {
        ...rest,
        identifier_for_verification: canReveal ? decryptIdentifier(identifier_encrypted) : undefined,
      };
    });

    return NextResponse.json({
      devices,
      total: Number(countRes.rows[0]?.cnt ?? "0"),
      page,
      limit,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
