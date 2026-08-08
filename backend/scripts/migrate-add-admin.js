#!/usr/bin/env node
// Adds the is_admin column to an existing managers table and promotes the
// oldest manager account to admin.
//
// Safe to run on a live DB — uses IF NOT EXISTS / conditional UPDATE.
// Usage: node scripts/migrate-add-admin.js

const { pool } = require('../src/db');

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      ALTER TABLE managers
        ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE
    `);
    console.log('  Column is_admin ensured.');

    const { rowCount } = await client.query(`
      UPDATE managers SET is_admin = TRUE
      WHERE id = (SELECT MIN(id) FROM managers)
        AND is_admin = FALSE
    `);
    console.log(rowCount
      ? '  Oldest manager account promoted to admin.'
      : '  An admin already exists — no changes made.');

    await client.query('COMMIT');
    console.log('\nMigration complete.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
