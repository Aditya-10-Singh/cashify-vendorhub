import assert from "node:assert/strict";
import { loadLocalEnvOnce } from "../src/lib/env";

loadLocalEnvOnce();

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "CashifyDemo#2026";

async function req(
  path: string,
  opts: RequestInit & { cookie?: string } = {}
): Promise<{ status: number; json: any; text: string; setCookie: string }> {
  const headers = new Headers(opts.headers);
  if (opts.cookie) headers.set("cookie", opts.cookie);
  if (opts.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const res = await fetch(`${BASE_URL}${path}`, { ...opts, headers });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    // CSV or HTML
  }
  const rawSetCookie = res.headers.get("set-cookie") || "";
  const cookiePart = rawSetCookie ? rawSetCookie.split(";")[0] : "";
  return { status: res.status, json, text, setCookie: cookiePart };
}

async function login(email: string, password = DEMO_PASSWORD): Promise<string> {
  const res = await req("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}: ${res.text}`);
  assert.ok(res.setCookie.includes("vendorhub_session="), "Session cookie missing");
  return res.setCookie;
}

async function main() {
  console.log(`[E2E] Testing Cashify VendorHub at ${BASE_URL}`);

  // 1. Unauthenticated & RBAC Checks
  const unauth = await req("/api/v1/inventory");
  assert.equal(unauth.status, 401, "Expected 401 for unauthenticated inventory request");

  const vendorCookie = await login("vendor@demo.com");
  const agentCookie = await login("agent@demo.com");
  const adminCookie = await login("admin@demo.com");

  const vendorAgentsDenied = await req("/api/v1/agents", { cookie: vendorCookie });
  assert.equal(vendorAgentsDenied.status, 403, "Vendor must not access /api/v1/agents");

  const vendorCrossDenied = await req("/api/v1/vendors/vnd-2", { cookie: vendorCookie });
  assert.equal(vendorCrossDenied.status, 403, "Vendor must not access another vendor profile");

  const agentApprovalDenied = await req("/api/v1/vendors/vnd-1/approval", {
    method: "PATCH",
    cookie: agentCookie,
    body: JSON.stringify({ action: "approve" }),
  });
  assert.equal(agentApprovalDenied.status, 403, "Agent must not approve vendors");
  console.log("[E2E] 1/6 RBAC & Auth isolation passed.");

  // 2. Vendor Registration + Pending Approval Block + Admin Approval
  const uniqueEmail = `e2e.vendor.${Date.now()}@demo.in`;
  const regRes = await req("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({
      fullName: "E2E Store Owner",
      phone: "+91 99999 88888",
      email: uniqueEmail,
      password: DEMO_PASSWORD,
      businessName: "E2E Telecom Mart",
      address: "Plot 12, Sector 29",
      city: "Gurugram",
      pincode: "122001",
      latitude: 28.478,
      longitude: 77.079,
    }),
  });
  assert.equal(regRes.status, 201, `Vendor registration failed: ${regRes.text}`);
  const newVendorId = regRes.json.user.vendorId;
  const newVendorCookie = regRes.setCookie;

  const blockedSubmit = await req("/api/v1/inventory/devices", {
    method: "POST",
    cookie: newVendorCookie,
    body: JSON.stringify({
      categoryId: "cat-smartphones",
      brand: "Apple",
      model: "iPhone 13",
      condition: "good",
      ownershipDeclared: true,
      attributes: { imei_1: `35990000${Date.now().toString().slice(-7)}` },
    }),
  });
  assert.equal(blockedSubmit.status, 403, "Pending vendor must not submit eligible devices");

  const approveRes = await req(`/api/v1/vendors/${newVendorId}/approval`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ action: "approve" }),
  });
  assert.equal(approveRes.status, 200, "Admin approval failed");
  assert.equal(approveRes.json.vendor.approvalStatus, "approved");
  console.log("[E2E] 2/6 Onboarding & Admin approval passed.");

  // 3. Duplicate IMEI Prevention + Auto-Batch Generation (vendor@demo.com has 4 eligible smartphones)
  const testImei = `35888800${Date.now().toString().slice(-7)}`;
  const addRes = await req("/api/v1/inventory/devices", {
    method: "POST",
    cookie: vendorCookie,
    body: JSON.stringify({
      categoryId: "cat-smartphones",
      brand: "Samsung",
      model: "Galaxy S23 Ultra",
      condition: "like_new",
      ownershipDeclared: true,
      invoiceAvailable: true,
      attributes: {
        storage: "256GB",
        screen_condition: "Flawless",
        battery_condition: "90-100% Optimal",
        functional_status: "Fully Working",
        purchase_year: 2023,
        imei_1: testImei,
      },
    }),
  });
  assert.equal(addRes.status, 201, `Device creation failed: ${addRes.text}`);
  assert.ok(addRes.json.autoBatch?.createdBatchId, "5th eligible smartphone must trigger auto-batch creation");
  const autoBatchId = addRes.json.autoBatch.createdBatchId as string;
  const createdDeviceId = addRes.json.device.id as string;

  // Duplicate IMEI rejection
  const dupRes = await req("/api/v1/inventory/devices", {
    method: "POST",
    cookie: vendorCookie,
    body: JSON.stringify({
      categoryId: "cat-smartphones",
      brand: "Samsung",
      model: "Galaxy S23 Ultra",
      condition: "good",
      ownershipDeclared: true,
      attributes: { imei_1: testImei },
    }),
  });
  assert.equal(dupRes.status, 409, "Duplicate IMEI must be rejected with 409 Conflict");

  // Locked device edit block
  const lockEditRes = await req(`/api/v1/inventory/devices/${createdDeviceId}`, {
    method: "PATCH",
    cookie: vendorCookie,
    body: JSON.stringify({ remarks: "Attempt tamper after lock" }),
  });
  assert.equal(lockEditRes.status, 409, "Vendor must not edit batch-locked device");
  console.log("[E2E] 3/6 Duplicate IMEI check, lock guard & auto-batch generation passed.");

  // 4. Assign Agent -> Start -> Arrive -> Partial Verify (1 reject, 4 accept) -> Complete -> Settlement
  const agentsList = await req("/api/v1/agents", { cookie: adminCookie });
  const demoAgent = agentsList.json.agents.find((a: any) => a.email === "agent@demo.com");
  assert.ok(demoAgent, "agent@demo.com not found");

  const assignRes = await req(`/api/v1/batches/${autoBatchId}/assign`, {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({ agentId: demoAgent.id }),
  });
  assert.equal(assignRes.status, 200, `Agent assignment failed: ${assignRes.text}`);

  const startRes = await req(`/api/v1/collections/${autoBatchId}/start`, {
    method: "POST",
    cookie: agentCookie,
    body: JSON.stringify({}),
  });
  assert.equal(startRes.status, 200, "Agent start failed");

  const arriveRes = await req(`/api/v1/collections/${autoBatchId}/arrive`, {
    method: "POST",
    cookie: agentCookie,
    body: JSON.stringify({}),
  });
  assert.equal(arriveRes.status, 200, "Agent arrive failed");

  const batchDetail = await req(`/api/v1/batches/${autoBatchId}`, { cookie: agentCookie });
  assert.equal(batchDetail.status, 200);
  const items = batchDetail.json.items as Array<any>;
  assert.ok(items.length >= 5, "Expected at least 5 items in auto-generated batch");

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const rejectFirst = i === 0;
    const vRes = await req(`/api/v1/collections/${autoBatchId}/verify`, {
      method: "POST",
      cookie: agentCookie,
      body: JSON.stringify({
        deviceId: it.device_id,
        actualCondition: rejectFirst ? "poor" : it.condition,
        screenOk: !rejectFirst,
        batteryOk: true,
        functionalOk: !rejectFirst,
        identifierVerified: true,
        ownershipVerified: true,
        riskStatus: rejectFirst ? "flagged" : "clear",
        decision: rejectFirst ? "rejected" : "accepted",
        finalValuation: rejectFirst ? 0 : it.estimated_value,
        rejectionReason: rejectFirst ? "Cracked OLED panel found on physical check" : undefined,
      }),
    });
    assert.equal(vRes.status, 200, `Verification failed for item ${i}: ${vRes.text}`);
  }

  const completeRes = await req(`/api/v1/collections/${autoBatchId}/complete`, {
    method: "POST",
    cookie: agentCookie,
    body: JSON.stringify({
      outcome: "partially_collected",
      notes: "4 accepted, 1 rejected on-site",
    }),
  });
  assert.equal(completeRes.status, 200, `Complete batch failed: ${completeRes.text}`);
  assert.equal(completeRes.json.result.status, "partially_collected");
  assert.equal(completeRes.json.result.settlementsCreated, 1);
  console.log("[E2E] 4/6 Agent collection & partial batch completion passed.");

  // 5. Settlement Approval + Duplicate Payout Prevention
  const stlList = await req("/api/v1/settlements?status=pending", { cookie: adminCookie });
  const targetStl = stlList.json.settlements.find((s: any) => s.batch_id === autoBatchId);
  assert.ok(targetStl, "Pending settlement for completed batch not found");

  const stlApprove = await req(`/api/v1/settlements/${targetStl.id}/approve`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ action: "approve" }),
  });
  assert.equal(stlApprove.status, 200);
  assert.equal(stlApprove.json.result.status, "completed");

  const stlDup = await req(`/api/v1/settlements/${targetStl.id}/approve`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({ action: "approve" }),
  });
  assert.equal(stlDup.status, 200);
  assert.equal(stlDup.json.result.duplicatePrevented, true, "Duplicate settlement approval must be prevented");
  console.log("[E2E] 5/6 Settlement approval & idempotency guard passed.");

  // 6. Analytics, Event Outbox, CSV Exports & Demo Reset
  const analytics = await req("/api/v1/analytics/overview?range=90d", { cookie: adminCookie });
  assert.equal(analytics.status, 200);
  assert.ok(analytics.json.kpis.totalDevicesRegistered >= 150);

  const csvRes = await req("/api/v1/exports/settlements", { cookie: adminCookie });
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.text.includes("settlement_code"));

  const eventsRes = await req("/api/v1/events", { cookie: adminCookie });
  assert.equal(eventsRes.status, 200);
  assert.ok(eventsRes.json.events.some((e: any) => e.event_type === "SettlementApproved"));

  const resetRes = await req("/api/v1/demo/reset", { method: "POST", cookie: adminCookie });
  assert.equal(resetRes.status, 200, `Demo reset failed: ${resetRes.text}`);
  console.log("[E2E] 6/6 Analytics, CSV exports, events & demo reset passed.");
  console.log("ALL CASHIFY VENDORHUB E2E VERIFICATION TESTS PASSED!");
}

main().catch((err) => {
  console.error("[E2E FAILED]", err);
  process.exit(1);
});
