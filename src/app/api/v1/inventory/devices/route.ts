import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";
import { evaluateDeviceValuationAndEligibility } from "@/lib/pricing";
import { encryptIdentifier, hashIdentifier, maskIdentifier, generateVerificationCode } from "@/lib/security";
import { recordAuditLog, recordEvent } from "@/lib/events";
import { evaluateAndAutoBatchVendor } from "@/services/aggregation";

const createDeviceSchema = z.object({
  categoryId: z.string().min(1),
  brand: z.string().min(1).max(60),
  model: z.string().min(1).max(100),
  condition: z.enum(["like_new", "good", "fair", "poor"]),
  ownershipDeclared: z.boolean().default(false),
  invoiceAvailable: z.boolean().default(false),
  identifier: z.string().max(80).optional(),
  attributes: z.record(z.unknown()).default({}),
  remarks: z.string().max(500).optional(),
  photos: z.array(z.string().max(500000)).max(5).default([]),
  saveAsDraft: z.boolean().default(false),
  vendorId: z.string().optional(), // Admin can add on behalf of vendor if needed
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(["vendor", "admin"]);
    const body = await req.json();
    const parsed = createDeviceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid device submission", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    const d = parsed.data;
    const targetVendorId = session.role === "admin" && d.vendorId ? d.vendorId : session.vendorId;
    if (!targetVendorId) {
      return NextResponse.json({ error: "Vendor context is required." }, { status: 400 });
    }

    const vendorRes = await query<{ id: string; approval_status: string }>(
      "SELECT id, approval_status FROM vendors WHERE id = $1 AND deleted_at IS NULL",
      [targetVendorId]
    );
    const vendor = vendorRes.rows[0];
    if (!vendor) {
      return NextResponse.json({ error: "Vendor profile not found." }, { status: 404 });
    }
    if (!d.saveAsDraft && vendor.approval_status !== "approved") {
      return NextResponse.json(
        {
          error: `Vendor status is '${vendor.approval_status}'. Only approved vendors can submit devices for collection.`,
        },
        { status: 403 }
      );
    }

    const catRes = await query<{
      id: string;
      slug: string;
      name: string;
      base_price: number;
      pricing_rules: Record<string, unknown>;
      is_active: boolean;
    }>("SELECT id, slug, name, base_price, pricing_rules, is_active FROM categories WHERE id = $1 OR slug = $1", [
      d.categoryId,
    ]);
    const category = catRes.rows[0];
    if (!category || !category.is_active) {
      return NextResponse.json({ error: "Selected product category is invalid or inactive." }, { status: 400 });
    }

    const rawIdentifier =
      (d.identifier ||
        String(d.attributes.imei_1 ?? d.attributes.serial_number ?? d.attributes.registration_number ?? "")).trim();

    const identifierHash = rawIdentifier ? hashIdentifier(rawIdentifier) : null;
    const identifierMasked = rawIdentifier ? maskIdentifier(rawIdentifier) : null;
    const identifierEncrypted = rawIdentifier ? encryptIdentifier(rawIdentifier) : null;

    if (identifierHash) {
      const dupRes = await query<{ device_code: string }>(
        "SELECT device_code FROM devices WHERE identifier_hash = $1 AND deleted_at IS NULL",
        [identifierHash]
      );
      if (dupRes.rows.length > 0) {
        return NextResponse.json(
          {
            error: `Duplicate device identifier detected (already registered as ${dupRes.rows[0].device_code}).`,
          },
          { status: 409 }
        );
      }
    }

    const sanitizedAttrs = { ...d.attributes };
    if (rawIdentifier && sanitizedAttrs.imei_1) {
      sanitizedAttrs.imei_1 = identifierMasked;
    }

    const valuation = evaluateDeviceValuationAndEligibility({
      categorySlug: category.slug,
      basePrice: Number(category.base_price),
      pricingRules: category.pricing_rules || {},
      brand: d.brand,
      model: d.model,
      condition: d.condition,
      invoiceAvailable: d.invoiceAvailable,
      ownershipDeclared: d.ownershipDeclared,
      attributes: { ...d.attributes, imei_1: rawIdentifier || d.attributes.imei_1 },
    });

    const finalStatus = d.saveAsDraft
      ? "draft"
      : valuation.eligible
        ? "eligible"
        : "ineligible";

    const deviceId = crypto.randomUUID();
    const deviceCode = `DEV-${Math.floor(20000 + Math.random() * 79999)}`;
    const verificationCode = generateVerificationCode(rawIdentifier || deviceId);

    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO devices (
          id, device_code, vendor_id, category_id, brand, model, condition,
          ownership_declared, invoice_available, estimated_value, status,
          identifier_masked, identifier_hash, identifier_encrypted,
          attributes, remarks, fraud_risk_score, fraud_risk_level, fraud_notes, verification_code
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17,$18,$19,$20)`,
        [
          deviceId,
          deviceCode,
          targetVendorId,
          category.id,
          d.brand.trim(),
          d.model.trim(),
          d.condition,
          d.ownershipDeclared,
          d.invoiceAvailable,
          valuation.estimatedValue,
          finalStatus,
          identifierMasked,
          identifierHash,
          identifierEncrypted,
          JSON.stringify(sanitizedAttrs),
          d.remarks || null,
          valuation.fraudRiskScore,
          valuation.fraudRiskLevel,
          valuation.fraudNotes,
          verificationCode,
        ]
      );

      for (const imgUrl of d.photos) {
        if (!imgUrl) continue;
        await tx.query(
          `INSERT INTO device_images (id, device_id, image_url, image_type, uploaded_by)
           VALUES ($1, $2, $3, 'vendor_upload', $4)`,
          [crypto.randomUUID(), deviceId, imgUrl, session.userId]
        );
      }

      await recordEvent(tx, {
        eventType: "DeviceAdded",
        aggregateType: "device",
        aggregateId: deviceId,
        idempotencyKey: `dev-added:${deviceId}`,
        payload: { deviceCode, vendorId: targetVendorId, category: category.slug, status: finalStatus },
      });

      if (!d.saveAsDraft) {
        await recordEvent(tx, {
          eventType: "DeviceValidated",
          aggregateType: "device",
          aggregateId: deviceId,
          idempotencyKey: `dev-validated:${deviceId}`,
          payload: {
            deviceCode,
            eligible: valuation.eligible,
            estimatedValue: valuation.estimatedValue,
            reasons: valuation.ineligibilityReasons,
          },
        });
        if (valuation.eligible) {
          await recordEvent(tx, {
            eventType: "DeviceEligible",
            aggregateType: "device",
            aggregateId: deviceId,
            idempotencyKey: `dev-eligible:${deviceId}`,
            payload: { deviceCode, vendorId: targetVendorId, estimatedValue: valuation.estimatedValue },
          });
        }
      }

      await recordAuditLog(tx, {
        actorUserId: session.userId,
        actorRole: session.role,
        action: d.saveAsDraft ? "DEVICE_DRAFT_SAVED" : "DEVICE_REGISTERED",
        entityType: "device",
        entityId: deviceId,
        details: { deviceCode, brand: d.brand, model: d.model, estimatedValue: valuation.estimatedValue, status: finalStatus },
      });
    });

    let autoBatchResult = { createdBatchId: null as string | null, batchCode: null as string | null, collectionReady: false };
    if (finalStatus === "eligible") {
      autoBatchResult = await evaluateAndAutoBatchVendor(targetVendorId, category.id, session.userId);
    }

    return NextResponse.json(
      {
        device: {
          id: deviceId,
          deviceCode,
          status: autoBatchResult.createdBatchId ? "batch_locked" : finalStatus,
          estimatedValue: valuation.estimatedValue,
          eligible: valuation.eligible,
          ineligibilityReasons: valuation.ineligibilityReasons,
          valuationBreakdown: valuation.breakdown,
          fraudRiskLevel: valuation.fraudRiskLevel,
        },
        autoBatch: autoBatchResult,
        verificationCode, // Return the verification code in the response
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
