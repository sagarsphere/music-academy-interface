// Shared EMI schedule helpers used by registration, seed, and migrations.
//
// An enrollment's fee plan lives on its course (emi_count installments of
// emi_amount_cents each). When a student enrolls we materialise that plan into
// individual invoice rows — one per installment — with due dates spaced one
// month apart starting from the registration date. Installments are created as
// 'pending'; the admin marks each 'paid' (which is when the PDF invoice is
// generated, since an invoice means the money was received).

function addMonths(date, n) {
  const d = new Date(date);
  const day = d.getDate();
  d.setMonth(d.getMonth() + n);
  // Guard month overflow, e.g. Jan 31 + 1 month should land on the last of Feb.
  if (d.getDate() < day) d.setDate(0);
  return d;
}

function toYMD(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// invoice_number is just a unique, human-friendly label. MAX(id)+1 is fine at
// this app's scale; the UNIQUE constraint protects against any race.
async function nextInvoiceNumber(client) {
  const r = await client.query('SELECT COALESCE(MAX(id),0)+1 AS next FROM invoices');
  return `INV-${String(1000 + r.rows[0].next).padStart(4, '0')}`;
}

// Resolve a course's plan into an array of per-installment amounts (cents).
// Custom emi_amounts wins; otherwise the uniform emi_amount_cents repeated.
function resolveInstallmentAmounts({ emiCount, emiAmountCents, emiAmounts }) {
  if (Array.isArray(emiAmounts) && emiAmounts.length) {
    return emiAmounts.map((c) => parseInt(c, 10)).filter((c) => Number.isFinite(c) && c > 0);
  }
  const count = parseInt(emiCount, 10);
  const amount = parseInt(emiAmountCents, 10);
  if (!count || count < 1 || !amount || amount <= 0) return [];
  return Array.from({ length: count }, () => amount);
}

// Materialise the EMI installments for one enrollment. Idempotent: if this
// enrollment already has scheduled installments, nothing is created.
// Must be called inside a transaction (pass the client).
async function generateEmiSchedule(client, { studentId, courseId, regDate, emiCount, emiAmountCents, emiAmounts }) {
  if (!courseId) return [];
  const amounts = resolveInstallmentAmounts({ emiCount, emiAmountCents, emiAmounts });
  if (!amounts.length) return [];

  const existing = await client.query(
    'SELECT 1 FROM invoices WHERE student_id = $1 AND course_id = $2 AND emi_number IS NOT NULL LIMIT 1',
    [studentId, courseId]
  );
  if (existing.rowCount) return [];

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const created = [];
  for (let i = 1; i <= amounts.length; i++) {
    const due = addMonths(new Date(regDate), i - 1);
    const status = due < today ? 'overdue' : 'pending';
    const number = await nextInvoiceNumber(client);
    const r = await client.query(
      `INSERT INTO invoices (invoice_number, student_id, course_id, emi_number, amount_cents, status, due_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [number, studentId, courseId, i, amounts[i - 1], status, toYMD(due)]
    );
    created.push(r.rows[0]);
  }
  return created;
}

module.exports = { addMonths, toYMD, nextInvoiceNumber, generateEmiSchedule, resolveInstallmentAmounts };
