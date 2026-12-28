import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import pg from "pg";

/**
 * Runner de la integración real con PostgreSQL.
 *
 * Crea un schema temporal aislado en la base indicada por
 * DASHILD_TEST_DATABASE_URL/TEST_DATABASE_URL, aplica los DDL de los fixtures,
 * genera el cliente Prisma del fixture de relación, ejecuta los tests con
 * Node test runner + tsx y elimina el schema al terminar (incluso si fallan).
 * Nunca escribe en `public` ni usa la base de la app de ejemplo.
 */

const integrationDir = path.dirname(fileURLToPath(import.meta.url));
const playgroundDir = path.resolve(integrationDir, "..", "..");
const generatedDir = path.join(integrationDir, ".generated", "relation");
const relationSchemaPath = path.join(
  integrationDir,
  "fixtures",
  "relation",
  "schema.prisma",
);

const baseUrl =
  process.env.DASHILD_TEST_DATABASE_URL ?? process.env.TEST_DATABASE_URL;

if (!baseUrl) {
  console.log(
    "SKIP: DASHILD_TEST_DATABASE_URL/TEST_DATABASE_URL no está definida; integración PostgreSQL omitida (0 tests ejecutados).",
  );
  process.exit(0);
}

function stripPublicSchema(sql: string): string {
  return sql.replace(/CREATE SCHEMA IF NOT EXISTS "public";\s*/gi, "");
}

function ensureRelationClient(): void {
  const clientFile = path.join(generatedDir, "client.ts");
  const stampFile = path.join(generatedDir, ".schema-hash");
  const hash = createHash("sha256")
    .update(fs.readFileSync(relationSchemaPath))
    .digest("hex");

  if (
    fs.existsSync(clientFile) &&
    fs.existsSync(stampFile) &&
    fs.readFileSync(stampFile, "utf8") === hash
  ) {
    return;
  }

  const prismaBin = path.join(playgroundDir, "node_modules", ".bin", "prisma");
  console.log("Generando cliente Prisma del fixture de relación...");
  execFileSync(
    prismaBin,
    [
      "generate",
      "--schema",
      path.relative(playgroundDir, relationSchemaPath),
    ],
    {
      cwd: playgroundDir,
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: baseUrl },
    },
  );
  fs.mkdirSync(generatedDir, { recursive: true });
  fs.writeFileSync(stampFile, hash);
}

const schema = `dashild_it_${process.pid}_${randomBytes(4).toString("hex")}`;
const pool = new pg.Pool({ connectionString: baseUrl });
let exitCode = 0;

try {
  await pool.query(`CREATE SCHEMA "${schema}"`);

  const ddlFiles = [
    path.join(integrationDir, "fixtures", "playground-schema.sql"),
    path.join(integrationDir, "fixtures", "relation", "schema.sql"),
  ];

  const ddlClient = await pool.connect();
  try {
    await ddlClient.query(`SET search_path TO "${schema}"`);
    for (const file of ddlFiles) {
      const ddl = stripPublicSchema(fs.readFileSync(file, "utf8"));
      await ddlClient.query(ddl);
    }
  } finally {
    ddlClient.release();
  }

  ensureRelationClient();

  const testFiles = fs
    .readdirSync(integrationDir)
    .filter((name) => name.endsWith(".test.ts"))
    .sort()
    .map((name) => path.join("test", "integration", name));

  console.log(
    `PostgreSQL real: schema aislado "${schema}" (se eliminará al terminar).`,
  );

  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--test",
      "--test-concurrency=1",
      ...testFiles,
    ],
    {
      cwd: playgroundDir,
      stdio: "inherit",
      env: {
        ...process.env,
        DASHILD_TEST_DATABASE_URL: baseUrl,
        DASHILD_TEST_SCHEMA: schema,
      },
    },
  );

  if (result.error) throw result.error;
  exitCode = result.status ?? 1;
} catch (error) {
  console.error("Integración PostgreSQL falló antes de los tests:", error);
  exitCode = 1;
} finally {
  try {
    if (process.env.DASHILD_TEST_KEEP_SCHEMA === "1") {
      console.log(
        `DASHILD_TEST_KEEP_SCHEMA=1: schema "${schema}" conservado para depuración.`,
      );
    } else {
      await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      console.log(`Schema temporal "${schema}" eliminado.`);
    }
  } finally {
    await pool.end();
  }
}

process.exit(exitCode);
