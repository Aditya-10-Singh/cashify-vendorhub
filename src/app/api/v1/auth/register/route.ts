import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction, query } from "@/db/client";
import { attachSessionCookie, handleApiError } from "@/lib/auth";
import { hashPassword } from "@/lib/security";
import { haversineKm } from "@/lib/clustering";
import { createNotification, recordAuditLog, recordEvent } from "@/lib/events";

const registerSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  password: z.string().min(6).max(128),
  role: z.enum(["vendor", "agent"]).default("vendor"),
  businessName: z.string().min(2).max(120).optional(),
  businessType: z.string().min(2).max(60).optional(),
  gstNumber: z.string().max(30).optional(),
  address: z.string().min(4).max(300).optional(),
  city: z.string().min(2).max(60).optional(),
  state: z.string().max(60).optional(),
  pincode: z.string().min(4).max(12).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  documentName: z.string().max(150).optional(),
  preferredSlot: z.string().max(60).optional(),
  securityDeposit: z.coerce.number().min(0).max(1000000).default(0),
});

const KNOWN_HUBS = [
  { zone: "Gurugram MG Road Hub", lat: 28.4795, lng: 77.0802 },
  { zone: "South Delhi Nehru Place Cluster", lat: 28.5494, lng: 77.2519 },
  { zone: "Noida Sector 18 Hub", lat: 28.5708, lng: 77.3261 },
  { zone: "Bengaluru Koramangala Hub", lat: 12.9352, lng: 77.6245 },
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }
    const data = parsed.data;

    const existing = await query<{ id: string }>(
      "SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL",
      [data.email]
    );
    if (existing.rows.length > 0) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const userId = crypto.randomUUID();
    const passwordHash = hashPassword(data.password);

    const result = await withTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE)`,
        [userId, data.email.toLowerCase(), passwordHash, data.fullName, data.phone, data.role]
      );

      if (data.role === "agent") {
        const agentId = crypto.randomUUID();
        const empCode = `AGT-${Math.floor(200 + Math.random() * 799)}`;
        await tx.query(
          `INSERT INTO agents (id, user_id, employee_code, phone, vehicle_type, max_capacity, base_city, base_lat, base_lng, availability_status)
           VALUES ($1, $2, $3, $4, 'EV Cargo Scooter', 30, $5, $6, $7, 'available')`,
          [
            agentId,
            userId,
            empCode,
            data.phone,
            data.city || "Gurugram",
            data.latitude ?? 28.4795,
            data.longitude ?? 77.0802,
          ]
        );
        await recordAuditLog(tx, {
          actorUserId: userId,
          actorRole: "agent",
          action: "AGENT_REGISTERED",
          entityType: "agent",
          entityId: agentId,
          details: { email: data.email, empCode },
        });
        return { vendorId: null, agentId, approvalStatus: "approved" };
      }

      const vendorId = crypto.randomUUID();
      const vendorCode = `VND-${Math.floor(2000 + Math.random() * 7999)}`;
      const lat = data.latitude ?? 28.4795;
      const lng = data.longitude ?? 77.0802;
      const city = data.city || "Gurugram";

      // Assign nearest market hub or create city hub
      let nearestZone = `${city} Hub`;
      let minDist = 9999;
      for (const hub of KNOWN_HUBS) {
        const d = haversineKm(lat, lng, hub.lat, hub.lng);
        if (d < minDist && d <= 25) {
          minDist = d;
          nearestZone = hub.zone;
        }
      }

      await tx.query(
        `INSERT INTO vendors (id, user_id, vendor_code, approval_status, cluster_zone, collection_ready)
         VALUES ($1, $2, $3, 'pending_approval', $4, FALSE)`,
        [vendorId, userId, vendorCode, nearestZone]
      );

      await tx.query(
        `INSERT INTO vendor_business_details (
          id, vendor_id, business_name, business_type, gst_number, address, city, state,
          pincode, latitude, longitude, document_name, kyc_status, preferred_slot
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'submitted',$13)`,
        [
          crypto.randomUUID(),
          vendorId,
          data.businessName || `${data.fullName} Mobility`,
          data.businessType || "Mobile Retailer",
          data.gstNumber || null,
          data.address || "Main Market Road",
          city,
          data.state || "Delhi NCR",
          data.pincode || "122001",
          lat,
          lng,
          data.documentName || "business-kyc-demo.pdf",
          data.preferredSlot || "10:00 AM - 01:00 PM",
        ]
      );

      await tx.query(
        "INSERT INTO vendor_wallets (vendor_id,security_deposit,last_interest_at) VALUES ($1,$2,NOW())",
        [vendorId, data.securityDeposit]
      );
      if (data.securityDeposit > 0) {
        await tx.query(
          "INSERT INTO wallet_transactions (id,vendor_id,transaction_type,amount,points,description,reference_id) VALUES ($1,$2,'deposit_added',$3,0,$4,$5)",
          [crypto.randomUUID(), vendorId, data.securityDeposit, "Simulated security deposit at vendor registration", `DEP-${vendorCode}`]
        );
      }

      await recordEvent(tx, {
        eventType: "VendorRegistered",
        aggregateType: "vendor",
        aggregateId: vendorId,
        idempotencyKey: `vendor-reg:${vendorId}`,
        payload: {
          vendorId,
          vendorCode,
          businessName: data.businessName || data.fullName,
          clusterZone: nearestZone,
        },
      });

      const admins = await tx.query<{ id: string }>("SELECT id FROM users WHERE role = 'admin' AND deleted_at IS NULL");
      for (const adm of admins.rows) {
        await createNotification(tx, {
          userId: adm.id,
          title: `New Vendor Application: ${data.businessName || data.fullName}`,
          message: `${vendorCode} registered in ${nearestZone}. Review & approve KYC in Vendor Management.`,
          type: "info",
          link: "/admin/vendors",
        });
      }

      await recordAuditLog(tx, {
        actorUserId: userId,
        actorRole: "vendor",
        action: "VENDOR_REGISTERED",
        entityType: "vendor",
        entityId: vendorId,
        details: { vendorCode, clusterZone: nearestZone },
      });

      return { vendorId, agentId: null, approvalStatus: "pending_approval" };
    });

    const res = NextResponse.json(
      {
        user: {
          id: userId,
          email: data.email.toLowerCase(),
          fullName: data.fullName,
          role: data.role,
          vendorId: result.vendorId,
          agentId: result.agentId,
          approvalStatus: result.approvalStatus,
        },
      },
      { status: 201 }
    );
    return attachSessionCookie(res, {
      userId,
      email: data.email.toLowerCase(),
      fullName: data.fullName,
      role: data.role,
      vendorId: result.vendorId,
      agentId: result.agentId,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
