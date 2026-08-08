const express = require('express');
const db = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// Normalise an incoming emi_amounts value into a clean array of positive integer
// cents, or null when no custom plan is supplied. Returns { amounts } or { error }.
function normalizeEmiAmounts(value) {
  if (value == null || value === '') return { amounts: null };
  if (!Array.isArray(value)) return { error: 'emi_amounts must be an array of amounts.' };
  if (!value.length) return { amounts: null };
  const amounts = value.map((v) => Math.round(Number(v)));
  if (amounts.some((v) => !Number.isFinite(v) || v <= 0)) {
    return { error: 'Each EMI amount must be greater than zero.' };
  }
  if (amounts.length > 60) return { error: 'An EMI plan can have at most 60 installments.' };
  return { amounts };
}

// Validate a comma-separated schedule_day string. Returns an error message or null.
function validateScheduleDay(value) {
  if (value == null || value === '') return null; // optional
  const days = String(value).split(',').map((d) => d.trim()).filter(Boolean);
  if (!days.length) return null;
  const bad = days.filter((d) => !WEEKDAYS.includes(d));
  if (bad.length) return `Invalid schedule day(s): ${bad.join(', ')}. Use weekday names Monday–Sunday.`;
  return null;
}

// Public: list courses (used by the student registration page)
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT c.*,
              (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = c.id) AS enrolled_count
       FROM courses c
       ORDER BY c.created_at DESC`
    );
    res.json({ courses: rows });
  } catch (err) { next(err); }
});

// All write operations require auth
router.post('/', authRequired, async (req, res, next) => {
  try {
    const { name, level, instructor, schedule_day, schedule_time, capacity, emi_count, emi_amount_cents } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Course name required' });
    const dayErr = validateScheduleDay(schedule_day);
    if (dayErr) return res.status(400).json({ error: dayErr });
    const { amounts, error } = normalizeEmiAmounts(req.body && req.body.emi_amounts);
    if (error) return res.status(400).json({ error });
    // A custom plan's installment count is the length of the amounts array.
    const count = amounts ? amounts.length : (emi_count != null ? emi_count : 1);
    const { rows } = await db.query(
      `INSERT INTO courses (name, level, instructor, schedule_day, schedule_time, capacity, emi_count, emi_amount_cents, emi_amounts)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [name, level || null, instructor || null, schedule_day || null, schedule_time || null, capacity || 20,
       count, emi_amount_cents != null ? emi_amount_cents : 0, amounts]
    );
    res.status(201).json({ course: rows[0] });
  } catch (err) { next(err); }
});

router.patch('/:id', authRequired, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if ('schedule_day' in (req.body || {})) {
      const dayErr = validateScheduleDay(req.body.schedule_day);
      if (dayErr) return res.status(400).json({ error: dayErr });
    }
    const body = { ...(req.body || {}) };
    // Custom EMI amounts drive the installment count, so normalise first and let
    // a supplied array override emi_count (or clear back to the uniform plan).
    if ('emi_amounts' in body) {
      const { amounts, error } = normalizeEmiAmounts(body.emi_amounts);
      if (error) return res.status(400).json({ error });
      body.emi_amounts = amounts;
      if (amounts) body.emi_count = amounts.length;
    }

    const allowed = ['name', 'level', 'instructor', 'schedule_day', 'schedule_time', 'capacity', 'emi_count', 'emi_amount_cents', 'emi_amounts'];
    const updates = [];
    const params = [];
    for (const key of allowed) {
      if (key in body) {
        params.push(body[key]);
        updates.push(`${key} = $${params.length}`);
      }
    }
    if (!updates.length) return res.status(400).json({ error: 'No updatable fields supplied' });
    params.push(id);
    const { rows } = await db.query(
      `UPDATE courses SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    if (!rows.length) return res.status(404).json({ error: 'Course not found' });
    res.json({ course: rows[0] });
  } catch (err) { next(err); }
});

router.delete('/:id', authRequired, async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { rowCount } = await db.query('DELETE FROM courses WHERE id = $1', [id]);
    if (!rowCount) return res.status(404).json({ error: 'Course not found' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
