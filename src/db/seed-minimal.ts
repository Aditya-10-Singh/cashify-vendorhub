import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { getEnvConfig, loadLocalEnvOnce } from "@/lib/env";
import { hashPassword, generateVerificationCode } from "@/lib/security";

function hashPasswordLocal(password: string) {
  return hashPassword(password);
}

export async function seedMinimalDatabase() {
  loadLocalEnvOnce();
  const dir = path.resolve(process.cwd(), process.env.PGLITE_DATA_DIR || "./data/pglite");
  fs.mkdirSync(dir, { recursive: true });
  const pg = new PGlite(dir);
  await pg.waitReady;

  const migration = fs.readFileSync(path.resolve(process.cwd(), "src/db/migrations/001_initial.sql"), "utf8");
  await pg.exec(migration);
  await pg.exec(`TRUNCATE TABLE reward_redemptions, wallet_transactions, reward_catalog, vendor_wallets, audit_logs, notifications, settlement_items, settlements, verification_records, collection_events, collection_assignments, batch_items, batches, device_images, devices, category_attributes, categories, agents, vendor_business_details, vendors, users, system_settings RESTART IDENTITY CASCADE;`);

  const { demoPassword } = getEnvConfig();
  const password = demoPassword || "CashifyDemo#2026";
  const sharedHash = hashPasswordLocal(password);

  await pg.query(`INSERT INTO users (id,email,password_hash,full_name,phone,role,is_active) VALUES ('usr-admin-001','admin@demo.com',$1,'Ananya Sharma','+91 98110 00001','admin',TRUE)`, [sharedHash]);

  const agents = [
    ["agt-1","usr-agent-1","Rohan Verma","agent@demo.com","EMP-101","Gurugram",28.4595,77.0266,"available",30],
    ["agt-2","usr-agent-2","Neha Kapoor","agent2@demo.com","EMP-102","South Delhi",28.5244,77.2066,"available",26],
    ["agt-3","usr-agent-3","Arjun Mehta","agent3@demo.com","EMP-103","Noida",28.5355,77.3910,"available",28],
    ["agt-4","usr-agent-4","Priya Singh","agent4@demo.com","EMP-104","Gurugram",28.4089,77.0446,"on_route",24],
    ["agt-5","usr-agent-5","Vikram Rao","agent5@demo.com","EMP-105","West Delhi",28.6660,77.1000,"available",22],
  ] as const;
  for (const [id,userId,name,email,code,city,lat,lng,status,capacity] of agents) {
    await pg.query(`INSERT INTO users (id,email,password_hash,full_name,phone,role,is_active) VALUES ($1,$2,$3,$4,'+91 98220 00100','agent',TRUE)`, [userId,email,sharedHash,name]);
    await pg.query(`INSERT INTO agents (id,user_id,employee_code,phone,vehicle_type,max_capacity,current_load,base_city,base_lat,base_lng,availability_status,rating,completed_pickups) VALUES ($1,$2,$3,'+91 98220 00100','Cargo Van',$4,0,$5,$6,$7,$8,4.85,18)`, [id,userId,code,capacity,city,lat,lng,status]);
  }

  await pg.exec(`INSERT INTO categories (id,slug,name,description,icon,base_price,logistics_type,is_active,attribute_schema,pricing_rules,verification_checklist)
    VALUES
    ('cat-smartphones','smartphones','Smartphones','Used and refurbished mobile devices','smartphone',18000,'standard_parcel',TRUE,'[]','{}','[]'),
    ('cat-laptops','laptops','Laptops','Business and consumer laptops','laptop',34000,'fragile_box',TRUE,'[]','{}','[]'),
    ('cat-tablets','tablets','Tablets','Android and iPad tablets','tablet',22000,'fragile_box',TRUE,'[]','{}','[]'),
    ('cat-tvs','tvs','Televisions','Consumer televisions','tv',29500,'heavy_appliance_van',TRUE,'[]','{}','[]'),
    ('cat-appliances','appliances','Appliances','Large appliances','appliance',14500,'heavy_appliance_van',TRUE,'[]','{}','[]')
    ON CONFLICT (id) DO NOTHING;`);

  const hubs = ["Gurugram MG Road","South Delhi Lajpat","Noida Sector 18","West Delhi Karol Bagh"];
  const vendorNames = ["Apex Mobile Mart","Metro Gadget Hub","SmartZone Retail","Digital World","NextGen Mobiles","Prime Electronics","CellPoint","TechBazaar","PocketPhones","Urban Gadget","Gadget Junction","Mobile Corner","Future Tech","Circuit City","The Device Store","Electro Plaza","Pixel World","Connect Mobiles","Nova Electronics","Retail Smart"];

  for (let i = 1; i <= 20; i++) {
    const userId = `usr-vendor-${i}`;
    const vendorId = `vnd-${i}`;
    const email = i === 1 ? "vendor@demo.com" : `vendor${i}@demo.com`;
    const status = i <= 17 ? "approved" : i === 18 ? "pending_approval" : i === 19 ? "rejected" : "suspended";
    const hubIndex = (i - 1) % hubs.length;
    const lat = 28.45 + hubIndex * 0.05 + (i % 5) * 0.008;
    const lng = 77.02 + hubIndex * 0.08 + (i % 3) * 0.006;
    await pg.query(`INSERT INTO users (id,email,password_hash,full_name,phone,role,is_active) VALUES ($1,$2,$3,$4,'+91 98101 10000','vendor',TRUE)`, [userId,email,sharedHash,`${vendorNames[i-1]} Owner`]);
    await pg.query(`INSERT INTO vendors (id,user_id,vendor_code,approval_status,cluster_zone,collection_ready,rating) VALUES ($1,$2,$3,$4,$5,$6,4.80)`, [vendorId,userId,`VND-${1000+i}`,status,hubs[hubIndex],i <= 4]);
    await pg.query(`INSERT INTO vendor_business_details (id,vendor_id,business_name,business_type,address,city,pincode,latitude,longitude,kyc_status) VALUES ($1,$2,$3,'Mobile Retailer',$4,$5,'122001',$6,$7,'verified')`, [`vbd-${i}`,vendorId,vendorNames[i-1],`Shop ${i}, Main Market, ${hubs[hubIndex]}`,hubIndex === 0 ? "Gurugram" : hubIndex === 1 ? "New Delhi" : hubIndex === 2 ? "Noida" : "New Delhi",lat,lng]);
  }

  const models = ["iPhone 14","Galaxy S23","OnePlus 11","Xiaomi 13","Nothing Phone 2"];
  const categories = ["cat-smartphones","cat-laptops","cat-tablets","cat-tvs","cat-appliances"];
  for (let i = 1; i <= 150; i++) {
    const vendorIndex = ((i - 1) % 20) + 1;
    const vendorId = `vnd-${vendorIndex}`;
    const cat = i <= 100 ? categories[0] : categories[(i % 4) + 1];
    let status = i <= 132 ? "eligible" : i <= 140 ? "ineligible" : i <= 145 ? "accepted" : i <= 148 ? "rejected" : "settled";
    if (i <= 4 && vendorIndex === 1) status = "eligible";
    const brand = cat === "cat-smartphones" ? ["Apple","Samsung","OnePlus","Xiaomi","Nothing"][i % 5] : cat === "cat-laptops" ? "Dell" : cat === "cat-tablets" ? "Apple" : cat === "cat-tvs" ? "Sony" : "LG";
    const model = cat === "cat-smartphones" ? models[i % models.length] : cat === "cat-laptops" ? "XPS 13" : cat === "cat-tablets" ? "iPad Air" : cat === "cat-tvs" ? "Bravia 55" : "Frost-Free 260L";
    const estimated = cat === "cat-smartphones" ? 18000 + (i % 12) * 1200 : cat === "cat-laptops" ? 42000 : cat === "cat-tablets" ? 26000 : cat === "cat-tvs" ? 29000 : 14500;
    const imei = cat === "cat-smartphones" ? `35${String(i).padStart(13,"0")}` : null;
    await pg.query(`INSERT INTO devices (id,device_code,vendor_id,category_id,brand,model,condition,ownership_declared,invoice_available,estimated_value,status,identifier_masked,identifier_hash,identifier_encrypted,verification_code,attributes,fraud_risk_level)
      VALUES ($1,$2,$3,$4,$5,$6,'good',TRUE,TRUE,$7,$8,$9,$10,NULL,$11,$12,'low')`, [`dev-${i}`,`DEV-${String(i).padStart(4,"0")}`,vendorId,cat,brand,model,estimated,status,imei ? `••••••••••${imei.slice(-4)}` : null,imei ? crypto.createHash("sha256").update(imei).digest("hex") : null,imei ? generateVerificationCode(imei) : null,JSON.stringify({ imei_1: imei, storage: "128GB", functional_status: "Fully Working" })]);
  }

  await pg.exec(`INSERT INTO system_settings (key,value,description) VALUES
    ('aggregation_rules','{"minDevicesPerBatch":5,"maxDevicesPerBatch":30,"minEstimatedValue":25000,"maxCollectionRadiusKm":15,"preferredDays":["Mon","Tue","Wed","Thu","Fri","Sat"],"pickupSlots":["10:00 AM - 01:00 PM","01:00 PM - 04:00 PM","04:00 PM - 07:00 PM"]}','Aggregation settings'),
    ('commercial_model','{"model":"B2B_AGGREGATION_SUPPLIER","gatewayMode":"SIMULATED_GATEWAY"}','Commercial settlement model')
    ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value,updated_at=NOW();`);

  for (let i = 1; i <= 20; i++) {
    const status = i <= 10 ? "completed" : i <= 15 ? (i % 2 ? "assigned" : "en_route") : "pending";
    const vendorId = `vnd-${((i - 1) % 20) + 1}`;
    const agentId = i <= 15 ? `agt-${((i - 1) % 5) + 1}` : null;
    await pg.query(`INSERT INTO batches (id,batch_code,category_id,cluster_zone,status,total_devices,accepted_devices,rejected_devices,estimated_value,verified_value,collection_address,collection_lat,collection_lng,preferred_slot,assigned_agent_id,creation_mode,scheduled_at,completed_at)
      VALUES ($1,$2,'cat-smartphones',$3,$4,5,$5,$6,$7,$8,'Main Market, Gurugram',28.4595,77.0266,'10:00 AM - 01:00 PM',$9,'automatic',NOW(),$10)`, [`batch-${i}`,`BCH-2026-${String(100+i)}`,hubs[(i-1)%4],status,i <= 10 ? 4 : 0,i <= 10 ? 1 : 0,90000,i <= 10 ? 82000 : 0,agentId,i <= 10 ? new Date().toISOString() : null]);
  }

  for (let i = 1; i <= 20; i++) {
    const vendorId = `vnd-${i}`;
    await pg.query(`INSERT INTO vendor_wallets (vendor_id,reward_points,security_deposit,accrued_interest,interest_rate,last_interest_at) VALUES ($1,$2,$3,$4,6.50,NOW())`, [vendorId,i === 1 ? 620 : 120 + i * 10, i === 1 ? 50000 : 25000 + i * 1000, i === 1 ? 812.5 : 320 + i * 12]);
    await pg.query(`INSERT INTO wallet_transactions (id,vendor_id,transaction_type,amount,points,description,reference_id) VALUES ($1,$2,'deposit_added',$3,0,'Demo security deposit recorded',$4)`, [crypto.randomUUID(),vendorId,i === 1 ? 50000 : 25000 + i * 1000,`DEP-DEMO-${i}`]);
  }

  await pg.exec(`INSERT INTO reward_catalog (id,name,partner_name,reward_type,points_required,benefit_value,terms,is_active) VALUES
    ('reward-tally','Tally Prime Software Coupon','Tally Solutions','software_coupon',500,500,'Demo coupon for Tally partner software credit.',TRUE),
    ('reward-cashify','Cashify Collection Boost','Cashify VendorHub','collection_credit',1000,1000,'Demo credit for future collection-related charges.',TRUE),
    ('reward-supply','Bulk Supply Cashback Voucher','Cashify Market','cashback_voucher',1500,1500,'Illustrative cashback voucher for high-volume vendors.',TRUE);`);

  console.log("[VendorHub] Seeded 20 vendors, 5 agents, 150 devices, 20 batches.");
  await pg.close();
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("/src/db/seed-minimal.ts")) {
  seedMinimalDatabase().catch((err) => {
    console.error("[VendorHub] Minimal seed failed:", err);
    process.exit(1);
  });
}
