import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgres://ipdr:ipdr@localhost:5433/ipdr',
  max: 10,
});

export async function migrate() {
  const dir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const c = await pool.connect();
  try {
    await c.query(`CREATE TABLE IF NOT EXISTS _migrations (
      name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    for (const f of files) {
      const { rowCount } = await c.query('SELECT 1 FROM _migrations WHERE name=$1', [f]);
      if (rowCount) continue;
      await c.query('BEGIN');
      try {
        await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
        await c.query('INSERT INTO _migrations(name) VALUES ($1)', [f]);
        await c.query('COMMIT');
        console.log('  applied', f);
      } catch (e) { await c.query('ROLLBACK'); throw e; }
    }
  } finally { c.release(); }
}
