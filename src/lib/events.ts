import crypto from "node:crypto";
import type { DbExecutor } from "@/db/client";

export type EventType =
  | "VendorRegistered"
  | "VendorApproved"
  | "DeviceAdded"
  | "DeviceValidated"
  | "DeviceEligible"
  | "BatchThresholdReached"
  | "BatchCreated"
  | "AgentAssigned"
  | "CollectionStarted"
  | "DeviceVerified"
  | "DeviceRejected"
  | "DeviceCollected"
  | "BatchCompleted"
  | "SettlementCreated"
  | "SettlementApproved"
  | "PaymentProcessed";

export interface EmitEventInput {
  eventType: EventType;
  aggregateType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  idempotencyKey?: string;
}

export async function recordEvent(tx: DbExecutor, input: EmitEventInput): Promise<boolean> {
  const id = crypto.randomUUID();
  const eventId = `EVT-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const idemKey =
    input.idempotencyKey ||
    `${input.eventType}:${input.aggregateType}:${input.aggregateId}:${crypto.randomUUID()}`;

  const res = await tx.query<{ id: string }>(
    `INSERT INTO collection_events
      (id, event_id, event_type, aggregate_type, aggregate_id, payload, status, attempts, idempotency_key, processed_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'processed', 1, $7, NOW())
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id`,
    [
      id,
      eventId,
      input.eventType,
      input.aggregateType,
      input.aggregateId,
      JSON.stringify(input.payload),
      idemKey,
    ]
  );
  return res.rowCount > 0;
}

export async function recordAuditLog(
  tx: DbExecutor,
  params: {
    actorUserId?: string | null;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    details?: Record<string, unknown>;
    ipAddress?: string | null;
  }
) {
  await tx.query(
    `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [
      crypto.randomUUID(),
      params.actorUserId ?? null,
      params.actorRole,
      params.action,
      params.entityType,
      params.entityId,
      JSON.stringify(params.details ?? {}),
      params.ipAddress ?? null,
    ]
  );
}

export async function createNotification(
  tx: DbExecutor,
  params: {
    userId: string;
    title: string;
    message: string;
    type?: "info" | "success" | "warning" | "error";
    link?: string;
  }
) {
  await tx.query(
    `INSERT INTO notifications (id, user_id, title, message, type, link)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      crypto.randomUUID(),
      params.userId,
      params.title,
      params.message,
      params.type ?? "info",
      params.link ?? null,
    ]
  );
}
