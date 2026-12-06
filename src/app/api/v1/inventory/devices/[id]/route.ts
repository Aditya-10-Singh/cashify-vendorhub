import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/db/client";
import { handleApiError, requireSession } from "@/lib/auth";
import { evaluateDeviceValuationAndEligibility } from "@/lib/pricing";
import { decryptIdentifier, encryptIdentifier, hashIdentifier, maskIdentifier } from "@/lib/security";
import { recordAuditLog } from "@/lib/events";
import { evaluateAndAutoBatchVendor } from "@/services/aggregation";

const LOCKED_STATUSES = new Set([
  "batch_locked",
  "assigned_for_pickup",
  "collected",
  "under_inspection",
  "accepted",
  "rejected",
  "settled",
]);

const patchDeviceSchema = z.object({
  brand: z.string().min(1).max(60).optional(),
  model: z.string().min(1).max(100).optional(),
  condition: z.enum(["like_new", "good", "fair", "poor"]).optional(),
  ownershipDeclared: z.boolean().optional(),
  invoiceAvailable: z.boolean().optional(),
  identifier: z.string().max(80).optional(),
  attributes: z.record(z.unknown()).optional(),
  remarks: z.string().max(500).optional(),
  submitDraft: z.boolean().optional(),
  adminUnlock: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;

    const res = await query<{
      id: string;
      vendor_id: string;
      batch_id: string | null;
      identifier_encrypted: string | null;
      [key: string]: unknown;
    }>(
      `SELECT d.*, c.name AS category_name, c.slug AS category_slug, b.business_name, bt.batch_code
       FROM devices d
       JOIN categories c ON c.id = d.category_id
       JOIN vendors v ON v.id = d.vendor_id
       JOIN vendor_business_details b ON b.vendor_id = v.id
       LEFT JOIN batches bt ON bt.id = d.batch_id
       WHERE d.id = $1 AND d.deleted_at IS NULL`,
      [id]
    );

    const device = res.rows[0];
    if (!device) return NextResponse.json({ error: "Device not found" }, { status: 404 });

    if (session.role === "vendor" && device.vendor_id !== session.vendorId) {
      return NextResponse.json({ error: "Forbidden: Cannot access another vendor's device." }, { status: 403 });
    }
    if (session.role === "agent") {
      if (!device.batch_id) {
        return NextResponse.json({ error: "Forbidden: Device not in an assigned batch." }, { status: 403 });
      }
      const bRes = await query("SELECT id FROM batches WHERE id = $1 AND assigned_agent_id = $2", [
        device.batch_id,
        session.agentId,
      ]);
      if (bRes.rows.length === 0) {
        return NextResponse.json({ error: "Forbidden: Batch not assigned to you." }, { status: 403 });
      }
    }

    const imagesRes = await query("SELECT * FROM device_images WHERE device_id = $1 ORDER BY created_at DESC", [id]);
    const verRes = await query("SELECT * FROM verification_records WHERE device_id = $1 ORDER BY created_at DESC", [id]);

    const { identifier_encrypted, ...safeDevice } = device;
    const canReveal = session.role === "admin" || session.role === "agent";

    return NextResponse.json({
      device: {
        ...safeDevice,
        identifier_for_verification: canReveal ? decryptIdentifier(identifier_encrypted) : undefined,
      },
      images: imagesRes.rows,
      verifications: verRes.rows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    if (session.role === "agent") {
      return NextResponse.json({ error: "Agents must verify devices via collection endpoints." }, { status: 403 });
    }

    const body = await req.json();
    const parsed = patchDeviceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload", details: parsed.error.flatten().fieldErrors }, { status: 400 });
    }
    const d = parsed.data;

    const existingRes = await query<{
      id: string;
      vendor_id: string;
      category_id: string;
      brand: string;
      model: string;
      condition: "like_new" | "good" | "fair" | "poor";
      ownership_declared: boolean;
      invoice_available: boolean;
      status: string;
      unlocked_by_admin: boolean;
      attributes: Record<string, unknown>;
      identifier_encrypted: string | null;
      cat_slug: string;
      base_price: number;
      pricing_rules: Record<string, unknown>;
    }>(
      `SELECT d.*, c.slug AS cat_slug, c.base_price, c.pricing_rules
       FROM devices d
       JOIN categories c ON c.id = d.category_id
       WHERE d.id = $1 AND d.deleted_at IS NULL`,
      [id]
    );

    const existing = existingRes.rows[0];
    if (!existing) return NextResponse.json({ error: "Device not found" }, { status: 404 });

    if (session.role === "vendor" && existing.vendor_id !== session.vendorId) {
      return NextResponse.json({ error: "Forbidden: Cannot modify another vendor's device." }, { status: 403 });
    }

    if (session.role === "admin" && typeof d.adminUnlock === "boolean") {
      await query("UPDATE devices SET unlocked_by_admin = $1, updated_at = NOW() WHERE id = $2", [d.adminUnlock, id]);
      return NextResponse.json({ ok: true, unlockedByAdmin: d.adminUnlock });
    }

    if (LOCKED_STATUSES.has(existing.status) && !existing.unlocked_by_admin && session.role !== "admin") {
      return NextResponse.json(
        {
          error: `Device is locked in status '${existing.status}' and cannot be edited unless unlocked by an Admin.`,
        },
        { status: 409 }
      );
    }

    const nextBrand = d.brand ?? existing.brand;
    const nextModel = d.model ?? existing.model;
    const nextCond = d.condition ?? existing.condition;
    const nextOwnership = d.ownershipDeclared ?? existing.ownership_declared;
    const nextInvoice = d.invoiceAvailable ?? existing.invoice_available;
    const nextAttrs = d.attributes ? { ...existing.attributes, ...d.attributes } : existing.attributes;

    let identifierHashUpdate: string | undefined;
    let identifierMaskedUpdate: string | undefined;
    let identifierEncryptedUpdate: string | undefined;

    if (d.identifier?.trim()) {
      const h = hashIdentifier(d.identifier);
      const dup = await query<{ device_code: string }>(
        "SELECT device_code FROM devices WHERE identifier_hash = $1 AND id <> $2 AND deleted_at IS NULL",
        [h, id]
      );
      if (dup.rows.length > 0) {
        return NextResponse.json({ error: `Duplicate identifier matches ${dup.rows[0].device_code}` }, { status: 409 });
      }
      identifierHashUpdate = h;
      identifierMaskedUpdate = maskIdentifier(d.identifier);
      identifierEncryptedUpdate = encryptIdentifier(d.identifier);
    }

    const rawId = d.identifier?.trim() || decryptIdentifier(existing.identifier_encrypted) || "";
    const valuation = evaluateDeviceValuationAndEligibility({
      categorySlug: existing.cat_slug,
      basePrice: Number(existing.base_price),
      pricingRules: existing.pricing_rules || {},
      brand: nextBrand,
      model: nextModel,
      condition: nextCond,
      invoiceAvailable: nextInvoice,
      ownershipDeclared: nextOwnership,
      attributes: { ...nextAttrs, imei_1: rawId || nextAttrs.imei_1 },
    });

    const nextStatus =
      existing.status === "draft" && !d.submitDraft
        ? "draft"
        : LOCKED_STATUSES.has(existing.status)
          ? existing.status
          : valuation.eligible
            ? "eligible"
            : "ineligible";

    await withTransaction(async (tx) => {
      await tx.query(
        `UPDATE devices
         SET brand = $1,
             model = $2,
             condition = $3,
             ownership_declared = $4,
             invoice_available = $5,
             estimated_value = $6,
             status = $7,
             attributes = $8::jsonb,
             remarks = COALESCE($9, remarks),
             identifier_hash = COALESCE($10, identifier_hash),
             identifier_masked = COALESCE($11, identifier_masked),
             identifier_encrypted = COALESCE($12, identifier_encrypted),
             fraud_risk_score = $13,
             fraud_risk_level = $14,
             fraud_notes = $15,
             updated_at = NOW()
         WHERE id = $16`,
        [
          nextBrand,
          nextModel,
          nextCond,
          nextOwnership,
          nextInvoice,
          valuation.estimatedValue,
          nextStatus,
          JSON.stringify(nextAttrs),
          d.remarks ?? null,
          identifierHashUpdate ?? null,
          identifierMaskedUpdate ?? null,
          identifierEncryptedUpdate ?? null,
          valuation.fraudRiskScore,
          valuation.fraudRiskLevel,
          valuation.fraudNotes,
          id,
        ]
      );

      await recordAuditLog(tx, {
        actorUserId: session.userId,
        actorRole: session.role,
        action: "DEVICE_UPDATED",
        entityType: "device",
        entityId: id,
        details: { nextStatus, estimatedValue: valuation.estimatedValue },
      });
    });

    let autoBatch = { createdBatchId: null as string | null, batchCode: null as string | null, collectionReady: false };
    if (nextStatus === "eligible") {
      autoBatch = await evaluateAndAutoBatchVendor(existing.vendor_id, existing.category_id, session.userId);
    }

    return NextResponse.json({
      ok: true,
      status: autoBatch.createdBatchId ? "batch_locked" : nextStatus,
      estimatedValue: valuation.estimatedValue,
      autoBatch,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    if (session.role === "agent") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const res = await query<{ id: string; vendor_id: string; status: string }>(
      "SELECT id, vendor_id, status FROM devices WHERE id = $1 AND deleted_at IS NULL",
      [id]
    );
    const dev = res.rows[0];
    if (!dev) return NextResponse.json({ error: "Device not found" }, { status: 404 });

    if (session.role === "vendor" && dev.vendor_id !== session.vendorId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (LOCKED_STATUSES.has(dev.status) && session.role !== "admin") {
      return NextResponse.json({ error: "Cannot delete a device locked in a collection batch." }, { status: 409 });
    }

    await query("UPDATE devices SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1", [id]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
