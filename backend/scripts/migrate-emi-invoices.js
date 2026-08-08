#!/usr/bin/env node
// Switches the invoices table to the EMI-schedule model:
//   1. Adds invoices.course_id and invoices.emi_number (idempotent).
//   2. Gives any course without a fee plan a sensible default (6 × ₹3,000) so
//      existing enrollments produce a visible schedule. Courses that already
//      have a plan (set via the Courses dashboard) are left untouched.
//   3. WIPES all existing invoices (they were ad-hoc / duplicated and inflated
//      the totals) and regenerates one clean EMI schedule per enrollment, with
//      due dates counted from each student's registration date.
//
// Destructive to invoice data only. Students, courses, enrollments, managers
// and notifications are preserved.
//
// Usage: node scripts/migrate-emi-invoices.js

const { pool } = require('../src/db');
const { generateEmiSchedule } = require('../src/emi');

const DEFAULT_EMI_COUNT = 6;
const DEFAULT_EMI_AMOUNT_CENTS = 300000; // ₹3,000 per installment

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Columns
    await client.query(`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS course_id INT REFERENCES courses(id) ON DELETE SET NULL`);
    await client.query(`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS emi_number INT`);

    // 2. Default fee plan where none is set
    const planRes = await client.query(
      `UPDATE courses
         SET emi_count = $1, emi_amount_cents = $2
       WHERE COALESCE(emi_amount_cents, 0) = 0
       RETURNING id`,
      [DEFAULT_EMI_COUNT, DEFAULT_EMI_AMOUNT_CENTS]
    );
    console.log(`  Applied default fee plan to ${planRes.rowCount} course(s) without one.`);

    // 3. Wipe and regenerate
    await client.query('TRUNCATE invoices RESTART IDENTITY');
    console.log('  Cleared existing invoices.');

    const enrollments = await client.query(
      `SELECT e.student_id, e.course_id, s.registration_date,
              c.emi_count, c.emi_amount_cents, c.emi_amounts
       FROM enrollments e
       JOIN students s ON s.id = e.student_id
       JOIN courses c ON c.id = e.course_id
       ORDER BY e.student_id`
    );

    let total = 0;
    for (const row of enrollments.rows) {
      const created = await generateEmiSchedule(client, {
        studentId: row.student_id,
        courseId: row.course_id,
        regDate: row.registration_date,
        emiCount: row.emi_count,
        emiAmountCents: row.emi_amount_cents,
        emiAmounts: row.emi_amounts,
      });
      total += created.length;
    }
    console.log(`  Generated ${total} EMI installment(s) across ${enrollments.rowCount} enrollment(s).`);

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
