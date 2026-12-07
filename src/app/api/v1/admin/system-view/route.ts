import { NextResponse } from "next/server";
import { query } from "@/db/client";
import { handleApiError, requireRole } from "@/lib/auth";

const TABLES = [
  { table: "users", label: "Users", color: "#1d4ed8", domain: "Authentication", fields: ["id:PK", "email", "full_name", "role", "is_active"] },
  { table: "vendors", label: "Vendors", color: "#1d4ed8", domain: "Partner Profiles", fields: ["id:PK", "user_id:FK", "vendor_code", "approval_status", "cluster_zone"] },
  { table: "vendor_business_details", label: "Business Details", color: "#1d4ed8", domain: "Partner Profiles", fields: ["id:PK", "vendor_id:FK", "business_name", "city", "pincode"] },
  { table: "agents", label: "Agents", color: "#1d4ed8", domain: "Field Operations", fields: ["id:PK", "user_id:FK", "employee_code", "availability_status", "max_capacity"] },
  { table: "categories", label: "Categories", color: "#1d4ed8", domain: "Catalog", fields: ["id:PK", "slug", "name", "logistics_type", "is_active"] },
  { table: "devices", label: "Device Assessment", color: "#ea580c", domain: "Inventory", fields: ["id:PK", "vendor_id:FK", "category_id:FK", "device_code", "brand", "model", "condition", "status", "estimated_value", "identifier_masked"] },
  { table: "batches", label: "Pickup Sessions", color: "#ea580c", domain: "Aggregation", fields: ["id:PK", "batch_code", "category_id:FK", "assigned_agent_id:FK", "status", "total_devices", "accepted_devices", "rejected_devices"] },
  { table: "batch_items", label: "Batch Items", color: "#ea580c", domain: "Aggregation", fields: ["id:PK", "batch_id:FK", "device_id:FK", "vendor_id:FK", "item_status"] },
  { table: "collection_assignments", label: "Agent Assignments", color: "#ea580c", domain: "Logistics", fields: ["id:PK", "batch_id:FK", "agent_id:FK", "status", "scheduled_date"] },
  { table: "verification_records", label: "Verification Records", color: "#ea580c", domain: "Quality", fields: ["id:PK", "device_id:FK", "batch_id:FK", "agent_id:FK", "decision", "risk_status"] },
  { table: "settlements", label: "Escrow Payout Ledger", color: "#059669", domain: "Payments", fields: ["id:PK", "vendor_id:FK", "batch_id:FK", "settlement_code", "settlement_amount", "status"] },
  { table: "settlement_items", label: "Settlement Items", color: "#059669", domain: "Payments", fields: ["id:PK", "settlement_id:FK", "device_id:FK", "device_code", "agreed_amount"] },
  { table: "wallet_transactions", label: "Wallet Transactions", color: "#059669", domain: "Rewards", fields: ["id:PK", "vendor_id:FK", "transaction_type", "amount", "points", "reference_id"] },
  { table: "vendor_wallets", label: "Vendor Wallets", color: "#059669", domain: "Rewards", fields: ["vendor_id:PK/FK", "reward_points", "security_deposit", "accrued_interest", "interest_rate"] },
  { table: "reward_catalog", label: "Reward Catalog", color: "#059669", domain: "Rewards", fields: ["id:PK", "name", "partner_name", "points_required", "benefit_value", "is_active"] },
  { table: "reward_redemptions", label: "Reward Redemptions", color: "#059669", domain: "Rewards", fields: ["id:PK", "vendor_id:FK", "reward_id:FK", "coupon_code", "status", "expires_at"] },
  { table: "collection_events", label: "Collection Events", color: "#0891b2", domain: "Event Outbox", fields: ["id:PK", "event_id", "event_type", "aggregate_type", "aggregate_id", "status"] },
  { table: "audit_logs", label: "Audit Logs", color: "#0891b2", domain: "Audit", fields: ["id:PK", "actor_user_id:FK", "action", "entity_type", "entity_id", "created_at"] },
  { table: "notifications", label: "Notifications", color: "#0891b2", domain: "Messaging", fields: ["id:PK", "user_id:FK", "title", "type", "is_read", "created_at"] },
];

const SAMPLE_COLUMNS: Record<string, string[]> = {
  users: ["id", "email", "full_name", "role", "is_active"],
  vendors: ["id", "user_id", "vendor_code", "approval_status", "cluster_zone"],
  vendor_business_details: ["id", "vendor_id", "business_name", "city", "pincode"],
  agents: ["id", "user_id", "employee_code", "availability_status", "max_capacity"],
  categories: ["id", "slug", "name", "logistics_type", "is_active"],
  devices: ["device_code", "vendor_id", "brand", "model", "condition", "status", "estimated_value", "identifier_masked"],
  batches: ["batch_code", "category_id", "status", "total_devices", "accepted_devices", "rejected_devices"],
  batch_items: ["id", "batch_id", "device_id", "vendor_id", "item_status"],
  collection_assignments: ["id", "batch_id", "agent_id", "status", "scheduled_date"],
  verification_records: ["id", "device_id", "batch_id", "agent_id", "decision", "risk_status"],
  settlements: ["settlement_code", "vendor_id", "batch_id", "settlement_amount", "status", "transaction_ref"],
  settlement_items: ["id", "settlement_id", "device_id", "device_code", "agreed_amount"],
  wallet_transactions: ["id", "vendor_id", "transaction_type", "amount", "points", "description"],
  vendor_wallets: ["vendor_id", "reward_points", "security_deposit", "accrued_interest", "interest_rate"],
  reward_catalog: ["id", "name", "partner_name", "points_required", "benefit_value", "is_active"],
  reward_redemptions: ["id", "vendor_id", "reward_id", "coupon_code", "status", "expires_at"],
  collection_events: ["event_id", "event_type", "aggregate_type", "aggregate_id", "status", "created_at"],
  audit_logs: ["id", "actor_role", "action", "entity_type", "entity_id", "created_at"],
  notifications: ["id", "user_id", "title", "type", "is_read", "created_at"],
};

const RELATIONS = [
  { from: "users", to: "vendors", type: "1 : 1", label: "user profile" },
  { from: "vendors", to: "vendor_business_details", type: "1 : 1", label: "business KYC" },
  { from: "vendors", to: "devices", type: "1 : N", label: "owns inventory" },
  { from: "categories", to: "devices", type: "1 : N", label: "classifies" },
  { from: "batches", to: "batch_items", type: "1 : N", label: "contains" },
  { from: "devices", to: "batch_items", type: "1 : N", label: "locked into" },
  { from: "agents", to: "collection_assignments", type: "1 : N", label: "assigned to" },
  { from: "batches", to: "collection_assignments", type: "1 : 1", label: "collection session" },
  { from: "devices", to: "verification_records", type: "1 : N", label: "verified by" },
  { from: "batches", to: "settlements", type: "1 : N", label: "paid through" },
  { from: "vendors", to: "vendor_wallets", type: "1 : 1", label: "wallet account" },
  { from: "vendors", to: "reward_redemptions", type: "1 : N", label: "redeems rewards" },
];

export async function GET() {
  try {
    await requireRole(["admin"]);

    const tableCounts = await Promise.all(TABLES.map(async (item) => {
      try {
        const result = await query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM ${item.table}`);
        const sampleColumns = SAMPLE_COLUMNS[item.table];
        const sampleResult = await query<Record<string, unknown>>(
          `SELECT ${sampleColumns.map((column) => `"${column}"`).join(", ")} FROM "${item.table}" ORDER BY 1 LIMIT 5`
        );
        return { ...item, count: Number(result.rows[0]?.count || 0), sampleRows: sampleResult.rows };
      } catch {
        return { ...item, count: 0, sampleRows: [], unavailable: true };
      }
    }));

    const eventResult = await query(
      `SELECT event_type, aggregate_type, aggregate_id, payload, status, created_at
       FROM collection_events
       ORDER BY created_at DESC
       LIMIT 12`
    ).catch(() => ({ rows: [] }));

    const auditResult = await query(
      `SELECT a.action, a.entity_type, a.entity_id, a.details, a.created_at, u.full_name AS actor_name
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_user_id
       ORDER BY a.created_at DESC
       LIMIT 12`
    ).catch(() => ({ rows: [] }));

    const project = {
      name: "Cashify VendorHub",
      tagline: "Smart Inventory. Unified Collection. Faster Operations.",
      category: "B2B2C Device Aggregation & Logistics Platform",
      architecture: "Modular Next.js monolith",
      database: "PostgreSQL / PGlite",
      frontend: "Next.js, React, TypeScript, Tailwind CSS",
      auth: "HMAC-signed HTTP-only sessions + server-side RBAC",
      eventLayer: "Transactional event and audit outbox",
      optimization: "MVP distance-based clustering and nearest-neighbor route heuristic",
      primaryKpi: "Verified devices collected per agent-hour",
    };

    return NextResponse.json({ project, tables: tableCounts, relations: RELATIONS, events: eventResult.rows, auditLogs: auditResult.rows });
  } catch (err) {
    return handleApiError(err);
  }
}
