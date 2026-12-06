import { loadLocalEnvOnce } from "@/lib/env";
import { runMigrations } from "./client";
import { resetAndReseedDatabase } from "./seed-data";

async function main() {
  loadLocalEnvOnce();
  await runMigrations();
  await resetAndReseedDatabase();
  console.log("[VendorHub] Demo database reset and reseeded successfully.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[VendorHub] Reset failed:", err);
  process.exit(1);
});
