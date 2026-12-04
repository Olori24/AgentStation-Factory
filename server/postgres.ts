import { createRequire } from "node:module";
import path from "node:path";

const moduleRoot = typeof __dirname !== "undefined"
  ? path.resolve(__dirname, "..")
  : path.resolve(process.env.INIT_CWD || process.env.PWD || process.cwd());
const require = createRequire(path.join(moduleRoot, "package.json"));
const { Pool } = require("pg");

let pool: any = null;
let poolConnectionString = "";

export function getPostgresPool(connectionString = (process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL || "").trim()): any {
  if (!connectionString) throw new Error("DATABASE_URL is required for PostgreSQL storage");
  if (!pool || poolConnectionString !== connectionString) {
    if (pool) void pool.end().catch(() => {});
    poolConnectionString = connectionString;
    pool = new Pool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX || 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      application_name: "AgentStation",
    });
    pool.on("error", (error: Error) => {
      console.error("[PostgreSQL] Idle client error:", error.message);
    });
  }
  return pool;
}

export async function queryRows<T = any>(text: string, params: any[] = []): Promise<T[]> {
  const result = await getPostgresPool().query(text, params);
  return result.rows as T[];
}

/** Neon-style tagged SQL interface backed by standard PostgreSQL TCP. */
export function sqlTag(strings: TemplateStringsArray, ...values: any[]): Promise<any[]> {
  let text = strings[0] || "";
  for (let i = 0; i < values.length; i++) {
    text += "$" + (i + 1) + (strings[i + 1] || "");
  }
  return queryRows(text, values);
}
