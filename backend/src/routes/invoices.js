const express = require('express');
const db = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

router.get('/', async (req, res, next) => {
  try {
    const { status, student_id } = req.query;
    const where = [];
    const params = [];
    if (status) { params.push(status); where.push(`i.status = $${params.length}`); }
    if (student_id) { params.push(parseInt(student_id, 10)); where.push(`i.student_id = $${params.length}`); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const listRes = await db.query(
      `SELECT i.*, s.full_name AS student_name
       FROM invoices i JOIN students s ON s.id = i.student_id
       ${whereSql}
       ORDER BY i.issued_at DESC`,
      params
    );

    const totalsRes = await db.query(
      `SELECT
         COALESCE(SUM(CASE WHEN status != 'paid' THEN amount_cents ELSE 0 END), 0)::int AS outstanding_cents,
         COALESCE(SUM(CASE WHEN status = 'paid' THEN amount_cents ELSE 0 END), 0)::int  AS paid_cents,
         COUNT(*) FILTER (WHERE status = 'overdue')::int AS overdue_count
       FROM invoices`
    );

    res.json({ invoices: listRes.rows, totals: totalsRes.rows[0] });
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const { student_id, amount_cents, due_date } = req.body || {};
    if (!student_id || !amount_cents) return res.status(400).json({ error: 'student_id and amount_cents required' });

    const seqRes = await db.query(`SELECT COALESCE(MAX(id),0)+1 AS next FROM invoices`);
    const invoiceNumber = `INV-${String(1000 + seqRes.rows[0].next).padStart(4, '0')}`;

    const { rows } = await db.query(
      `INSERT INTO invoices (invoice_number, student_id, amount_cents, due_date)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [invoiceNumber, student_id, amount_cents, due_date || null]
    );
    res.status(201).json({ invoice: rows[0] });
  } catch (err) { next(err); }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const allowed = ['status', 'amount_cents', 'due_date'];
    const updates = [];
    const params = [];
    for (const key of allowed) {
      if (key in req.body) {
        params.push(req.body[key]);
        updates.push(`${key} = $${params.length}`);
      }
    }
    if (req.body.status === 'paid') {
      updates.push(`paid_at = NOW()`);
    }
    if (!updates.length) return res.status(400).json({ error: 'No updatable fields supplied' });
    params.push(id);
    const { rows } = await db.query(
      `UPDATE invoices SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    if (!rows.length) return res.status(404).json({ error: 'Invoice not found' });
    res.json({ invoice: rows[0] });
  } catch (err) { next(err); }
});

module.exports = router;
