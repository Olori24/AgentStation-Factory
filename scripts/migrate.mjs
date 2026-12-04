import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.join(process.cwd(), "package.json"));
const { Pool } = require("pg");
const url = String(process.env.DATABASE_URL || "").trim();
if (!url) throw new Error("DATABASE_URL is required for database migrations");

const pool = new Pool({
  connectionString: url,
  max: 1,
  connectionTimeoutMillis: 15000,
  idleTimeoutMillis: 10000,
  keepAlive: true,
  application_name: "AgentStation migrations",
});
const migrationsDir = path.resolve(process.cwd(), "db", "migrations");

/**
 * Split a trusted migration file into PostgreSQL statements without splitting
 * semicolons inside strings, quoted identifiers, comments, or dollar-quoted
 * function bodies.
 */
function splitSqlStatements(source) {
  const statements = [];
  let start = 0;
  let i = 0;
  let state = "normal";
  let dollarTag = "";
  let blockDepth = 0;

  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (state === "single") {
      if (ch === "\\") { i += 2; continue; }
      if (ch === "'" && next === "'") { i += 2; continue; }
      if (ch === "'") state = "normal";
      i++;
      continue;
    }
    if (state === "double") {
      if (ch === '"' && next === '"') { i += 2; continue; }
      if (ch === '"') state = "normal";
      i++;
      continue;
    }
    if (state === "line-comment") {
      if (ch === "\n") state = "normal";
      i++;
      continue;
    }
    if (state === "block-comment") {
      if (ch === "/" && next === "*") { blockDepth++; i += 2; continue; }
      if (ch === "*" && next === "/") {
        blockDepth--;
        i += 2;
        if (blockDepth === 0) state = "normal";
        continue;
      }
      i++;
      continue;
    }
    if (state === "dollar") {
      if (source.startsWith(dollarTag, i)) {
        i += dollarTag.length;
        state = "normal";
      } else {
        i++;
      }
      continue;
    }

    if (ch === "'") { state = "single"; i++; continue; }
    if (ch === '"') { state = "double"; i++; continue; }
    if (ch === "-" && next === "-") { state = "line-comment"; i += 2; continue; }
    if (ch === "/" && next === "*") { state = "block-comment"; blockDepth = 1; i += 2; continue; }
    if (ch === "$") {
      const match = source.slice(i).match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/);
      if (match) {
        dollarTag = match[0];
        state = "dollar";
        i += dollarTag.length;
        continue;
      }
    }
    if (ch === ";") {
      const statement = source.slice(start, i).trim();
      if (statement) statements.push(statement);
      start = i + 1;
    }
    i++;
  }

  const finalStatement = source.slice(start).trim();
  if (finalStatement) statements.push(finalStatement);
  return statements;
}

const client = await pool.connect();
try {
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (filename text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const appliedRows = await client.query("SELECT filename FROM schema_migrations");
  const applied = new Set(appliedRows.rows.map((row) => row.filename));
  const files = (await fs.readdir(migrationsDir))
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .sort();

  for (const filename of files) {
    if (applied.has(filename)) continue;
    const source = await fs.readFile(path.join(migrationsDir, filename), "utf8");
    const statements = splitSqlStatements(source);
    if (statements.length === 0) {
      throw new Error("Migration contains no SQL statements: " + filename);
    }

    try {
      await client.query("BEGIN");
      for (const statement of statements) await client.query(statement);
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [filename]);
      await client.query("COMMIT");
      console.log("Applied migration: " + filename);
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw new Error("Migration failed: " + filename + ": " + (error instanceof Error ? error.message : "unknown error"));
    }
  }

  console.log("Database migrations complete. Applied " + files.filter((name) => !applied.has(name)).length + " migration(s).");
} finally {
  client.release();
  await pool.end();
}
