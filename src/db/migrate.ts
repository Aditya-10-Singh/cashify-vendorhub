import { loadLocalEnvOnce } from "@/lib/env";
import { runMigrations } from "./client";

async function main() {
  loadLocalEnvOnce();
  await runMigrations();
  console.log("[VendorHub] Database migrations applied successfully.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[VendorHub] Migration failed:", err);
  process.exit(1);
});
