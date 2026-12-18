const nodemailer = require('nodemailer');
const config = require('../config');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!config.smtp.host) {
    console.warn('SMTP_HOST not set — password-reset emails will be logged to console instead of sent.');
    return null;
  }
  const secure = config.smtp.port === 465;
  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure,                 // 465 = implicit TLS; 587 = STARTTLS (below)
    requireTLS: !secure,    // force STARTTLS on 587 so credentials are never sent in clear
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
  return transporter;
}

async function sendResetEmail(to, token) {
  const link = `${config.frontendUrl}/pages/reset-password.html?token=${encodeURIComponent(token)}`;
  const subject = 'Reset your Music Academy password';
  const text = `Someone (hopefully you) requested a password reset.\n\nOpen this link within 1 hour to set a new password:\n${link}\n\nIf you did not request this, you can safely ignore this email.`;
  const html = `<p>Someone (hopefully you) requested a password reset.</p>
<p>Open this link within 1 hour to set a new password:</p>
<p><a href="${link}">${link}</a></p>
<p>If you did not request this, you can safely ignore this email.</p>`;

  const t = getTransporter();
  if (!t) {
    console.log(`[mailer] would send reset email to ${to}: ${link}`);
    return;
  }
  await t.sendMail({ from: config.smtp.from, to, subject, text, html });
}

// Email a generated invoice (PDF attachment) to a student from the academy's
// official address (config.smtp.from). Returns { sent: boolean }.
async function sendInvoiceEmail({ to, studentName, invoiceNumber, academyName, supportEmail, supportPhone, pdfBase64 }) {
  const academy = academyName || 'Seven Stones Studio';
  const subject = `${academy} — Invoice ${invoiceNumber}`;
  const contact = [
    supportEmail ? `Email: ${supportEmail}` : null,
    supportPhone ? `Phone: ${supportPhone}` : null,
  ].filter(Boolean).join('  |  ');

  const text =
    `Dear ${studentName || 'Student'},\n\n` +
    `Please find attached your invoice ${invoiceNumber} from ${academy}. ` +
    `This confirms the payment we have received for your course.\n\n` +
    `If you have any questions about this invoice, please get in touch.\n\n` +
    `Warm regards,\n${academy}\n${contact}`;

  const html =
    `<p>Dear ${studentName || 'Student'},</p>` +
    `<p>Please find attached your invoice <strong>${invoiceNumber}</strong> from <strong>${academy}</strong>. ` +
    `This confirms the payment we have received for your course.</p>` +
    `<p>If you have any questions about this invoice, please get in touch.</p>` +
    `<p>Warm regards,<br>${academy}${contact ? `<br><span style="color:#555">${contact}</span>` : ''}</p>`;

  const t = getTransporter();
  if (!t) {
    console.log(`[mailer] SMTP not configured — would email invoice ${invoiceNumber} to ${to}`);
    return { sent: false };
  }

  await t.sendMail({
    from: config.smtp.from,
    to,
    subject,
    text,
    html,
    attachments: [{
      filename: `${invoiceNumber}.pdf`,
      content: Buffer.from(pdfBase64, 'base64'),
      contentType: 'application/pdf',
    }],
  });
  return { sent: true };
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function rupees(cents) {
  return '₹' + (Number(cents || 0) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Email a studio client invoice (PDF attachment). Replies go to the studio's
// own email when one is set in Studio → Payment Details. Returns { sent }.
async function sendStudioInvoiceEmail({
  to, clientName, invoiceNumber, projectTitle, totalCents, balanceCents, dueDate,
  message, businessName, businessEmail, businessPhone, pdfBase64,
}) {
  const studio = businessName || 'Seven Stones Studio';
  const subject = `${studio} — Invoice ${invoiceNumber}${projectTitle ? ` (${projectTitle})` : ''}`;
  const contact = [
    businessEmail ? `Email: ${businessEmail}` : null,
    businessPhone ? `Phone: ${businessPhone}` : null,
  ].filter(Boolean).join('  |  ');
  const due = dueDate ? new Date(dueDate + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  const balanceLine = balanceCents > 0
    ? `Balance due: ${rupees(balanceCents)}${due ? ` by ${due}` : ''}.`
    : 'This invoice is fully paid — thank you!';

  const text =
    `Dear ${clientName || 'Client'},\n\n` +
    (message ? `${message}\n\n` : '') +
    `Please find attached invoice ${invoiceNumber}${projectTitle ? ` for "${projectTitle}"` : ''} from ${studio}.\n` +
    `Invoice total: ${rupees(totalCents)}\n${balanceLine}\n\n` +
    `Bank / UPI payment details are listed at the bottom of the invoice. Please quote the invoice number with your payment.\n\n` +
    `Warm regards,\n${studio}\n${contact}`;

  const html =
    `<p>Dear ${escapeHtml(clientName || 'Client')},</p>` +
    (message ? `<p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>` : '') +
    `<p>Please find attached invoice <strong>${escapeHtml(invoiceNumber)}</strong>` +
    (projectTitle ? ` for <strong>${escapeHtml(projectTitle)}</strong>` : '') +
    ` from <strong>${escapeHtml(studio)}</strong>.</p>` +
    `<p>Invoice total: <strong>${rupees(totalCents)}</strong><br>${escapeHtml(balanceLine)}</p>` +
    `<p>Bank / UPI payment details are listed at the bottom of the invoice. Please quote the invoice number with your payment.</p>` +
    `<p>Warm regards,<br>${escapeHtml(studio)}${contact ? `<br><span style="color:#555">${escapeHtml(contact)}</span>` : ''}</p>`;

  const t = getTransporter();
  if (!t) {
    console.log(`[mailer] SMTP not configured — would email studio invoice ${invoiceNumber} to ${to}`);
    return { sent: false };
  }

  await t.sendMail({
    from: config.smtp.from,
    replyTo: businessEmail || undefined,
    to,
    subject,
    text,
    html,
    attachments: [{
      filename: `${String(invoiceNumber).replace(/[\/\\]/g, '-')}.pdf`,
      content: Buffer.from(pdfBase64, 'base64'),
      contentType: 'application/pdf',
    }],
  });
  return { sent: true };
}

module.exports = { sendResetEmail, sendInvoiceEmail, sendStudioInvoiceEmail };
