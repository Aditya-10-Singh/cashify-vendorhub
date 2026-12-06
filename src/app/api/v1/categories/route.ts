import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/db/client";
import { handleApiError, requireRole, requireSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/events";

export async function GET() {
  try {
    await requireSession();
    const res = await query(
      `SELECT c.*,
              COALESCE(COUNT(d.id) FILTER (WHERE d.deleted_at IS NULL), 0)::int AS device_count
       FROM categories c
       LEFT JOIN devices d ON d.category_id = c.id
       GROUP BY c.id
       ORDER BY c.created_at ASC`
    );
    return NextResponse.json({ categories: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

const createCategorySchema = z.object({
  name: z.string().min(2).max(60),
  slug: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/),
  description: z.string().min(4).max(240),
  basePrice: z.coerce.number().min(500).max(500000),
  logisticsType: z.enum(["standard_parcel", "fragile_box", "heavy_appliance_van", "vehicle_flatbed"]).default("standard_parcel"),
  icon: z.string().default("package"),
  attributeSchema: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      type: z.enum(["text", "number", "select", "boolean"]).default("text"),
      required: z.boolean().default(false),
      options: z.array(z.string()).default([]),
    })
  ).default([]),
  verificationChecklist: z.array(z.string()).default([]),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(["admin"]);
    const body = await req.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid category payload", details: parsed.error.flatten().fieldErrors }, { status: 400 });
    }
    const d = parsed.data;
    const id = `cat-${d.slug}`;

    await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO categories (id, slug, name, description, icon, base_price, logistics_type, is_active, attribute_schema, pricing_rules, verification_checklist)
         VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8::jsonb,'{"min_device_value":1000}'::jsonb,$9::jsonb)`,
        [
          id,
          d.slug,
          d.name,
          d.description,
          d.icon,
          d.basePrice,
          d.logisticsType,
          JSON.stringify(d.attributeSchema),
          JSON.stringify(d.verificationChecklist),
        ]
      );
      for (let i = 0; i < d.attributeSchema.length; i++) {
        const attr = d.attributeSchema[i];
        await tx.query(
          `INSERT INTO category_attributes (id, category_id, attr_key, label, field_type, required, options, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)`,
          [crypto.randomUUID(), id, attr.key, attr.label, attr.type, attr.required, JSON.stringify(attr.options), i + 1]
        );
      }
      await recordAuditLog(tx, {
        actorUserId: session.userId,
        actorRole: "admin",
        action: "CATEGORY_CREATED",
        entityType: "category",
        entityId: id,
        details: { name: d.name, basePrice: d.basePrice },
      });
    });

    return NextResponse.json({ id, ok: true }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireRole(["admin"]);
    const body = await req.json();
    const { id, basePrice, isActive, logisticsType, description } = body as {
      id: string;
      basePrice?: number;
      isActive?: boolean;
      logisticsType?: string;
      description?: string;
    };
    if (!id) return NextResponse.json({ error: "Category id required" }, { status: 400 });

    await withTransaction(async (tx) => {
      await tx.query(
        `UPDATE categories
         SET base_price = COALESCE($1, base_price),
             is_active = COALESCE($2, is_active),
             logistics_type = COALESCE($3, logistics_type),
             description = COALESCE($4, description),
             updated_at = NOW()
         WHERE id = $5`,
        [basePrice ?? null, isActive ?? null, logisticsType ?? null, description ?? null, id]
      );
      await recordAuditLog(tx, {
        actorUserId: session.userId,
        actorRole: "admin",
        action: "CATEGORY_UPDATED",
        entityType: "category",
        entityId: id,
        details: { basePrice, isActive, logisticsType },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
