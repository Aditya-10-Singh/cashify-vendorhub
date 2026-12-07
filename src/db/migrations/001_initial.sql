-- Cashify VendorHub PostgreSQL Schema (001_initial.sql)
-- Supports both managed PostgreSQL (Supabase/RDS/Neon) and embedded PostgreSQL (PGlite)

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('vendor', 'agent', 'admin')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_active
  ON users (LOWER(email)) WHERE deleted_at IS NULL;

-- 2. Vendors
CREATE TABLE IF NOT EXISTS vendors (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  vendor_code TEXT NOT NULL UNIQUE,
  approval_status TEXT NOT NULL DEFAULT 'pending_approval'
    CHECK (approval_status IN ('pending_approval', 'approved', 'rejected', 'suspended')),
  cluster_zone TEXT NOT NULL DEFAULT 'Unassigned',
  collection_ready BOOLEAN NOT NULL DEFAULT FALSE,
  rating NUMERIC(3,2) NOT NULL DEFAULT 4.80,
  rejection_reason TEXT,
  approved_by TEXT REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_vendors_status_zone ON vendors (approval_status, cluster_zone);

-- 3. Vendor Business Details
CREATE TABLE IF NOT EXISTS vendor_business_details (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL UNIQUE REFERENCES vendors(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  business_type TEXT NOT NULL DEFAULT 'Mobile Retailer',
  gst_number TEXT,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'Delhi NCR',
  pincode TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  document_url TEXT,
  document_name TEXT,
  kyc_status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (kyc_status IN ('pending', 'submitted', 'verified', 'rejected')),
  preferred_days JSONB NOT NULL DEFAULT '["Mon","Wed","Fri"]'::jsonb,
  preferred_slot TEXT NOT NULL DEFAULT '10:00 AM - 01:00 PM',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vbd_city_coords ON vendor_business_details (city, latitude, longitude);

-- 4. Agents
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  employee_code TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  vehicle_type TEXT NOT NULL DEFAULT 'Two-Wheeler Cargo',
  max_capacity INTEGER NOT NULL DEFAULT 30,
  current_load INTEGER NOT NULL DEFAULT 0,
  base_city TEXT NOT NULL DEFAULT 'Gurugram',
  base_lat DOUBLE PRECISION NOT NULL,
  base_lng DOUBLE PRECISION NOT NULL,
  availability_status TEXT NOT NULL DEFAULT 'available'
    CHECK (availability_status IN ('available', 'on_route', 'busy', 'off_duty')),
  rating NUMERIC(3,2) NOT NULL DEFAULT 4.85,
  completed_pickups INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agents_availability ON agents (availability_status, base_city);

-- 5. Categories (Category-Agnostic Platform Architecture)
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'smartphone',
  base_price INTEGER NOT NULL DEFAULT 10000,
  logistics_type TEXT NOT NULL DEFAULT 'standard_parcel'
    CHECK (logistics_type IN ('standard_parcel', 'fragile_box', 'heavy_appliance_van', 'vehicle_flatbed')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  attribute_schema JSONB NOT NULL DEFAULT '[]'::jsonb,
  pricing_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  verification_checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Category Attributes
CREATE TABLE IF NOT EXISTS category_attributes (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  attr_key TEXT NOT NULL,
  label TEXT NOT NULL,
  field_type TEXT NOT NULL CHECK (field_type IN ('text', 'number', 'select', 'boolean')),
  required BOOLEAN NOT NULL DEFAULT FALSE,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (category_id, attr_key)
);

-- 7. Devices (Common Item Entity + Extensible JSONB Category Attributes)
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  device_code TEXT NOT NULL UNIQUE,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  condition TEXT NOT NULL CHECK (condition IN ('like_new', 'good', 'fair', 'poor')),
  ownership_declared BOOLEAN NOT NULL DEFAULT FALSE,
  invoice_available BOOLEAN NOT NULL DEFAULT FALSE,
  estimated_value INTEGER NOT NULL DEFAULT 0,
  final_value INTEGER,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN (
      'draft',
      'submitted',
      'pending_validation',
      'eligible',
      'ineligible',
      'batch_locked',
      'assigned_for_pickup',
      'collected',
      'under_inspection',
      'accepted',
      'rejected',
      'settled'
    )),
  identifier_masked TEXT,
  verification_code TEXT,
  identifier_hash TEXT,
  identifier_encrypted TEXT,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  remarks TEXT,
  batch_id TEXT,
  fraud_risk_score INTEGER NOT NULL DEFAULT 0,
  fraud_risk_level TEXT NOT NULL DEFAULT 'low' CHECK (fraud_risk_level IN ('low', 'medium', 'high')),
  fraud_notes TEXT,
  unlocked_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_devices_identifier_hash_active
  ON devices (identifier_hash) WHERE identifier_hash IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_devices_vendor_status ON devices (vendor_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_devices_batch ON devices (batch_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_devices_category ON devices (category_id) WHERE deleted_at IS NULL;

-- 8. Device Images
CREATE TABLE IF NOT EXISTS device_images (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  image_type TEXT NOT NULL DEFAULT 'vendor_upload'
    CHECK (image_type IN ('vendor_upload', 'agent_inspection', 'invoice')),
  uploaded_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Batches
CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  batch_code TEXT NOT NULL UNIQUE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  cluster_zone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'assigned',
      'accepted',
      'en_route',
      'arrived',
      'verification_in_progress',
      'partially_collected',
      'completed',
      'failed',
      'rescheduled',
      'cancelled'
    )),
  total_devices INTEGER NOT NULL DEFAULT 0,
  accepted_devices INTEGER NOT NULL DEFAULT 0,
  rejected_devices INTEGER NOT NULL DEFAULT 0,
  estimated_value INTEGER NOT NULL DEFAULT 0,
  verified_value INTEGER NOT NULL DEFAULT 0,
  collection_address TEXT NOT NULL,
  collection_lat DOUBLE PRECISION NOT NULL,
  collection_lng DOUBLE PRECISION NOT NULL,
  preferred_date TEXT,
  preferred_slot TEXT,
  assigned_agent_id TEXT REFERENCES agents(id),
  creation_mode TEXT NOT NULL DEFAULT 'automatic' CHECK (creation_mode IN ('automatic', 'manual', 'clustered')),
  notes TEXT,
  created_by TEXT REFERENCES users(id),
  scheduled_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_batches_status ON batches (status, cluster_zone);
CREATE INDEX IF NOT EXISTS idx_batches_agent ON batches (assigned_agent_id);

-- 10. Batch Items
CREATE TABLE IF NOT EXISTS batch_items (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  item_status TEXT NOT NULL DEFAULT 'locked'
    CHECK (item_status IN ('locked', 'accepted', 'rejected', 'manual_review', 'collected')),
  sequence_order INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (batch_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_batch_items_vendor ON batch_items (vendor_id, batch_id);

-- 11. Collection Assignments
CREATE TABLE IF NOT EXISTS collection_assignments (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL UNIQUE REFERENCES batches(id) ON DELETE CASCADE,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  status TEXT NOT NULL DEFAULT 'Assigned'
    CHECK (status IN (
      'Assigned',
      'Accepted',
      'En Route',
      'Arrived',
      'Verification In Progress',
      'Partially Collected',
      'Completed',
      'Failed',
      'Rescheduled'
    )),
  route_sequence JSONB NOT NULL DEFAULT '[]'::jsonb,
  estimated_distance_km NUMERIC(8,2) NOT NULL DEFAULT 0,
  estimated_duration_min INTEGER NOT NULL DEFAULT 0,
  pickup_cost_estimate INTEGER NOT NULL DEFAULT 0,
  scheduled_date TEXT,
  started_at TIMESTAMPTZ,
  arrived_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  failure_reason TEXT,
  reschedule_reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assignments_agent_status ON collection_assignments (agent_id, status);

-- 12. Collection Events (Transactional Outbox / Event-Driven Log)
CREATE TABLE IF NOT EXISTS collection_events (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'processed' CHECK (status IN ('pending', 'processed', 'failed', 'retrying')),
  attempts INTEGER NOT NULL DEFAULT 1,
  idempotency_key TEXT NOT NULL UNIQUE,
  error_message TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_type_created ON collection_events (event_type, created_at DESC);

-- 13. Verification Records
CREATE TABLE IF NOT EXISTS verification_records (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  agent_id TEXT REFERENCES agents(id),
  verified_by_role TEXT NOT NULL DEFAULT 'agent',
  declared_condition TEXT NOT NULL,
  actual_condition TEXT NOT NULL,
  screen_ok BOOLEAN NOT NULL DEFAULT TRUE,
  battery_ok BOOLEAN NOT NULL DEFAULT TRUE,
  functional_ok BOOLEAN NOT NULL DEFAULT TRUE,
  identifier_verified BOOLEAN NOT NULL DEFAULT TRUE,
  ownership_verified BOOLEAN NOT NULL DEFAULT TRUE,
  risk_status TEXT NOT NULL DEFAULT 'clear' CHECK (risk_status IN ('clear', 'flagged', 'manual_review_required')),
  decision TEXT NOT NULL CHECK (decision IN ('accepted', 'rejected', 'manual_review')),
  final_valuation INTEGER NOT NULL DEFAULT 0,
  discrepancy_notes TEXT,
  rejection_reason TEXT,
  inspection_photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verifications_device ON verification_records (device_id, created_at DESC);

-- 14. Settlements
CREATE TABLE IF NOT EXISTS settlements (
  id TEXT PRIMARY KEY,
  settlement_code TEXT NOT NULL UNIQUE,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  estimated_value INTEGER NOT NULL DEFAULT 0,
  final_verified_value INTEGER NOT NULL DEFAULT 0,
  accepted_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  settlement_amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'on_hold', 'disputed')),
  transaction_ref TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  gateway_mode TEXT NOT NULL DEFAULT 'SIMULATED_GATEWAY',
  approved_by TEXT REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  settled_at TIMESTAMPTZ,
  dispute_reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (vendor_id, batch_id)
);

CREATE INDEX IF NOT EXISTS idx_settlements_vendor_status ON settlements (vendor_id, status);

-- 15. Settlement Items
CREATE TABLE IF NOT EXISTS settlement_items (
  id TEXT PRIMARY KEY,
  settlement_id TEXT NOT NULL REFERENCES settlements(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  device_code TEXT NOT NULL,
  agreed_amount INTEGER NOT NULL DEFAULT 0,
  item_status TEXT NOT NULL DEFAULT 'included' CHECK (item_status IN ('included', 'adjusted', 'excluded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (settlement_id, device_id)
);

-- 16. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'error')),
  link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, is_read, created_at DESC);

-- 17. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);

-- 18. System Settings
CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT NOT NULL,
  updated_by TEXT REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Vendor Wallets & Rewards
CREATE TABLE IF NOT EXISTS vendor_wallets (
  vendor_id TEXT PRIMARY KEY REFERENCES vendors(id) ON DELETE CASCADE,
  reward_points INTEGER NOT NULL DEFAULT 0,
  security_deposit NUMERIC(12,2) NOT NULL DEFAULT 0,
  accrued_interest NUMERIC(12,2) NOT NULL DEFAULT 0,
  interest_rate NUMERIC(5,2) NOT NULL DEFAULT 6.50,
  last_interest_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('points_earned','points_redeemed','deposit_added','interest_accrued','deposit_refund')),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  points INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  reference_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reward_catalog (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  partner_name TEXT NOT NULL,
  reward_type TEXT NOT NULL,
  points_required INTEGER NOT NULL,
  benefit_value NUMERIC(12,2) NOT NULL,
  terms TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reward_redemptions (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  reward_id TEXT NOT NULL REFERENCES reward_catalog(id),
  points_used INTEGER NOT NULL,
  coupon_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','used','expired','cancelled')),
  expires_at TIMESTAMPTZ,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE vendor_wallets ADD COLUMN IF NOT EXISTS reward_points INTEGER NOT NULL DEFAULT 0;
ALTER TABLE vendor_wallets ADD COLUMN IF NOT EXISTS security_deposit NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE vendor_wallets ADD COLUMN IF NOT EXISTS accrued_interest NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE vendor_wallets ADD COLUMN IF NOT EXISTS interest_rate NUMERIC(5,2) NOT NULL DEFAULT 6.50;
ALTER TABLE vendor_wallets ADD COLUMN IF NOT EXISTS last_interest_at TIMESTAMPTZ;
