#!/usr/bin/env node
// Adds the per-course EMI fee plan columns used by the Courses dashboard and the
// student registration flow:
//   emi_count        — number of monthly installments
//   emi_amount_cents — amount per installment (in paise/cents)
//
// Safe to run on a live DB — only adds columns if missing; existing data is kept.
//
// Usage: node scripts/migrate-add-emi.js

const { pool } = require('../src/db');

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`ALTER TABLE courses ADD COLUMN IF NOT EXISTS emi_count INT DEFAULT 1`);
    await client.query(`ALTER TABLE courses ADD COLUMN IF NOT EXISTS emi_amount_cents INT DEFAULT 0`);
    await client.query('COMMIT');
    console.log('EMI columns ready on courses (emi_count, emi_amount_cents).');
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
