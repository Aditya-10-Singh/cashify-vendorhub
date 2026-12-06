import { PGlite } from "@electric-sql/pglite";
import { verifyPassword } from "../src/lib/security";

async function main() {
  const pg = new PGlite("./data/pglite");
  await pg.waitReady;
  const user = await pg.query<{ password_hash: string }>("SELECT password_hash FROM users WHERE email='vendor@demo.com'");
  console.log("vendor hash", verifyPassword("CashifyDemo#2026", user.rows[0]?.password_hash || ""));
  console.log("vendor hash short", verifyPassword("CashifyDemo", user.rows[0]?.password_hash || ""));
  await pg.close();
}

main().catch(console.error);
