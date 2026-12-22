import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.warn("DATABASE_URL is not set. Database routes will not work until it is configured.");
}

const databaseHost = (() => {
  try {
    return new URL(process.env.DATABASE_URL).hostname.toLowerCase();
  } catch {
    return "";
  }
})();
const isLocalDatabase = databaseHost === "localhost" || databaseHost === "127.0.0.1";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL
    ? (isLocalDatabase ? false : { rejectUnauthorized: false })
    : undefined,
});

export async function testDatabaseConnection() {
  const result = await pool.query("SELECT NOW() AS now");
  return result.rows[0];
}
