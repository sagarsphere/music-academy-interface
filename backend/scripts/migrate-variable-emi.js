#!/usr/bin/env node
// Adds courses.emi_amounts — an optional per-installment amount array (cents).
// When set it overrides the uniform emi_amount_cents, allowing variable EMIs.
//
// Safe to run on a live DB — only adds a nullable column; existing data is kept.
//
// Usage: node scripts/migrate-variable-emi.js

const { pool } = require('../src/db');

async function main() {
  const client = await pool.connect();
  try {
    await client.query(`ALTER TABLE courses ADD COLUMN IF NOT EXISTS emi_amounts INTEGER[]`);
    console.log('emi_amounts column ready on courses.');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
