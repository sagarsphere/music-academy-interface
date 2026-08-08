#!/usr/bin/env node
// Replaces the old placeholder courses with the real Seven Stones Studio
// course catalogue (sourced from https://academy.sevenstonestudio.com).
//
// Safe to run on a live DB — only touches the courses table (and cascades
// to enrollments via ON DELETE CASCADE). Students, invoices, managers and
// notifications are left untouched.
//
// Usage: node scripts/migrate-courses.js

const { pool } = require('../src/db');

const OLD_COURSES = [
  'Beginner Piano',
  'Intermediate Guitar',
  'Advanced Violin',
];

// Courses sourced from https://academy.sevenstonestudio.com
const NEW_COURSES = [
  { name: 'Music Production',                         level: 'Beginner to Intermediate' },
  { name: 'Advanced Music Production & Film Scoring', level: 'Beginner to Advanced'     },
  { name: 'Professional DJing',                       level: 'Beginner to Advanced'     },
  { name: 'Music Foundation Training Programme',      level: 'Beginner to Intermediate' },
  { name: 'Pro Guitarist',                            level: 'All Levels'               },
  { name: 'Vocal Training',                           level: 'Beginner to Professional' },
  { name: 'Music Theory',                             level: 'All Levels'               },
  { name: 'Composition & Songwriting',                level: 'Beginner to Advanced'     },
  { name: 'Arrangement & Orchestration',              level: 'Intermediate to Advanced' },
];

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Remove old placeholder courses (ON DELETE CASCADE drops their enrollments)
    for (const name of OLD_COURSES) {
      const { rowCount } = await client.query(
        'DELETE FROM courses WHERE name = $1', [name]
      );
      if (rowCount) console.log(`  Removed: "${name}"`);
    }

    // Insert each new course only if it doesn't already exist by name
    for (const c of NEW_COURSES) {
      const { rowCount } = await client.query(
        `INSERT INTO courses (name, level, capacity)
         SELECT $1, $2, 20
         WHERE NOT EXISTS (SELECT 1 FROM courses WHERE name = $1)`,
        [c.name, c.level]
      );
      console.log(rowCount ? `  Added:   "${c.name}"` : `  Exists:  "${c.name}" (skipped)`);
    }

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
