import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");

const sql = postgres(url, {
  max: 1,
  ssl: process.env.DATABASE_SSL === "disable" ? false : "require",
});

try {
  const directory = resolve("db/migrations");
  const files = (await readdir(directory)).filter((name) => /^\d+.*\.sql$/.test(name)).sort();
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('stadiumsense-schema-migrations'))`;
    await tx`
      create table if not exists schema_migrations (
        filename text primary key,
        checksum char(64) not null,
        applied_at timestamptz not null default now()
      )
    `;
    for (const filename of files) {
      const migration = await readFile(resolve(directory, filename), "utf8");
      const checksum = createHash("sha256").update(migration).digest("hex");
      const existing = await tx`select checksum from schema_migrations where filename = ${filename}`;
      if (existing[0]) {
        if (existing[0].checksum !== checksum) throw new Error(`Applied migration was modified: ${filename}`);
        process.stdout.write(`Already applied ${filename}\n`);
        continue;
      }
      await tx.unsafe(migration);
      await tx`insert into schema_migrations (filename, checksum) values (${filename}, ${checksum})`;
      process.stdout.write(`Applied ${filename}\n`);
    }
  });
} finally {
  await sql.end();
}
