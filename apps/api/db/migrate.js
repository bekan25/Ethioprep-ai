import dotenv from 'dotenv';
import pg from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const { Pool } = pg;
const here = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(here, '../../../.env') });
const connectionString = process.env.MIGRATION_DATABASE_URL ||
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL ||
  '';

if (!connectionString) {
  throw new Error('Set MIGRATION_DATABASE_URL (preferred), DATABASE_URL_UNPOOLED, or DATABASE_URL before running migrations.');
}

const pool = new Pool({
  connectionString,
  ssl: connectionString.includes('.neon.tech') ? { rejectUnauthorized: false } : undefined,
  max: 1,
  connectionTimeoutMillis: 10000
});

const migrationDir = resolve(here, 'migrations');

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);

    const files = (await readdir(migrationDir))
      .filter(file => file.endsWith('.sql'))
      .sort();

    for (const name of files) {
      const existing = await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name]);
      if (existing.rowCount) {
        process.stdout.write('SKIP ' + name + '\n');
        continue;
      }

      const sql = await readFile(resolve(migrationDir, name), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [name]);
        await client.query('COMMIT');
        process.stdout.write('APPLIED ' + name + '\n');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error('Migration failed: ' + name + ': ' + error.message, { cause: error });
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
