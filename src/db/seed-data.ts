import crypto from "node:crypto";
import { withTransaction, execRaw } from "./client";
import { getEnvConfig } from "@/lib/env";
import {
  encryptIdentifier,
  hashIdentifier,
  hashPassword,
  maskIdentifier,
} from "@/lib/security";
import { DEFAULT_AGGREGATION_SETTINGS } from "@/services/aggregation";

const CATEGORIES_SEED = [
  {
    id: "cat-smartphones",
    slug: "smartphones",
    name: "Smartphones",
    description: "Used and refurbished mobile handsets across iOS and Android ecosystems.",
    icon: "smartphone",
    base_price: 18000,
    logistics_type: "standard_parcel",
    attribute_schema: [
      { key: "storage", label: "Storage", type: "select", required: true, options: ["64GB", "128GB", "256GB", "512GB", "1TB"] },
      { key: "ram", label: "RAM", type: "select", required: false, options: ["4GB", "6GB", "8GB", "12GB", "16GB"] },
      { key: "screen_condition", label: "Screen Condition", type: "select", required: true, options: ["Flawless", "Minor Scratches", "Cracked Glass", "Display Spot/Line"] },
      { key: "battery_condition", label: "Battery Health", type: "select", required: true, options: ["90-100% Optimal", "80-89% Good", "75-79% Fair", "<75% Service Advised"] },
      { key: "functional_status", label: "Functional Status", type: "select", required: true, options: ["Fully Working", "Minor Sensor Issue", "Speaker/Mic Issue", "Not Powering On"] },
      { key: "purchase_year", label: "Approx. Purchase Year", type: "number", required: true, options: [] },
      { key: "imei_1", label: "IMEI 1", type: "text", required: true, options: [] },
      { key: "imei_2", label: "IMEI 2 (Optional)", type: "text", required: false, options: [] },
    ],
    pricing_rules: { min_device_value: 1500, condition_weights: { like_new: 1.0, good: 0.82, fair: 0.62, poor: 0.38 } },
    verification_checklist: [
      "Verify physical IMEI matches masked record",
      "Inspect display touch, dead pixels & TrueTone/biometrics",
      "Verify battery health & charging port",
      "Check SIM network lock & ownership declaration",
    ],
  },
  {
    id: "cat-laptops",
    slug: "laptops",
    name: "Laptops",
    description: "Business ultrabooks, MacBooks, and consumer notebooks.",
    icon: "laptop",
    base_price: 34000,
    logistics_type: "fragile_box",
    attribute_schema: [
      { key: "processor", label: "Processor", type: "text", required: true, options: [] },
      { key: "ram", label: "RAM", type: "select", required: true, options: ["8GB", "16GB", "32GB", "64GB"] },
      { key: "storage", label: "Storage", type: "select", required: true, options: ["256GB SSD", "512GB SSD", "1TB SSD", "2TB SSD"] },
      { key: "screen_condition", label: "Screen Condition", type: "select", required: true, options: ["Flawless", "Minor Scratches", "Dead Pixels", "Cracked Panel"] },
      { key: "battery_condition", label: "Battery Condition", type: "select", required: true, options: ["85%+ Healthy", "70-84% Moderate", "<70% Service Required"] },
      { key: "functional_status", label: "Functional Status", type: "select", required: true, options: ["Fully Working", "Keyboard/Trackpad Issue", "Port Issue", "Not Powering On"] },
    ],
    pricing_rules: { min_device_value: 5000 },
    verification_checklist: [
      "Verify serial number & BIOS/Activation lock cleared",
      "Inspect display hinge, keyboard & trackpad",
      "Check battery cycle count & adapter availability",
    ],
  },
  {
    id: "cat-tablets",
    slug: "tablets",
    name: "Tablets",
    description: "iPads and Android tablets for enterprise and retail aggregation.",
    icon: "tablet",
    base_price: 22000,
    logistics_type: "fragile_box",
    attribute_schema: [
      { key: "storage", label: "Storage", type: "select", required: true, options: ["64GB", "128GB", "256GB", "512GB", "1TB"] },
      { key: "display_condition", label: "Display Condition", type: "select", required: true, options: ["Flawless", "Minor Scratches", "Cracked Glass"] },
      { key: "battery_condition", label: "Battery Condition", type: "select", required: true, options: ["90%+ Optimal", "80-89% Good", "<80% Fair"] },
      { key: "functional_status", label: "Functional Status", type: "select", required: true, options: ["Fully Working", "Touch Issue", "Not Powering On"] },
    ],
    pricing_rules: { min_device_value: 2500 },
    verification_checklist: [
      "Inspect touchscreen responsiveness across corners",
      "Verify Wi-Fi/Cellular connectivity & MDM unlock",
      "Confirm battery backup & charging port",
    ],
  },
  {
    id: "cat-tvs",
    slug: "televisions",
    name: "Televisions",
    description: "Smart LED, QLED, and OLED televisions (specialized fragile logistics).",
    icon: "tv",
    base_price: 24000,
    logistics_type: "heavy_appliance_van",
    attribute_schema: [
      { key: "screen_size", label: "Screen Size", type: "select", required: true, options: ["32 inch", "43 inch", "50 inch", "55 inch", "65 inch"] },
      { key: "panel_condition", label: "Panel Condition", type: "select", required: true, options: ["Flawless", "Minor Bezel Wear", "Backlight Bleed", "Panel Line/Crack"] },
      { key: "functional_status", label: "Display Functionality", type: "select", required: true, options: ["Fully Working", "HDMI Port Issue", "Smart OS Lag", "No Display"] },
    ],
    pricing_rules: { min_device_value: 3500 },
    verification_checklist: [
      "Power on and run color uniformity test",
      "Verify HDMI/USB ports & remote pairing",
      "Confirm specialized foam-crate van allocation",
    ],
  },
  {
    id: "cat-appliances",
    slug: "appliances",
    name: "Appliances",
    description: "Refrigerators, washing machines, and home appliances via heavy-van fleet.",
    icon: "refrigerator",
    base_price: 16000,
    logistics_type: "heavy_appliance_van",
    attribute_schema: [
      { key: "capacity", label: "Capacity", type: "select", required: true, options: ["190L", "260L", "340L", "500L+", "6.5kg", "8kg"] },
      { key: "compressor_condition", label: "Compressor / Motor Condition", type: "select", required: true, options: ["Optimal Silent", "Normal Wear", "Noisy / Weak"] },
      { key: "functional_status", label: "Cooling / Operational Status", type: "select", required: true, options: ["Fully Working", "Minor Seal Wear", "Not Cooling"] },
    ],
    pricing_rules: { min_device_value: 2500 },
    verification_checklist: [
      "Verify compressor startup & cooling temperature drop",
      "Inspect door gaskets, shelves, and exterior denting",
      "Confirm two-person heavy-van pickup slot",
    ],
  },
  {
    id: "cat-twowheelers",
    slug: "two-wheelers",
    name: "Two-Wheelers",
    description: "Electric & ICE two-wheelers requiring RC verification and flatbed logistics.",
    icon: "bike",
    base_price: 45000,
    logistics_type: "vehicle_flatbed",
    attribute_schema: [
      { key: "registration_number", label: "Registration Info", type: "text", required: true, options: [] },
      { key: "ownership_docs", label: "Ownership Documents", type: "select", required: true, options: ["RC + Insurance + NOC Ready", "RC Only", "Pending Transfer"] },
      { key: "engine_condition", label: "Engine / Motor Condition", type: "select", required: true, options: ["Smooth", "Minor Servicing Due", "Requires Overhaul"] },
      { key: "functional_status", label: "Vehicle Inspection", type: "select", required: true, options: ["Roadworthy", "Battery Weak", "Non-Running"] },
    ],
    pricing_rules: { min_device_value: 10000 },
    verification_checklist: [
      "Cross-check chassis & registration documents",
      "Inspect brakes, tires, battery/engine compression",
      "Confirm flatbed carrier dispatch",
    ],
  },
];

const VENDOR_HUBS = [
  {
    zone: "Gurugram MG Road Hub",
    city: "Gurugram",
    state: "Haryana",
    baseLat: 28.4795,
    baseLng: 77.0802,
    vendors: [
      { name: "Apex Mobile Mart", owner: "Vikram Malhotra", email: "vendor@demo.com", status: "approved", type: "Mobile Retailer", pincode: "122002" },
      { name: "CyberHub CellPoint", owner: "Neha Kapoor", email: "neha.cellpoint@demo.in", status: "approved", type: "Multi-Brand Store", pincode: "122002" },
      { name: "Sushant Lok Gadgets", owner: "Arjun Mehta", email: "arjun.gadgets@demo.in", status: "approved", type: "Used-Device Dealer", pincode: "122009" },
      { name: "Galleria Tech Exchange", owner: "Priya Bansal", email: "priya.tech@demo.in", status: "approved", type: "Collection Partner", pincode: "122001" },
      { name: "Sector 14 Phone Bazaar", owner: "Karan Gill", email: "karan.bazaar@demo.in", status: "pending_approval", type: "Mobile Retailer", pincode: "122001" },
    ],
  },
  {
    zone: "South Delhi Nehru Place Cluster",
    city: "New Delhi",
    state: "Delhi",
    baseLat: 28.5494,
    baseLng: 77.2519,
    vendors: [
      { name: "Nehru Place IT & Mobile Hub", owner: "Saurabh Jain", email: "saurabh.np@demo.in", status: "approved", type: "Laptop & Mobile Wholesaler", pincode: "110019" },
      { name: "Kalkaji Refurb Center", owner: "Deepak Arora", email: "deepak.kalkaji@demo.in", status: "approved", type: "Collection Partner", pincode: "110019" },
      { name: "Lajpat Nagar SmartZone", owner: "Ritu Sharma", email: "ritu.smartzone@demo.in", status: "approved", type: "Mobile Retailer", pincode: "110024" },
      { name: "GK-2 Digital Exchange", owner: "Manish Verma", email: "manish.gk2@demo.in", status: "approved", type: "Electronics Dealer", pincode: "110048" },
      { name: "Saket Trade Electronics", owner: "Pooja Nair", email: "pooja.saket@demo.in", status: "rejected", type: "Electronics Dealer", pincode: "110017" },
    ],
  },
  {
    zone: "Noida Sector 18 Hub",
    city: "Noida",
    state: "Uttar Pradesh",
    baseLat: 28.5708,
    baseLng: 77.3261,
    vendors: [
      { name: "Atta Market Mobility", owner: "Rohit Chauhan", email: "rohit.atta@demo.in", status: "approved", type: "Mobile Retailer", pincode: "201301" },
      { name: "Sector 18 Gadget Studio", owner: "Simran Kaur", email: "simran.studio@demo.in", status: "approved", type: "Multi-Brand Store", pincode: "201301" },
      { name: "Indirapuram Device Depot", owner: "Tarun Saxena", email: "tarun.depot@demo.in", status: "approved", type: "Collection Partner", pincode: "201014" },
      { name: "Sector 62 Tech Mart", owner: "Ankit Tiwari", email: "ankit.sec62@demo.in", status: "approved", type: "Laptop Dealer", pincode: "201309" },
      { name: "Expressway Electro Care", owner: "Vikas Yadav", email: "vikas.electro@demo.in", status: "suspended", type: "Appliance Dealer", pincode: "201304" },
    ],
  },
  {
    zone: "Bengaluru Koramangala Hub",
    city: "Bengaluru",
    state: "Karnataka",
    baseLat: 12.9352,
    baseLng: 77.6245,
    vendors: [
      { name: "Koramangala 4th Block Mobiles", owner: "Karthik Rao", email: "karthik.krm@demo.in", status: "approved", type: "Mobile Retailer", pincode: "560034" },
      { name: "HSR Layout ReCommerce", owner: "Divya Menon", email: "divya.hsr@demo.in", status: "approved", type: "Collection Partner", pincode: "560102" },
      { name: "Indiranagar Device Lounge", owner: "Siddharth Hegde", email: "sid.indira@demo.in", status: "approved", type: "Multi-Brand Store", pincode: "560038" },
      { name: "BTM Tech Exchange", owner: "Naveen Kumar", email: "naveen.btm@demo.in", status: "approved", type: "Used-Device Dealer", pincode: "560076" },
      { name: "Jayanagar Smart Depot", owner: "Meera Iyer", email: "meera.jayanagar@demo.in", status: "pending_approval", type: "Mobile Retailer", pincode: "560011" },
    ],
  },
];

const AGENTS_SEED = [
  { email: "agent@demo.com", name: "Rohan Verma", code: "AGT-101", city: "Gurugram", lat: 28.474, lng: 77.075, vehicle: "EV Cargo Scooter", cap: 35, status: "available", pickups: 48 },
  { email: "amit.agent@demo.in", name: "Amit Deshmukh", code: "AGT-102", city: "New Delhi", lat: 28.545, lng: 77.248, vehicle: "Compact Delivery Van", cap: 50, status: "on_route", pickups: 62 },
  { email: "sandeep.agent@demo.in", name: "Sandeep Rawat", code: "AGT-103", city: "Noida", lat: 28.568, lng: 77.322, vehicle: "EV Cargo Scooter", cap: 30, status: "available", pickups: 39 },
  { email: "prakash.agent@demo.in", name: "Prakash Gowda", code: "AGT-104", city: "Bengaluru", lat: 12.931, lng: 77.621, vehicle: "Compact Delivery Van", cap: 45, status: "on_route", pickups: 55 },
  { email: "farhan.agent@demo.in", name: "Farhan Qureshi", code: "AGT-105", city: "Gurugram", lat: 28.485, lng: 77.09, vehicle: "Heavy Appliance Van", cap: 40, status: "available", pickups: 27 },
];

const SAMPLE_MODELS: Array<{ catId: string; brand: string; model: string; baseVal: number; attrs: Record<string, unknown> }> = [
  { catId: "cat-smartphones", brand: "Apple", model: "iPhone 14 Pro", baseVal: 52000, attrs: { storage: "256GB", ram: "6GB", screen_condition: "Flawless", battery_condition: "80-89% Good", functional_status: "Fully Working", purchase_year: 2023 } },
  { catId: "cat-smartphones", brand: "Apple", model: "iPhone 13", baseVal: 32000, attrs: { storage: "128GB", ram: "4GB", screen_condition: "Minor Scratches", battery_condition: "80-89% Good", functional_status: "Fully Working", purchase_year: 2022 } },
  { catId: "cat-smartphones", brand: "Samsung", model: "Galaxy S23 Ultra", baseVal: 46000, attrs: { storage: "256GB", ram: "12GB", screen_condition: "Flawless", battery_condition: "90-100% Optimal", functional_status: "Fully Working", purchase_year: 2023 } },
  { catId: "cat-smartphones", brand: "OnePlus", model: "OnePlus 11R 5G", baseVal: 21500, attrs: { storage: "256GB", ram: "16GB", screen_condition: "Flawless", battery_condition: "90-100% Optimal", functional_status: "Fully Working", purchase_year: 2023 } },
  { catId: "cat-smartphones", brand: "Google", model: "Pixel 7 Pro", baseVal: 27000, attrs: { storage: "128GB", ram: "12GB", screen_condition: "Minor Scratches", battery_condition: "80-89% Good", functional_status: "Fully Working", purchase_year: 2022 } },
  { catId: "cat-smartphones", brand: "Xiaomi", model: "Redmi Note 12 Pro", baseVal: 11500, attrs: { storage: "128GB", ram: "8GB", screen_condition: "Flawless", battery_condition: "80-89% Good", functional_status: "Fully Working", purchase_year: 2023 } },
  { catId: "cat-laptops", brand: "Apple", model: "MacBook Air M2", baseVal: 58000, attrs: { processor: "Apple M2", ram: "8GB", storage: "256GB SSD", screen_condition: "Flawless", battery_condition: "85%+ Healthy", functional_status: "Fully Working" } },
  { catId: "cat-laptops", brand: "Dell", model: "XPS 13 9320", baseVal: 48000, attrs: { processor: "Intel Core i7 12th Gen", ram: "16GB", storage: "512GB SSD", screen_condition: "Flawless", battery_condition: "85%+ Healthy", functional_status: "Fully Working" } },
  { catId: "cat-laptops", brand: "Lenovo", model: "ThinkPad X1 Carbon", baseVal: 42000, attrs: { processor: "Intel Core i5 12th Gen", ram: "16GB", storage: "512GB SSD", screen_condition: "Minor Scratches", battery_condition: "70-84% Moderate", functional_status: "Fully Working" } },
  { catId: "cat-tablets", brand: "Apple", model: "iPad Air 5th Gen", baseVal: 31000, attrs: { storage: "256GB", display_condition: "Flawless", battery_condition: "90%+ Optimal", functional_status: "Fully Working" } },
  { catId: "cat-tablets", brand: "Samsung", model: "Galaxy Tab S8", baseVal: 26000, attrs: { storage: "128GB", display_condition: "Minor Scratches", battery_condition: "80-89% Good", functional_status: "Fully Working" } },
  { catId: "cat-tvs", brand: "Sony", model: "Bravia 55X80K 4K", baseVal: 29500, attrs: { screen_size: "55 inch", panel_condition: "Flawless", functional_status: "Fully Working" } },
  { catId: "cat-appliances", brand: "LG", model: "Frost-Free Smart Inverter 260L", baseVal: 14500, attrs: { capacity: "260L", compressor_condition: "Optimal Silent", functional_status: "Fully Working" } },
];

export async function seedDatabase(): Promise<void> {
  const { demoPassword } = getEnvConfig();
  const effectivePassword = demoPassword || "CashifyDemo#2026";
  const sharedHash = hashPassword(effectivePassword);

  await withTransaction(async (tx) => {
    // System Settings
    await tx.query(
      `INSERT INTO system_settings (key, value, description)
       VALUES ('aggregation_rules', $1::jsonb, 'Configurable thresholds for automatic batch generation and market clustering')
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(DEFAULT_AGGREGATION_SETTINGS)]
    );
    await tx.query(
      `INSERT INTO system_settings (key, value, description)
       VALUES ('commercial_model', $1::jsonb, 'Commercial settlement mode and simulated payment gateway config')
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [
        JSON.stringify({
          model: "B2B_AGGREGATION_SUPPLIER",
          settlementCycleHours: 24,
          gatewayMode: "SIMULATED_GATEWAY",
          gstInclusive: true,
        }),
      ]
    );

    // Categories + Attributes
    for (const cat of CATEGORIES_SEED) {
      await tx.query(
        `INSERT INTO categories (id, slug, name, description, icon, base_price, logistics_type, is_active, attribute_schema, pricing_rules, verification_checklist)
         VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8::jsonb,$9::jsonb,$10::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          cat.id,
          cat.slug,
          cat.name,
          cat.description,
          cat.icon,
          cat.base_price,
          cat.logistics_type,
          JSON.stringify(cat.attribute_schema),
          JSON.stringify(cat.pricing_rules),
          JSON.stringify(cat.verification_checklist),
        ]
      );
      for (let i = 0; i < cat.attribute_schema.length; i++) {
        const attr = cat.attribute_schema[i];
        await tx.query(
          `INSERT INTO category_attributes (id, category_id, attr_key, label, field_type, required, options, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)
           ON CONFLICT (category_id, attr_key) DO NOTHING`,
          [
            `${cat.id}-${attr.key}`,
            cat.id,
            attr.key,
            attr.label,
            attr.type,
            attr.required,
            JSON.stringify(attr.options),
            i + 1,
          ]
        );
      }
    }

    // Admin User
    const adminId = "usr-admin-001";
    await tx.query(
      `INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active)
       VALUES ($1, 'admin@demo.com', $2, 'Ananya Sharma', '+91 98110 00001', 'admin', TRUE)`,
      [adminId, sharedHash]
    );

    // 5 Agents
    const agentRows: Array<{ id: string; userId: string; city: string; lat: number; lng: number; name: string }> = [];
    for (let i = 0; i < AGENTS_SEED.length; i++) {
      const a = AGENTS_SEED[i];
      const uId = `usr-agent-${i + 1}`;
      const aId = `agt-${i + 1}`;
      await tx.query(
        `INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active)
         VALUES ($1,$2,$3,$4,$5,'agent',TRUE)`,
        [uId, a.email, sharedHash, a.name, `+91 98220 0010${i}`]
      );
      await tx.query(
        `INSERT INTO agents (id, user_id, employee_code, phone, vehicle_type, max_capacity, current_load, base_city, base_lat, base_lng, availability_status, completed_pickups)
         VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8,$9,$10,$11)`,
        [aId, uId, a.code, `+91 98220 0010${i}`, a.vehicle, a.cap, a.city, a.lat, a.lng, a.status, a.pickups]
      );
      agentRows.push({ id: aId, userId: uId, city: a.city, lat: a.lat, lng: a.lng, name: a.name });
    }

    // 20 Vendors across 4 geographical clusters
    const vendorRows: Array<{
      id: string;
      userId: string;
      name: string;
      status: string;
      zone: string;
      city: string;
      lat: number;
      lng: number;
      address: string;
    }> = [];

    let vCounter = 1;
    for (const hub of VENDOR_HUBS) {
      for (let j = 0; j < hub.vendors.length; j++) {
        const v = hub.vendors[j];
        const uId = `usr-vendor-${vCounter}`;
        const vId = `vnd-${vCounter}`;
        const lat = Math.round((hub.baseLat + (j - 2) * 0.0085) * 10000) / 10000;
        const lng = Math.round((hub.baseLng + (j % 2 === 0 ? 0.006 : -0.005)) * 10000) / 10000;
        const addr = `Shop ${12 + vCounter * 3}, Main Market, ${hub.zone.split(" Hub")[0]}`;

        await tx.query(
          `INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active)
           VALUES ($1,$2,$3,$4,$5,'vendor',TRUE)`,
          [uId, v.email, sharedHash, v.owner, `+91 98101 ${String(10000 + vCounter)}`]
        );

        await tx.query(
          `INSERT INTO vendors (id, user_id, vendor_code, approval_status, cluster_zone, collection_ready, rating, rejection_reason, approved_by, approved_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            vId,
            uId,
            `VND-${String(1000 + vCounter)}`,
            v.status,
            hub.zone,
            v.status === "approved" && j < 2,
            4.5 + (j % 5) * 0.1,
            v.status === "rejected" ? "Incomplete GST/Trade license proof during demo onboarding" : null,
            v.status === "approved" ? adminId : null,
            v.status === "approved" ? new Date(Date.now() - 86400000 * 25).toISOString() : null,
          ]
        );

        await tx.query(
          `INSERT INTO vendor_business_details (id, vendor_id, business_name, business_type, gst_number, address, city, state, pincode, latitude, longitude, document_name, kyc_status, preferred_slot)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'10:00 AM - 01:00 PM')`,
          [
            `vbd-${vCounter}`,
            vId,
            v.name,
            v.type,
            `07AABCU${1200 + vCounter}R1Z${vCounter % 9}`,
            addr,
            hub.city,
            hub.state,
            v.pincode,
            lat,
            lng,
            `shop-license-${vCounter}.pdf`,
            v.status === "approved" ? "verified" : v.status === "rejected" ? "rejected" : "submitted",
          ]
        );

        await tx.query(
          `INSERT INTO vendor_wallets (vendor_id, reward_points, security_deposit, accrued_interest, interest_rate, last_interest_at)
           VALUES ($1,$2,$3,$4,6.50,NOW())`,
          [vId, vCounter === 1 ? 620 : 120 + vCounter * 10, vCounter === 1 ? 50000 : 25000 + vCounter * 1000, vCounter === 1 ? 812.5 : 320 + vCounter * 12]
        );
        await tx.query(
          `INSERT INTO wallet_transactions (id,vendor_id,transaction_type,amount,points,description,reference_id)
           VALUES ($1,$2,'deposit_added',$3,0,'Demo security deposit recorded',$4)`,
          [crypto.randomUUID(), vId, vCounter === 1 ? 50000 : 25000 + vCounter * 1000, `DEP-DEMO-${vCounter}`]
        );

        vendorRows.push({
          id: vId,
          userId: uId,
          name: v.name,
          status: v.status,
          zone: hub.zone,
          city: hub.city,
          lat,
          lng,
          address: addr,
        });
        vCounter++;
      }
    }

    const approvedVendors = vendorRows.filter((v) => v.status === "approved");

    // Helper to insert a device
    let devSeq = 1;
    async function insertDevice(opts: {
      vendorId: string;
      status: string;
      batchId: string | null;
      modelIdx: number;
      daysAgo: number;
      finalVal?: number | null;
      riskLevel?: "low" | "medium" | "high";
      condition?: "like_new" | "good" | "fair" | "poor";
    }) {
      const m = SAMPLE_MODELS[opts.modelIdx % SAMPLE_MODELS.length];
      const devId = `dev-${String(devSeq).padStart(4, "0")}`;
      const devCode = `DEV-${String(10000 + devSeq)}`;
      const rawImei = m.catId === "cat-smartphones" ? `3569${String(10000000000 + devSeq)}` : `SN-${devCode}`;
      const attrs = { ...m.attrs };
      if (m.catId === "cat-smartphones") {
        (attrs as Record<string, unknown>).imei_1 = maskIdentifier(rawImei);
      }
      const createdAt = new Date(Date.now() - opts.daysAgo * 86400000).toISOString();
      const cond = opts.condition ?? (devSeq % 4 === 0 ? "like_new" : devSeq % 3 === 0 ? "fair" : "good");
      const est = Math.round((m.baseVal * (cond === "like_new" ? 1.05 : cond === "fair" ? 0.78 : 0.92)) / 50) * 50;

      await tx.query(
        `INSERT INTO devices (
          id, device_code, vendor_id, category_id, brand, model, condition,
          ownership_declared, invoice_available, estimated_value, final_value,
          status, identifier_masked, identifier_hash, identifier_encrypted,
          attributes, remarks, batch_id, fraud_risk_score, fraud_risk_level, fraud_notes, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17,$18,$19,$20,$21,$21)`,
        [
          devId,
          devCode,
          opts.vendorId,
          m.catId,
          m.brand,
          m.model,
          cond,
          devSeq % 3 !== 0,
          est,
          opts.finalVal ?? null,
          opts.status,
          maskIdentifier(rawImei),
          hashIdentifier(rawImei),
          encryptIdentifier(rawImei),
          JSON.stringify(attrs),
          "Seeded demonstration inventory record",
          opts.batchId,
          opts.riskLevel === "high" ? 72 : opts.riskLevel === "medium" ? 42 : 12,
          opts.riskLevel ?? "low",
          opts.riskLevel === "high"
            ? "High-value device without invoice (illustrative internal review flag)"
            : "Standard verification profile",
          createdAt,
        ]
      );
      devSeq++;
      return { devId, devCode, est, finalVal: opts.finalVal ?? est, catId: m.catId, condition: cond };
    }

    // Create 20 Batches + 150 Devices total:
    // 10 completed batches (7 devices each = 70 devices)
    // 5 active batches (7-8 devices each = 38 devices)
    // 5 pending batches (5-6 devices each = 27 devices)
    // + 15 unbatched devices (including 4 eligible smartphones for vendor@demo.com!) = 150 devices!

    const activeStatuses = ["assigned", "accepted", "en_route", "arrived", "verification_in_progress"] as const;

    for (let bIdx = 1; bIdx <= 20; bIdx++) {
      const isCompleted = bIdx <= 10;
      const isActive = bIdx > 10 && bIdx <= 15;
      const batchId = `bch-${String(bIdx).padStart(3, "0")}`;
      const batchCode = `BCH-2026-${String(100 + bIdx)}`;

      // Ensure vendor@demo.com (vnd-1) gets batches across completed, active, and pending!
      const v =
        bIdx === 1 || bIdx === 11 || bIdx === 16
          ? approvedVendors[0]
          : approvedVendors[bIdx % approvedVendors.length];
      const ag = agentRows[bIdx % agentRows.length];
      const catId =
        bIdx % 7 === 0
          ? "cat-laptops"
          : bIdx % 9 === 0
            ? "cat-tablets"
            : bIdx % 13 === 0
              ? "cat-tvs"
              : bIdx % 17 === 0
                ? "cat-appliances"
                : "cat-smartphones";

      const modelChoices = SAMPLE_MODELS.map((m, idx) => ({ m, idx })).filter((x) => x.m.catId === catId);
      const devCount = isCompleted ? 7 : isActive ? (bIdx % 2 === 0 ? 8 : 7) : bIdx <= 17 ? 6 : 5;
      const daysAgo = isCompleted ? 26 - bIdx * 2 : isActive ? 2 : 1;

      const batchStatus = isCompleted
        ? bIdx === 4
          ? "partially_collected"
          : "completed"
        : isActive
          ? activeStatuses[bIdx - 11]
          : "pending";

      await tx.query(
        `INSERT INTO batches (
          id, batch_code, category_id, cluster_zone, status, total_devices,
          accepted_devices, rejected_devices, estimated_value, verified_value,
          collection_address, collection_lat, collection_lng, preferred_date, preferred_slot,
          assigned_agent_id, creation_mode, notes, created_by, scheduled_at, completed_at, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,0,0,0,0,$7,$8,$9,$10,'10:00 AM - 01:00 PM',$11,$12,$13,$14,$15,$16,$17,$17)`,
        [
          batchId,
          batchCode,
          catId,
          v.zone,
          batchStatus,
          devCount,
          `${v.name}, ${v.address}, ${v.city}`,
          v.lat,
          v.lng,
          new Date(Date.now() - (daysAgo - 1) * 86400000).toISOString().slice(0, 10),
          isCompleted || isActive ? ag.id : null,
          bIdx % 3 === 0 ? "clustered" : bIdx % 2 === 0 ? "manual" : "automatic",
          isCompleted ? "Completed bulk collection batch (seeded demo record)" : "Scheduled bulk collection batch",
          adminId,
          isCompleted || isActive ? new Date(Date.now() - daysAgo * 86400000).toISOString() : null,
          isCompleted ? new Date(Date.now() - Math.max(0, daysAgo - 1) * 86400000).toISOString() : null,
          new Date(Date.now() - daysAgo * 86400000).toISOString(),
        ]
      );

      let estSum = 0;
      let verSum = 0;
      let accCount = 0;
      let rejCount = 0;
      const settledDevices: Array<{ devId: string; devCode: string; amount: number }> = [];

      for (let k = 0; k < devCount; k++) {
        const chosenModel = modelChoices[(bIdx + k) % modelChoices.length].idx;
        const isRejectedInCompleted = isCompleted && ((bIdx === 4 && k >= 5) || (bIdx === 7 && k === 6));
        const devStatus = isCompleted
          ? isRejectedInCompleted
            ? "rejected"
            : bIdx <= 7
              ? "settled"
              : "collected"
          : isActive
            ? batchStatus === "verification_in_progress" || batchStatus === "arrived"
              ? "under_inspection"
              : "assigned_for_pickup"
            : "batch_locked";

        const created = await insertDevice({
          vendorId: v.id,
          status: devStatus,
          batchId,
          modelIdx: chosenModel,
          daysAgo: daysAgo + 1,
          finalVal: isCompleted ? (isRejectedInCompleted ? 0 : null) : null,
          riskLevel: isRejectedInCompleted ? "high" : k === 0 && bIdx === 12 ? "medium" : "low",
        });

        const finalVal = isCompleted
          ? isRejectedInCompleted
            ? 0
            : Math.round((created.est * 0.96) / 50) * 50
          : null;
        if (isCompleted && finalVal !== null) {
          await tx.query("UPDATE devices SET final_value = $1 WHERE id = $2", [finalVal, created.devId]);
        }

        estSum += created.est;
        if (isCompleted) {
          if (isRejectedInCompleted) {
            rejCount++;
          } else {
            accCount++;
            verSum += finalVal ?? created.est;
            settledDevices.push({ devId: created.devId, devCode: created.devCode, amount: finalVal ?? created.est });
          }
        }

        const itemStatus = isCompleted ? (isRejectedInCompleted ? "rejected" : "collected") : "locked";
        await tx.query(
          `INSERT INTO batch_items (id, batch_id, device_id, vendor_id, item_status, sequence_order)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [crypto.randomUUID(), batchId, created.devId, v.id, itemStatus, k + 1]
        );

        if (isCompleted) {
          await tx.query(
            `INSERT INTO verification_records (
              id, device_id, batch_id, agent_id, verified_by_role, declared_condition, actual_condition,
              screen_ok, battery_ok, functional_ok, identifier_verified, ownership_verified,
              risk_status, decision, final_valuation, discrepancy_notes, rejection_reason
            ) VALUES ($1,$2,$3,$4,'agent',$5,$6,$7,TRUE,$8,TRUE,TRUE,$9,$10,$11,$12,$13)`,
            [
              crypto.randomUUID(),
              created.devId,
              batchId,
              ag.id,
              created.condition,
              isRejectedInCompleted ? "poor" : created.condition,
              !isRejectedInCompleted,
              !isRejectedInCompleted,
              isRejectedInCompleted ? "flagged" : "clear",
              isRejectedInCompleted ? "rejected" : "accepted",
              finalVal ?? created.est,
              isRejectedInCompleted ? "Screen display line & chassis bend detected on site" : "Verified matches declaration",
              isRejectedInCompleted ? "Display defect & severe chassis damage" : null,
            ]
          );
        }
      }

      await tx.query(
        `UPDATE batches
         SET estimated_value = $1, verified_value = $2, accepted_devices = $3, rejected_devices = $4
         WHERE id = $5`,
        [estSum, verSum, accCount, rejCount, batchId]
      );

      if (isCompleted || isActive) {
        const assignStatus = isCompleted
          ? batchStatus === "partially_collected"
            ? "Partially Collected"
            : "Completed"
          : batchStatus === "assigned"
            ? "Assigned"
            : batchStatus === "accepted"
              ? "Accepted"
              : batchStatus === "en_route"
                ? "En Route"
                : batchStatus === "arrived"
                  ? "Arrived"
                  : "Verification In Progress";

        await tx.query(
          `INSERT INTO collection_assignments (
            id, batch_id, agent_id, status, route_sequence, estimated_distance_km,
            estimated_duration_min, pickup_cost_estimate, scheduled_date, started_at, arrived_at, completed_at
          ) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12)`,
          [
            crypto.randomUUID(),
            batchId,
            ag.id,
            assignStatus,
            JSON.stringify([
              {
                vendorId: v.id,
                vendorName: v.name,
                address: v.address,
                lat: v.lat,
                lng: v.lng,
                deviceCount: devCount,
                distanceFromPrevKm: 3.4,
                sequenceOrder: 1,
              },
            ]),
            3.4 + (bIdx % 4) * 1.2,
            28 + devCount * 3,
            210 + devCount * 15,
            new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 10),
            isCompleted || ["en_route", "arrived", "verification_in_progress"].includes(batchStatus)
              ? new Date(Date.now() - daysAgo * 86400000).toISOString()
              : null,
            isCompleted || ["arrived", "verification_in_progress"].includes(batchStatus)
              ? new Date(Date.now() - daysAgo * 86400000 + 1800000).toISOString()
              : null,
            isCompleted ? new Date(Date.now() - Math.max(0, daysAgo - 1) * 86400000).toISOString() : null,
          ]
        );
      }

      if (isCompleted && settledDevices.length > 0) {
        const stlId = `stl-${String(bIdx).padStart(3, "0")}`;
        const stlCode = `STL-2026-${String(200 + bIdx)}`;
        const stlStatus =
          bIdx <= 6 ? "completed" : bIdx === 7 ? "processing" : bIdx === 8 ? "pending" : bIdx === 9 ? "on_hold" : "disputed";
        const txRef = `SIM-TXN-SEED-${String(bIdx).padStart(4, "0")}`;

        await tx.query(
          `INSERT INTO settlements (
            id, settlement_code, vendor_id, batch_id, estimated_value, final_verified_value,
            accepted_count, rejected_count, settlement_amount, status, transaction_ref,
            idempotency_key, gateway_mode, approved_by, approved_at, settled_at, dispute_reason, notes, created_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'SIMULATED_GATEWAY',$13,$14,$15,$16,$17,$18)`,
          [
            stlId,
            stlCode,
            v.id,
            batchId,
            estSum,
            verSum,
            accCount,
            rejCount,
            verSum,
            stlStatus,
            txRef,
            `seed-stl:${v.id}:${batchId}`,
            stlStatus === "completed" ? adminId : null,
            stlStatus === "completed" ? new Date(Date.now() - Math.max(0, daysAgo - 1) * 86400000).toISOString() : null,
            stlStatus === "completed" ? new Date(Date.now() - Math.max(0, daysAgo - 1) * 86400000).toISOString() : null,
            stlStatus === "disputed" ? "Vendor requested re-check of 1 graded screen deduction" : null,
            "Simulated settlement ledger entry (demo mode — no real funds transferred)",
            new Date(Date.now() - Math.max(0, daysAgo - 1) * 86400000).toISOString(),
          ]
        );

        for (const sd of settledDevices) {
          await tx.query(
            `INSERT INTO settlement_items (id, settlement_id, device_id, device_code, agreed_amount, item_status)
             VALUES ($1,$2,$3,$4,$5,'included')`,
            [crypto.randomUUID(), stlId, sd.devId, sd.devCode, sd.amount]
          );
        }
      }
    }

    // Add remaining 15 unbatched devices (devSeq currently at 136 -> 150)
    // First 4 belong to vendor@demo.com (vnd-1) as 'eligible' smartphones (1 shy of default threshold 5!)
    for (let i = 0; i < 4; i++) {
      await insertDevice({
        vendorId: approvedVendors[0].id,
        status: "eligible",
        batchId: null,
        modelIdx: i,
        daysAgo: 1,
      });
    }
    // 1 draft & 1 pending_validation for vendor@demo.com
    await insertDevice({ vendorId: approvedVendors[0].id, status: "draft", batchId: null, modelIdx: 4, daysAgo: 0 });
    await insertDevice({ vendorId: approvedVendors[0].id, status: "pending_validation", batchId: null, modelIdx: 6, daysAgo: 1 });
    await insertDevice({ vendorId: approvedVendors[0].id, status: "ineligible", batchId: null, modelIdx: 5, daysAgo: 2, condition: "poor" });

    // Remaining 8 unbatched devices across other approved vendors
    const extraStatuses = ["eligible", "eligible", "eligible", "eligible", "pending_validation", "eligible", "draft", "eligible"];
    for (let i = 0; i < 8; i++) {
      const targetVendor = approvedVendors[(i + 1) % approvedVendors.length];
      await insertDevice({
        vendorId: targetVendor.id,
        status: extraStatuses[i],
        batchId: null,
        modelIdx: (i + 2) % SAMPLE_MODELS.length,
        daysAgo: i % 3,
      });
    }

    // Update current_load on agents for active batches
    await tx.query(`
      UPDATE agents a
      SET current_load = COALESCE((
        SELECT SUM(b.total_devices)
        FROM batches b
        WHERE b.assigned_agent_id = a.id
          AND b.status IN ('assigned', 'accepted', 'en_route', 'arrived', 'verification_in_progress')
      ), 0)
    `);

    // Seed illustrative collection_events & notifications
    const demoEvents = [
      { type: "VendorApproved", aggType: "vendor", aggId: "vnd-1", payload: { vendorCode: "VND-1001", businessName: "Apex Mobile Mart" } },
      { type: "BatchThresholdReached", aggType: "vendor", aggId: "vnd-1", payload: { eligibleCount: 7, category: "Smartphones" } },
      { type: "BatchCreated", aggType: "batch", aggId: "bch-011", payload: { batchCode: "BCH-2026-111", mode: "automatic", totalDevices: 7 } },
      { type: "AgentAssigned", aggType: "batch", aggId: "bch-011", payload: { batchCode: "BCH-2026-111", agentCode: "AGT-102" } },
      { type: "BatchCompleted", aggType: "batch", aggId: "bch-001", payload: { batchCode: "BCH-2026-101", acceptedCount: 7 } },
      { type: "SettlementApproved", aggType: "settlement", aggId: "stl-001", payload: { settlementCode: "STL-2026-201", gatewayMode: "SIMULATED_GATEWAY" } },
    ];
    for (let i = 0; i < demoEvents.length; i++) {
      const e = demoEvents[i];
      await tx.query(
        `INSERT INTO collection_events (id, event_id, event_type, aggregate_type, aggregate_id, payload, status, attempts, idempotency_key, processed_at, created_at)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,'processed',1,$7,NOW(),$8)`,
        [
          crypto.randomUUID(),
          `EVT-SEED-00${i + 1}`,
          e.type,
          e.aggType,
          e.aggId,
          JSON.stringify(e.payload),
          `seed-evt-${i + 1}`,
          new Date(Date.now() - (6 - i) * 3600000).toISOString(),
        ]
      );
    }

    // Notifications for demo accounts
    await tx.query(
      `INSERT INTO notifications (id, user_id, title, message, type, link)
       VALUES
        ($1, 'usr-vendor-1', '1 Device Away From Auto-Batch', 'You have 4 eligible smartphones in Gurugram MG Road Hub. Add 1 more eligible device to trigger automatic batch generation.', 'info', '/vendor/add-device'),
        ($2, 'usr-vendor-1', 'Active Collection En Route', 'Batch BCH-2026-111 is assigned and scheduled for pickup.', 'success', '/vendor/tracking'),
        ($3, 'usr-agent-1', 'Assigned Bulk Pickups Ready', 'You have assigned collection batches ready in your route queue.', 'info', '/agent/collections'),
        ($4, $5, '2 Vendors Awaiting KYC Approval', 'Review pending onboarding requests in Vendor Management.', 'warning', '/admin/vendors')`,
      [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID(), adminId]
    );

    // Seed wallet reward catalog
    await tx.query(
      `INSERT INTO reward_catalog (id,name,partner_name,reward_type,points_required,benefit_value,terms,is_active)
       VALUES
        ('reward-tally','Tally Prime Software Coupon','Tally Solutions','software_coupon',500,500,'Demo coupon for Tally partner software credit.',TRUE),
        ('reward-cashify','Cashify Collection Boost','Cashify VendorHub','collection_credit',1000,1000,'Demo credit for future collection-related charges.',TRUE),
        ('reward-supply','Bulk Supply Cashback Voucher','Cashify Market','cashback_voucher',1500,1500,'Illustrative cashback voucher for high-volume vendors.',TRUE)
       ON CONFLICT (id) DO NOTHING`
    );
  });
}

export async function resetAndReseedDatabase(): Promise<void> {
  await execRaw(`
    TRUNCATE TABLE
      reward_redemptions,
      wallet_transactions,
      reward_catalog,
      vendor_wallets,
      audit_logs,
      notifications,
      settlement_items,
      settlements,
      verification_records,
      collection_events,
      collection_assignments,
      batch_items,
      batches,
      device_images,
      devices,
      category_attributes,
      categories,
      agents,
      vendor_business_details,
      vendors,
      users,
      system_settings
    RESTART IDENTITY CASCADE;
  `);
  await seedDatabase();
}
