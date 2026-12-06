import { PGlite } from "@electric-sql/pglite";

async function main() {
  const pg = new PGlite("./data/pglite");
  await pg.waitReady;
  const users = await pg.query("SELECT id, email, full_name, role FROM users ORDER BY role, email");
  console.log(users.rows);
  await pg.close();
}

main().catch(console.error);
