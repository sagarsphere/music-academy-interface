const express = require('express');
const db = require('../db');
const { authRequired } = require('../middleware/auth');
const { generateEmiSchedule } = require('../emi');

const router = express.Router();

// Public registration
router.post('/register', async (req, res, next) => {
  try {
    const { full_name, email, phone, instrument, date_of_birth, guardian_name, course_id } = req.body || {};
    if (!full_name) return res.status(400).json({ error: 'Full name is required' });

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO students (full_name, email, phone, instrument, date_of_birth, guardian_name)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [full_name, email || null, phone || null, instrument || null, date_of_birth || null, guardian_name || null]
      );
      const student = rows[0];

      if (course_id) {
        await client.query(
          `INSERT INTO enrollments (student_id, course_id) VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [student.id, course_id]
        );

        // Materialise the course's EMI fee plan into the invoice schedule, with
        // due dates counted from the registration date. Idempotent per enrollment.
        const courseRes = await client.query(
          'SELECT emi_count, emi_amount_cents, emi_amounts FROM courses WHERE id = $1',
          [course_id]
        );
        const course = courseRes.rows[0];
        if (course) {
          await generateEmiSchedule(client, {
            studentId: student.id,
            courseId: course_id,
            regDate: student.registration_date,
            emiCount: course.emi_count,
            emiAmountCents: course.emi_amount_cents,
            emiAmounts: course.emi_amounts,
          });
        }
      }

      // Notify all managers about the new registration
      await client.query(
        `INSERT INTO notifications (manager_id, type, title, body, priority)
         SELECT id, 'enrollment', 'New student registered', $1, 'normal' FROM managers`,
        [`${full_name} just completed registration.`]
      );

      await client.query('COMMIT');
      res.status(201).json({ student });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});

// All remaining routes require auth
router.use(authRequired);

router.get('/', async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const status = req.query.status;
    const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
    const offset = parseInt(req.query.offset || '0', 10);

    const where = [];
    const params = [];
    if (q) {
      params.push(`%${q}%`);
      where.push(`(full_name ILIKE $${params.length} OR email ILIKE $${params.length} OR instrument ILIKE $${params.length})`);
    }
    if (status) {
      params.push(status);
      where.push(`status = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const countRes = await db.query(`SELECT COUNT(*)::int AS total FROM students ${whereSql}`, params);

    params.push(limit, offset);
    const listRes = await db.query(
      `SELECT s.*,
              (SELECT json_agg(c.*) FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.student_id = s.id) AS courses,
              (SELECT COALESCE(SUM(amount_cents),0) FROM invoices WHERE student_id = s.id AND status != 'paid') AS outstanding_cents
       FROM students s
       ${whereSql}
       ORDER BY registration_date DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({ students: listRes.rows, total: countRes.rows[0].total });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const studentRes = await db.query('SELECT * FROM students WHERE id = $1', [id]);
    const student = studentRes.rows[0];
    if (!student) return res.status(404).json({ error: 'Student not found' });

    const enrollRes = await db.query(
      `SELECT c.* FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.student_id = $1`,
      [id]
    );
    const invRes = await db.query(
      `SELECT * FROM invoices WHERE student_id = $1 ORDER BY issued_at DESC`,
      [id]
    );

    res.json({ student, courses: enrollRes.rows, invoices: invRes.rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const allowed = ['full_name', 'email', 'phone', 'instrument', 'status', 'guardian_name'];
    const updates = [];
    const params = [];
    for (const key of allowed) {
      if (key in req.body) {
        params.push(req.body[key]);
        updates.push(`${key} = $${params.length}`);
      }
    }
    if (!updates.length) return res.status(400).json({ error: 'No updatable fields supplied' });

    params.push(id);
    const { rows } = await db.query(
      `UPDATE students SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    if (!rows.length) return res.status(404).json({ error: 'Student not found' });
    res.json({ student: rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
