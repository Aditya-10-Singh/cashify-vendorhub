import { loadLocalEnvOnce } from "@/lib/env";
import { runMigrations, query } from "./client";
import { seedDatabase } from "./seed-data";

async function main() {
  loadLocalEnvOnce();
  await runMigrations();
  const existing = await query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM users");
  if (Number(existing.rows[0]?.cnt ?? "0") > 0) {
    console.log("[VendorHub] Database already seeded. Use npm run db:reset to reseed.");
    process.exit(0);
  }
  await seedDatabase();
  console.log("[VendorHub] Seeded 20 vendors, 5 agents, 150 devices, 20 batches, and settlements.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[VendorHub] Seed failed:", err);
  process.exit(1);
});
