#!/usr/bin/env node
// Seeds demo data including a bcrypt-hashed manager password.
// Idempotent: deletes existing rows before inserting.

const bcrypt = require('bcrypt');
const { pool } = require('../src/db');

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Wipe in FK-safe order
    await client.query('TRUNCATE notifications, invoices, enrollments, students, courses, academy_settings, password_resets, managers RESTART IDENTITY CASCADE');

    const passwordHash = await bcrypt.hash('password123', 10);
    const managerRes = await client.query(
      `INSERT INTO managers (email, password_hash, full_name, phone)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      ['admin@academy.test', passwordHash, 'Admin Manager', '+1-555-0100']
    );
    const managerId = managerRes.rows[0].id;

    await client.query(
      `INSERT INTO academy_settings (id, name, support_email, support_phone, primary_color)
       VALUES (1, $1, $2, $3, $4)`,
      ['Virtuoso Music Academy', 'support@academy.test', '+1-555-0199', '#8b4f1b']
    );

    const courses = [
      ['Beginner Piano',  'Beginner',     'Ms. Anya Sharma',  'Monday',    '16:00', 15],
      ['Intermediate Guitar', 'Intermediate', 'Mr. Liam Carter', 'Wednesday', '17:30', 12],
      ['Advanced Violin', 'Advanced',     'Dr. Maya Patel',   'Friday',    '18:00', 8],
    ];
    const courseIds = [];
    for (const c of courses) {
      const r = await client.query(
        `INSERT INTO courses (name, level, instructor, schedule_day, schedule_time, capacity)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        c
      );
      courseIds.push(r.rows[0].id);
    }

    const students = [
      ['Olivia Bennett', 'olivia.b@example.com', '+1-555-0101', 'Piano',  '2010-05-12', 'Robert Bennett'],
      ['Ethan Reyes',    'ethan.r@example.com',  '+1-555-0102', 'Guitar', '2008-09-23', 'Maria Reyes'],
      ['Sophia Khan',    'sophia.k@example.com', '+1-555-0103', 'Violin', '2012-02-08', 'Imran Khan'],
      ['Noah Williams',  'noah.w@example.com',   '+1-555-0104', 'Piano',  '2011-11-30', 'Sarah Williams'],
      ['Ava Martinez',   'ava.m@example.com',    '+1-555-0105', 'Guitar', '2009-07-17', 'Carlos Martinez'],
    ];
    const studentIds = [];
    for (const s of students) {
      const r = await client.query(
        `INSERT INTO students (full_name, email, phone, instrument, date_of_birth, guardian_name)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        s
      );
      studentIds.push(r.rows[0].id);
    }

    // Enroll each student in one course (round robin)
    for (let i = 0; i < studentIds.length; i++) {
      await client.query(
        `INSERT INTO enrollments (student_id, course_id) VALUES ($1, $2)`,
        [studentIds[i], courseIds[i % courseIds.length]]
      );
    }

    // Invoices: mix of paid / pending / overdue
    const invoices = [
      ['INV-1001', studentIds[0], 15000, 'paid',    '2026-04-15', new Date('2026-04-10')],
      ['INV-1002', studentIds[1], 18000, 'pending', '2026-06-01', null],
      ['INV-1003', studentIds[2], 22000, 'overdue', '2026-04-30', null],
      ['INV-1004', studentIds[3], 15000, 'pending', '2026-06-10', null],
      ['INV-1005', studentIds[4], 18000, 'paid',    '2026-05-01', new Date('2026-04-28')],
    ];
    for (const inv of invoices) {
      await client.query(
        `INSERT INTO invoices (invoice_number, student_id, amount_cents, status, due_date, paid_at)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        inv
      );
    }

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
    console.log('  manager: admin@academy.test / password123');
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
