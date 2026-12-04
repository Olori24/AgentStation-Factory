import fs from "node:fs/promises";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const url = String(process.env.DATABASE_URL || "").trim();
if (!url) throw new Error("DATABASE_URL is required for database migrations");

// Use the driver's HTTPS query API. Roar supplies a managed PostgreSQL
// connection endpoint; the Pool/Client API requires a WebSocket proxy and
// fails in this runtime before it can establish a database connection.
const sql = neon(url);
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

await sql`CREATE TABLE IF NOT EXISTS schema_migrations (
  filename text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
)`;

const appliedRows = await sql`SELECT filename FROM schema_migrations`;
const applied = new Set(appliedRows.map((row) => row.filename));
const files = (await fs.readdir(migrationsDir))
  .filter((name) => /^\\d+_.+\\.sql$/.test(name))
  .sort();

for (const filename of files) {
  if (applied.has(filename)) continue;
  const source = await fs.readFile(path.join(migrationsDir, filename), "utf8");
  const statements = splitSqlStatements(source);
  if (statements.length === 0) {
    throw new Error(`Migration contains no SQL statements: ${filename}`);
  }

  // A single HTTP transaction keeps each migration atomic without requiring
  // a persistent WebSocket session.
  const queries = statements.map((statement) => sql.query(statement, []));
  queries.push(sql`INSERT INTO schema_migrations (filename) VALUES (${filename})`);
  try {
    await sql.transaction(queries);
    console.log(`Applied migration: ${filename}`);
  } catch (error) {
    throw new Error(`Migration failed: ${filename}: ${error instanceof Error ? error.message : "unknown error"}`);
  }
}

console.log(`Database migrations complete. Applied ${files.filter((name) => !applied.has(name)).length} migration(s).`);
