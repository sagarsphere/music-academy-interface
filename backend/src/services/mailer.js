const nodemailer = require('nodemailer');
const config = require('../config');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!config.smtp.host) {
    console.warn('SMTP_HOST not set — password-reset emails will be logged to console instead of sent.');
    return null;
  }
  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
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

module.exports = { sendResetEmail };
