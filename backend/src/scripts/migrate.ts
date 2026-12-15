import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDbPool } from '../config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..', '..');

async function runMigrations() {
  const pool = getDbPool();
  const migrationsDir = path.join(rootDir, 'database', 'migrations');
  const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    if (file.startsWith('002_rls') && process.env.SKIP_RLS_MIGRATION === 'true') {
      console.log(`Skipping ${file} (SKIP_RLS_MIGRATION=true)`);
      continue;
    }
    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    console.log(`Applying migration: ${file}...`);
    await pool.query(sql);
  }

  if (process.argv.includes('--seed')) {
    const seedSql = await fs.readFile(
      path.join(rootDir, 'database', 'seeds', '001_dev_seed.sql'),
      'utf8'
    );
    console.log('Applying development seed data...');
    await pool.query(seedSql);
  }

  console.log('Database migrations completed successfully.');
  await pool.end();
}

runMigrations().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
