# Cashify VendorHub — System Architecture & Data Flow Documentation

## 1. DFD Level 0 (Context Diagram)

```mermaid
flowchart LR
  V[Vendor / Local Retailer] -->|Onboarding, Device Inventory, Pickup Slots| VH((0.0 Cashify VendorHub))
  S[Individual Seller via Store] -->|Walk-in Trade-In Supply| V
  VH -->|Valuations, Batch Notices, Settlement Status| V

  A[Collection Agent] -->|Arrival, Device Verification, Inspection Photos| VH
  VH -->|Assigned Batches, Route Sequences, Verification Checklists| A

  AD[Cashify Admin] -->|Approvals, Threshold Rules, Agent Dispatch, Settlement Auth| VH
  VH -->|KPIs, Market Clusters, Risk Alerts, CSV Exports| AD
```

## 2. DFD Level 1 (Core Processes & Data Stores)

```mermaid
flowchart TD
  V[Vendor] -->|KYC & Shop Coords| P1[1.0 Vendor Registration & Approval]
  AD[Cashify Admin] -->|Approve/Reject| P1
  P1 <--> D1[(D1 Vendor Database)]

  V -->|Device Specs & IMEI/Serial| P2[2.0 Device Registration & Validation]
  P2 -->|Valuation & Risk Score| D2[(D2 Device Database)]

  P2 --> P3[3.0 Inventory Management]
  P3 <--> D2
  P3 -->|Threshold Check| P4[4.0 Smart Batch Creation]
  D1 -->|Cluster Zone & Coords| P4
  P4 <--> D3[(D3 Batch Database)]

  P4 -->|Pending Batches| P5[5.0 Clustering & Agent Assignment]
  AD -->|Manual/Auto Dispatch| P5
  P5 <--> D4[(D4 Agent Database)]
  P5 --> D3

  A[Collection Agent] -->|On-site Inspection| P6[6.0 Device Verification & Collection]
  P6 <--> D2
  P6 <--> D3
  P6 -->|Verified Accepted Units| P7[7.0 Settlement Processing]

  AD -->|Approve Payout| P7
  P7 <--> D5[(D5 Transaction Database)]
  P7 -->|Simulated Payout Notice| V

  D1 --> P8[8.0 Analytics & Reporting]
  D2 --> P8
  D3 --> P8
  D4 --> P8
  D5 --> P8
  P8 -->|KPIs, Charts, CSV| AD
```

## 3. Technical Component Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend Applications (Next.js App Router + Tailwind CSS)"]
    VP[Vendor Partner Portal]
    AP[Mobile-First Agent App]
    ADM[Admin Control Tower]
  end

  subgraph Gateway["API & Security Layer (Next.js Route Handlers)"]
    AUTH[HMAC Cookie Auth & Server-Side RBAC]
    VAL[Zod Input Validation & Error Boundary]
  end

  subgraph Services["Modular Domain Services"]
    INV[Inventory & Pricing Engine]
    AGG[Smart Aggregation & Auto-Batch Service]
    CLU[Market Clustering & MVP Route Heuristic]
    COL[Collection Verification & Partial Close Service]
    STL[Idempotent Settlement Service]
    ANA[Analytics & CSV Sanitization Service]
  end

  subgraph Events["Event-Driven Outbox"]
    EVT[(collection_events + audit_logs + notifications)]
  end

  subgraph Data["Relational Storage (PostgreSQL / PGlite)"]
    PG[(18 Normalized Tables + JSONB Category Schemas)]
  end

  Client --> Gateway --> Services
  Services --> Events
  Services --> Data
  ANA --> Data
```

## 4. External Integration Points (Scoped for Production)

| Integration | MVP Behavior | Production Replacement |
| --- | --- | --- |
| **KYC / GST Verification** | Admin-controlled approval queue (`PATCH /api/v1/vendors/:id/approval`) | Cashify Partner KYC service + GSTN API |
| **IMEI / Stolen Registry** | Illustrative internal risk score (`fraud_risk_score`); never treated as conclusive proof | CEIR / GSMA Device Check API |
| **Maps & Live Routing** | Coordinate projection map (`GeoClusterMap`) + Haversine Nearest-Neighbor MVP heuristic | Google Maps Platform / Mapbox Directions API |
| **Payment Gateway** | `SIMULATED_GATEWAY` ledger with unique `idempotency_key` & `transaction_ref` | Cashfree / Razorpay Payouts API |
| **Object Storage** | Metadata references for demo uploads | Supabase Storage / Google Cloud Storage signed URLs |

## 5. Senior PM Evaluation & Cost-Per-Device Levers

- **Primary Operational Impact**: Shifts agent utilization from `1.0` device/stop to `5–25` devices/stop, amortizing fixed travel cost across consolidated Market Zone visits.
- **Adoption Risks & Mitigations**:
  - *Retailer Cashflow Friction*: Mitigated by transparent pre-pickup valuations, partial batch completion (one rejected phone does not delay settlement for accepted units), and clear settlement ledger tracking.
  - *Dispute Risk at Pickup*: Mitigated by dual condition logging (declared vs. actual), mandatory rejection reason codes, and verification audit history.
