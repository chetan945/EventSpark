// Copy an existing local EventSpark SQLite database into the configured Turso database.
// Usage: configure TURSO_DATABASE_URL + TURSO_AUTH_TOKEN, then run `node migrate-local-db.js`.
// The local eventspark.db is intentionally not committed to Git.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const remoteDb = require('./db');

const localPath = path.join(__dirname, 'eventspark.db');
const tables = [
  'users',
  'admin_users',
  'events',
  'host_requests',
  'payment_orders',
  'registrations',
  'newsletter_subscribers'
];

(async () => {
  if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
    throw new Error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN before running the migration.');
  }
  if (!fs.existsSync(localPath)) {
    throw new Error(`Local database not found: ${localPath}`);
  }

  await remoteDb.ready;
  const local = new DatabaseSync(localPath);

  for (const table of tables) {
    const columns = local.prepare(`PRAGMA table_info(${table})`).all().map(row => row.name);
    if (!columns.length) continue;

    const rows = local.prepare(`SELECT * FROM ${table}`).all();
    if (!rows.length) continue;

    const placeholders = columns.map(() => '?').join(', ');
    const sql = `INSERT OR IGNORE INTO ${table} (${columns.map(c => `"${c}"`).join(', ')}) VALUES (${placeholders})`;
    const statement = remoteDb.prepare(sql);

    for (const row of rows) {
      await statement.run(...columns.map(column => row[column]));
    }
    console.log(`Migrated ${rows.length} row(s) from ${table}.`);
  }

  local.close();
  console.log('✅ Local EventSpark data migration complete.');
})().catch(err => {
  console.error(`❌ Migration failed: ${err.message}`);
  process.exitCode = 1;
});
