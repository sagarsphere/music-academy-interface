#!/usr/bin/env node
// Seeds demo data including a bcrypt-hashed manager password.
// Idempotent: deletes existing rows before inserting.

const bcrypt = require('bcrypt');
const { pool } = require('../src/db');
const { generateEmiSchedule } = require('../src/emi');

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Wipe in FK-safe order
    await client.query('TRUNCATE notifications, invoices, enrollments, students, courses, academy_settings, password_resets, managers RESTART IDENTITY CASCADE');

    const passwordHash = await bcrypt.hash('password123', 10);
    const managerRes = await client.query(
      `INSERT INTO managers (email, password_hash, full_name, phone, is_admin)
       VALUES ($1, $2, $3, $4, TRUE) RETURNING id`,
      ['admin@academy.test', passwordHash, 'Admin Manager', '+1-555-0100']
    );
    const managerId = managerRes.rows[0].id;

    // A non-admin manager, to demonstrate role-based settings (no academy/team
    // access) and the per-user dashboard theme.
    await client.query(
      `INSERT INTO managers (email, password_hash, full_name, phone, is_admin)
       VALUES ($1, $2, $3, $4, FALSE)`,
      ['staff@academy.test', passwordHash, 'Staff Member', '+1-555-0200']
    );

    await client.query(
      `INSERT INTO academy_settings (id, name, support_email, support_phone, primary_color)
       VALUES (1, $1, $2, $3, $4)`,
      ['Virtuoso Music Academy', 'support@academy.test', '+1-555-0199', '#8b4f1b']
    );

    // Courses sourced from https://academy.sevenstonestudio.com
    // Columns: name, level, capacity, emi_count, emi_amount_cents (per installment)
    const courses = [
      // Music Production & Technology
      ['Music Production',                         'Beginner to Intermediate', 20, 6,  200000],
      ['Advanced Music Production & Film Scoring', 'Beginner to Advanced',     20, 12, 350000],
      ['Professional DJing',                       'Beginner to Advanced',     20, 6,  250000],
      // Performing Arts
      ['Music Foundation Training Programme',      'Beginner to Intermediate', 20, 6,  150000],
      ['Pro Guitarist',                            'All Levels',               20, 9,  200000],
      ['Vocal Training',                           'Beginner to Professional', 20, 6,  180000],
      // Music Theory
      ['Music Theory',                             'All Levels',               20, 3,  120000],
      ['Composition & Songwriting',                'Beginner to Advanced',     20, 6,  220000],
      ['Arrangement & Orchestration',              'Intermediate to Advanced', 20, 6,  240000],
    ];
    const courseIds = [];
    for (const c of courses) {
      const r = await client.query(
        `INSERT INTO courses (name, level, capacity, emi_count, emi_amount_cents)
         VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        c
      );
      courseIds.push(r.rows[0].id);
    }

    // Demonstrate variable EMIs: a higher first installment, then lighter months.
    await client.query(
      `UPDATE courses SET emi_count = 4, emi_amounts = $1 WHERE id = $2`,
      [[500000, 300000, 300000, 300000], courseIds[1]] // Advanced Music Production & Film Scoring
    );

    const students = [
      ['Olivia Bennett', 'olivia.b@example.com', '+1-555-0101', 'Piano',  '2010-05-12', 'Robert Bennett'],
      ['Ethan Reyes',    'ethan.r@example.com',  '+1-555-0102', 'Guitar', '2008-09-23', 'Maria Reyes'],
      ['Sophia Khan',    'sophia.k@example.com', '+1-555-0103', 'Violin', '2012-02-08', 'Imran Khan'],
      ['Noah Williams',  'noah.w@example.com',   '+1-555-0104', 'Piano',  '2011-11-30', 'Sarah Williams'],
      ['Ava Martinez',   'ava.m@example.com',    '+1-555-0105', 'Guitar', '2009-07-17', 'Carlos Martinez'],
    ];
    // Backdate registrations a few months so the generated EMI schedule shows a
    // realistic mix of past-due and upcoming installments.
    const students_meta = [];
    for (let i = 0; i < students.length; i++) {
      const r = await client.query(
        `INSERT INTO students (full_name, email, phone, instrument, date_of_birth, guardian_name, registration_date)
         VALUES ($1,$2,$3,$4,$5,$6, NOW() - ($7 || ' months')::interval) RETURNING id, registration_date`,
        [...students[i], i + 1]
      );
      students_meta.push({ id: r.rows[0].id, registration_date: r.rows[0].registration_date, courseId: courseIds[i % courseIds.length] });
    }

    // Enroll each student and materialise their course's EMI schedule.
    for (const m of students_meta) {
      await client.query(
        `INSERT INTO enrollments (student_id, course_id) VALUES ($1, $2)`,
        [m.id, m.courseId]
      );
      const course = await client.query('SELECT emi_count, emi_amount_cents, emi_amounts FROM courses WHERE id = $1', [m.courseId]);
      await generateEmiSchedule(client, {
        studentId: m.id,
        courseId: m.courseId,
        regDate: m.registration_date,
        emiCount: course.rows[0].emi_count,
        emiAmountCents: course.rows[0].emi_amount_cents,
        emiAmounts: course.rows[0].emi_amounts,
      });
    }

    // Mark the earliest already-due installments paid for a couple of students,
    // so the section demonstrates paid / pending / overdue states.
    await client.query(
      `UPDATE invoices SET status = 'paid', paid_at = NOW()
       WHERE id IN (
         SELECT id FROM invoices
         WHERE student_id IN ($1, $2) AND due_date < CURRENT_DATE
         ORDER BY student_id, emi_number
       )`,
      [students_meta[0].id, students_meta[4].id]
    );

    const notifications = [
      [managerId, 'payment',   'Invoice INV-1003 is overdue',         'Sophia Khan has an overdue balance of ₹220.', 'high', null],
      [managerId, 'enrollment','New student registered',              'Ava Martinez completed registration.',        'normal', null],
      [managerId, 'system',    'Welcome to the Music Academy portal', 'Browse the dashboard to get started.',        'normal', new Date()],
      [managerId, 'payment',   'Payment received',                    'Olivia Bennett paid invoice INV-1001.',       'normal', null],
    ];
    for (const n of notifications) {
      await client.query(
        `INSERT INTO notifications (manager_id, type, title, body, priority, read_at)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        n
      );
    }

    await client.query('COMMIT');
    console.log('Seed complete.');
    console.log('  admin: admin@academy.test / password123');
    console.log('  staff: staff@academy.test / password123 (non-admin)');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seed failed:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
