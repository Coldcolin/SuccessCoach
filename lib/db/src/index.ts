import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Supabase (and most managed Postgres providers) require TLS. We accept the
// provider's certificate without strict CA verification because Supabase rotates
// CAs and the connection is to a known host over an encrypted channel.
const isLocalDb = /(^|@)(localhost|127\.0\.0\.1)/.test(process.env.DATABASE_URL);
const sslEnabled = !isLocalDb && process.env.DATABASE_SSL !== "false";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: sslEnabled ? { rejectUnauthorized: false } : undefined,
});

pool.on("error", (err) => {
  console.error("[db] idle pg client error", err);
});

export const db = drizzle(pool, { schema });

/**
 * Establishes a single round-trip to the database to validate credentials,
 * network reachability, and SSL handshake. Call this at process boot and
 * exit on rejection — failing fast here surfaces config problems immediately
 * instead of letting them masquerade as per-request 500s.
 */
export async function verifyDbConnection(): Promise<void> {
  await pool.query("SELECT 1");
}

export * from "./schema";
