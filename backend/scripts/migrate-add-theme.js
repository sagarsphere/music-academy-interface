#!/usr/bin/env node
// Adds managers.theme_color — a per-user dashboard accent color (hex string).
// NULL means the user sees the academy default theme.
//
// Safe to run on a live DB — only adds a nullable column; existing data is kept.
//
// Usage: node scripts/migrate-add-theme.js

const { pool } = require('../src/db');

async function main() {
  const client = await pool.connect();
  try {
    await client.query(`ALTER TABLE managers ADD COLUMN IF NOT EXISTS theme_color TEXT`);
    console.log('theme_color column ready on managers.');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
