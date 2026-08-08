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

module.exports = { sendResetEmail, sendInvoiceEmail };
