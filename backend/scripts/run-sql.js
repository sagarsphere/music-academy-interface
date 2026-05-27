#!/usr/bin/env node
// Cross-platform SQL file runner so `npm run db:setup` works on Windows
// without depending on a local `psql` binary or shell semantics.

const fs = require('fs');
const path = require('path');
const { pool } = require('../src/db');

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: node scripts/run-sql.js <path-to-sql-file>');
    process.exit(1);
  }
  const abs = path.resolve(process.cwd(), file);
  const sql = fs.readFileSync(abs, 'utf8');
  console.log(`Running ${file} ...`);
  try {
    await pool.query(sql);
    console.log('  done.');
  } catch (err) {
    console.error('  failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
