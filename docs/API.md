# Cashify VendorHub — REST API Reference (`/api/v1`)

All protected endpoints require a valid `vendorhub_session` HTTP-only cookie and enforce strict server-side RBAC (`401` unauthenticated, `403` unauthorized role/ownership).

## Authentication
- `POST /api/v1/auth/register` — Register Vendor (4-step onboarding payload) or Agent; assigns cluster zone by Haversine proximity.
- `POST /api/v1/auth/login` — Authenticate user and issue signed session cookie.
- `POST /api/v1/auth/logout` — Clear session cookie.
- `GET /api/v1/auth/me` — Current session user, role profile, and unread notification count.
- `GET /api/v1/auth/demo-accounts` — Returns demo quick-login metadata when `DEMO_MODE=true`.

## Vendors
- `GET /api/v1/vendors` — List vendors (Admin: all; Vendor: own profile only; Agent: assigned stops only).
- `GET /api/v1/vendors/:id` — Fetch single vendor profile (ownership enforced).
- `PATCH /api/v1/vendors/:id` — Update vendor profile & preferred pickup slot.
- `PATCH /api/v1/vendors/:id/approval` — Admin-only `approve`, `reject`, `suspend`, `reactivate`.

## Inventory & Categories
- `GET /api/v1/categories` — List active/inactive categories with dynamic `attribute_schema`.
- `POST /api/v1/categories` — Admin-only category creation.
- `PATCH /api/v1/categories` — Admin-only category update.
- `GET /api/v1/inventory` — Paginated, filtered devices (`identifier_masked` by default; `identifier_for_verification` only for Admin or assigned Agent).
- `POST /api/v1/inventory/devices` — Register device (draft or submitted), check duplicate identifier hash (`409`), compute valuation & eligibility, and trigger automatic batch generation when threshold is met.
- `GET /api/v1/inventory/devices/:id` — Device detail + images + verification history.
- `PATCH /api/v1/inventory/devices/:id` — Edit unlocked device (blocks `batch_locked`+ unless unlocked by Admin).
- `DELETE /api/v1/inventory/devices/:id` — Soft-delete unlocked device.

## Batches & Smart Market Clustering
- `GET /api/v1/batches` — Role-scoped collection batches.
- `POST /api/v1/batches` — Create manual or clustered batch (or vendor pickup request).
- `GET /api/v1/batches/:id` — Batch detail, ordered `batch_items`, and `verification_records`.
- `PATCH /api/v1/batches/:id` — Reschedule pickup date/slot before collection starts.
- `POST /api/v1/batches/:id/assign` — Admin assigns specific agent or auto-picks closest available capacity-matched agent and builds MVP route sequence.
- `POST /api/v1/batches/:id/close` — Close batch.
- `GET /api/v1/clusters` — Admin smart market proximity clusters & eligible device pool.

## Collection Agents & Verification
- `GET /api/v1/agents` — Admin fleet overview.
- `GET /api/v1/agents/me/assignments` — Agent's assigned collections and route sequences.
- `POST /api/v1/collections/:id/start` — Accept batch or transition to `En Route`.
- `POST /api/v1/collections/:id/arrive` — Mark arrival at vendor location (`Arrived`).
- `POST /api/v1/collections/:id/verify` — Verify individual device (`accepted`, `rejected`, `manual_review`), log inspection notes, and recalculate batch progress.
- `POST /api/v1/collections/:id/complete` — Close batch (`completed`, `partially_collected`, `rescheduled`, `failed`) and create idempotent settlements.

## Settlements, Analytics, Events & Exports
- `GET /api/v1/settlements` — Role-scoped settlement ledger.
- `POST /api/v1/settlements` — Admin manual settlement creation (idempotent on `(vendor_id, batch_id)`).
- `PATCH /api/v1/settlements/:id/approve` — Admin simulated payout approval, hold, dispute, or retry.
- `GET /api/v1/analytics/overview` | `collections` | `vendors` | `verification` | `settlements` — Live SQL analytics with date/city/category filters.
- `GET /api/v1/events` — Admin event outbox & audit log viewer.
- `GET /api/v1/exports/:entity` — Formula-sanitized CSV exports (`vendors`, `devices`, `batches`, `collections`, `settlements`).
- `POST /api/v1/demo/reset` — Admin-only database reset & reseed.
