# Cashify VendorHub

**Smart Inventory. Unified Collection. Faster Operations.**

Cashify VendorHub is a B2B2C device aggregation, threshold-driven batching, market clustering, and bulk collection logistics platform. It consolidates fragmented single-device doorstep pickups into multi-device bulk pickups across local mobile retailers, used-device dealers, and approved collection partners.

## Core Capabilities

- **Three Role-Based Portals** with strict server-side RBAC (`vendor`, `agent`, `admin`) and HMAC-signed HTTP-only session cookies.
- **Category-Agnostic Inventory Engine** supporting Smartphones, Laptops, Tablets, Televisions, Appliances, and Two-Wheelers via relational common attributes + extensible JSONB schemas.
- **Smart Inventory Aggregation Engine** with configurable thresholds (`minDevicesPerBatch`, `maxDevicesPerBatch`, `minEstimatedValue`), idempotent auto-batching, and atomic device locking.
- **Smart Market Clustering & MVP Route Heuristic** grouping nearby vendors within configurable radii (`maxCollectionRadiusKm`) into unified pickup zones.
- **Mobile-First Agent Verification Workflow** supporting individual device accept/reject/manual-review decisions, masked vs. verification-scoped IMEI access, and partial batch completion.
- **Idempotent Settlement Ledger** with simulated payment gateway payouts, admin approvals, holds/disputes, and duplicate-settlement prevention.
- **Event-Driven Outbox & Audit Trail** logging all 16 domain events (`VendorRegistered` → `BatchCreated` → `AgentAssigned` → `DeviceVerified` → `BatchCompleted` → `SettlementApproved`).

## Quick Start (Local Zero-Config PostgreSQL via PGlite)

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment**:
   Copy `.env.example` to `.env.local` (already configured for local PGlite demo mode):
   ```bash
   cp .env.example .env.local
   ```

3. **Run database migrations & seed demo records**:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
   Seed dataset includes: **20 vendors** across 4 market clusters, **5 collection agents**, **150 devices**, **20 batches** (10 completed, 5 active, 5 pending), sample settlements, and event logs.

4. **Start the application**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Demo Credentials

Configured via `DEMO_PASSWORD` in `.env.local` (default demo value in `.env.example`: `CashifyDemo#2026`):

| Role | Email | Notes |
| --- | --- | --- |
| **Vendor** | `vendor@demo.com` | Approved Gurugram partner with 4 eligible smartphones (add 1 more to trigger auto-batching) |
| **Collection Agent** | `agent@demo.com` | Assigned active routes & mobile-first verification queue |
| **Cashify Admin** | `admin@demo.com` | Full control tower, KPIs, clustering, approvals & demo reset |

## Testing & Verification

```bash
# Typecheck
npm run typecheck

# Production build check
npm run build

# End-to-end API, RBAC, DB persistence & workflow verification
npm run test:e2e
```

## Production Deployment (Vercel + Managed PostgreSQL / Supabase)

1. Provision a PostgreSQL instance (e.g., Supabase, Neon, or Cloud SQL).
2. Set production environment variables:
   - `DB_DRIVER=pg`
   - `DATABASE_URL=postgresql://...`
   - `SESSION_SECRET=<32+ char random secret>`
   - `IDENTIFIER_ENCRYPTION_KEY=<64 hex chars>`
   - `DEMO_MODE=false` (or configure `DEMO_PASSWORD` explicitly if keeping demo enabled)
3. Apply the SQL schema from `src/db/migrations/001_initial.sql` (or run `npm run db:migrate`).
4. Deploy the Next.js application to Vercel (`vercel --prod`).

## Architecture & API Documentation

- [Architecture, DFD Level 0/1 & Product Evaluation](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
