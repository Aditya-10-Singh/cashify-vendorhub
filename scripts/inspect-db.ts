import { PGlite } from "@electric-sql/pglite";

async function main() {
  const pg = new PGlite("./data/pglite");
  await pg.waitReady;
  const vendor = await pg.query("SELECT status, count(*)::text AS count FROM devices WHERE vendor_id='vnd-1' GROUP BY status");
  console.log("vendor", vendor.rows);
  const settings = await pg.query("SELECT key, value FROM system_settings WHERE key='aggregation_rules'");
  console.log("settings", settings.rows);
  const batches = await pg.query("SELECT id, batch_code, status, total_devices FROM batches ORDER BY created_at DESC LIMIT 5");
  console.log("batches", batches.rows);
  const items = await pg.query("SELECT count(*)::text AS count FROM batch_items WHERE vendor_id='vnd-1'");
  console.log("vendor batch items", items.rows);
  await pg.close();
}

main().catch(console.error);
