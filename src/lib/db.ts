
import { PGlite } from "@electric-sql/pglite";

const globalForDb = globalThis as unknown as {
  pglite: PGlite | undefined;
};

function createDatabase() {
  if (process.env.DB_DRIVER !== "pglite") {
    throw new Error("This example is configured for PGlite only.");
  }

  const dataDir = process.env.PGLITE_DATA_DIR || "./data/pglite";

  return new PGlite(dataDir);
}

export const db =
  globalForDb.pglite ?? createDatabase();

if (process.env.NODE_ENV !== "production") {
  globalForDb.pglite = db;
}
