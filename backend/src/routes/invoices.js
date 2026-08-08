const express = require('express');
const db = require('../db');
const { authRequired } = require('../middleware/auth');
const { sendInvoiceEmail } = require('../services/mailer');

const router = express.Router();
router.use(authRequired);

// 'overdue' is derived from the due date at read time so it stays accurate
// without a background job: an unpaid invoice past its due date reads 'overdue'.
const DISPLAY_STATUS = `CASE
  WHEN i.status = 'paid' THEN 'paid'
  WHEN i.due_date IS NOT NULL AND i.due_date < CURRENT_DATE THEN 'overdue'
  ELSE 'pending' END`;

router.get('/', async (req, res, next) => {
  try {
    const { student_id } = req.query;
    const where = [];
    const params = [];
    if (student_id) { params.push(parseInt(student_id, 10)); where.push(`i.student_id = $${params.length}`); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const listRes = await db.query(
      `SELECT i.id, i.invoice_number, i.student_id, i.course_id, i.emi_number,
              i.amount_cents, i.issued_at, i.due_date, i.paid_at,
              ${DISPLAY_STATUS} AS status,
              s.full_name AS student_name, s.email AS student_email, s.phone AS student_phone,
              c.name AS course_name,
              (SELECT COUNT(*)::int FROM invoices x
                 WHERE x.student_id = i.student_id AND x.course_id = i.course_id
                   AND x.emi_number IS NOT NULL) AS emi_total
       FROM invoices i
       JOIN students s ON s.id = i.student_id
       LEFT JOIN courses c ON c.id = i.course_id
       ${whereSql}
       ORDER BY i.student_id, i.emi_number NULLS LAST, i.issued_at DESC`,
      params
    );

    const totalsRes = await db.query(
      `SELECT
         COALESCE(SUM(amount_cents) FILTER (WHERE status != 'paid'), 0)::int AS outstanding_cents,
         COALESCE(SUM(amount_cents) FILTER (WHERE status = 'paid'), 0)::int   AS paid_cents,
         COUNT(*) FILTER (WHERE status != 'paid' AND due_date IS NOT NULL AND due_date < CURRENT_DATE)::int AS overdue_count
       FROM invoices`
    );

    res.json({ invoices: listRes.rows, totals: totalsRes.rows[0] });
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const { student_id, amount_cents, due_date, status } = req.body || {};
    if (!student_id || !amount_cents) return res.status(400).json({ error: 'student_id and amount_cents required' });

    // Invoices are generated once a fee/EMI has been collected, so they default to 'paid'.
    const invStatus = status === 'pending' || status === 'overdue' ? status : 'paid';

    const seqRes = await db.query(`SELECT COALESCE(MAX(id),0)+1 AS next FROM invoices`);
    const invoiceNumber = `INV-${String(1000 + seqRes.rows[0].next).padStart(4, '0')}`;

    const { rows } = await db.query(
      `INSERT INTO invoices (invoice_number, student_id, amount_cents, due_date, status, paid_at)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [invoiceNumber, student_id, amount_cents, due_date || null, invStatus, invStatus === 'paid' ? new Date() : null]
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

// Email a generated invoice PDF to the student. The PDF is produced client-side
// (same document the admin downloads) and posted here as base64.
router.post('/:id/email', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { pdf_base64 } = req.body || {};
    if (!pdf_base64) return res.status(400).json({ error: 'pdf_base64 is required' });

    const { rows } = await db.query(
      `SELECT i.invoice_number, s.full_name AS student_name, s.email AS student_email
       FROM invoices i JOIN students s ON s.id = i.student_id
       WHERE i.id = $1`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Invoice not found' });
    const inv = rows[0];
    if (!inv.student_email) {
      return res.status(422).json({ error: 'This student has no email address on file.' });
    }

    const acadRes = await db.query('SELECT name, support_email, support_phone FROM academy_settings WHERE id = 1');
    const academy = acadRes.rows[0] || {};

    const result = await sendInvoiceEmail({
      to: inv.student_email,
      studentName: inv.student_name,
      invoiceNumber: inv.invoice_number,
      academyName: academy.name,
      supportEmail: academy.support_email,
      supportPhone: academy.support_phone,
      pdfBase64: pdf_base64,
    });

    res.json({ ok: true, to: inv.student_email, sent: result.sent });
  } catch (err) { next(err); }
});

module.exports = router;
