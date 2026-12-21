import { readFile } from "node:fs/promises";
import { pool } from "./pool.js";

async function migrate(): Promise<void> {
  const migration = await readFile(
    new URL("./migrations/001_init.sql", import.meta.url),
    "utf8",
  );
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(migration);
    await client.query("COMMIT");
    console.log("Applied migration 001_init.sql");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((error: unknown) => {
  console.error("Migration failed", error);
  process.exitCode = 1;
});
