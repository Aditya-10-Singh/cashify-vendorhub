import fs from "node:fs";
import path from "node:path";

let envLoaded = false;

export function loadLocalEnvOnce() {
  if (envLoaded) return;
  envLoaded = true;
  const candidates = [".env.local", ".env"];
  for (const file of candidates) {
    const fullPath = path.join(process.cwd(), file);
    if (!fs.existsSync(fullPath)) continue;
    const raw = fs.readFileSync(fullPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx === -1) continue;
      const key = trimmed.slice(0, idx).trim();
      let val = trimmed.slice(idx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

export function getEnvConfig() {
  loadLocalEnvOnce();
  const demoMode = process.env.DEMO_MODE === "true" || process.env.NODE_ENV !== "production";
  const sessionSecret = process.env.SESSION_SECRET || (demoMode ? "cashify-vendorhub-demo-session-fallback-key-2026" : "");
  if (!sessionSecret) {
    throw new Error("SESSION_SECRET environment variable must be configured in production.");
  }
  const encryptionKey =
    process.env.IDENTIFIER_ENCRYPTION_KEY ||
    (demoMode ? "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" : "");
  const configuredDemoPassword = process.env.DEMO_PASSWORD || "";
  const demoPassword =
    demoMode && configuredDemoPassword === "CashifyDemo"
      ? "CashifyDemo#2026"
      : configuredDemoPassword;

  return {
    dbDriver: (process.env.DB_DRIVER || (process.env.DATABASE_URL ? "pg" : "pglite")) as "pg" | "pglite",
    databaseUrl: process.env.DATABASE_URL || "",
    pgliteDataDir: process.env.PGLITE_DATA_DIR || "./data/pgdata",
    sessionSecret,
    encryptionKey,
    demoMode,
    demoPassword,
  };
}
