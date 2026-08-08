const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const db = require('../db');
const config = require('../config');
const { authRequired, adminRequired } = require('../middleware/auth');
const { sendResetEmail } = require('../services/mailer');

const router = express.Router();

function setAuthCookie(res, managerId) {
  const token = jwt.sign({ sub: managerId }, config.jwtSecret, { expiresIn: '24h' });
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv === 'production',
    maxAge: 24 * 60 * 60 * 1000,
  });
}

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const { rows } = await db.query(
      'SELECT id, email, full_name, password_hash, is_admin, theme_color FROM managers WHERE email = $1',
      [email]
    );
    const manager = rows[0];
    if (!manager) return res.status(401).json({ error: 'Invalid credentials' });

    const ok = await bcrypt.compare(password, manager.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    setAuthCookie(res, manager.id);
    res.json({ manager: { id: manager.id, email: manager.email, full_name: manager.full_name, is_admin: manager.is_admin, theme_color: manager.theme_color } });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  // Must match the attributes used in setAuthCookie, or some browsers won't
  // recognize this as the same cookie and will leave the original in place.
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv === 'production',
  });
  res.json({ ok: true });
});

router.get('/me', authRequired, (req, res) => {
  res.json({ manager: req.user });
});

// List managers (for the Settings team UI). Admin only.
router.get('/managers', authRequired, adminRequired, async (req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT id, email, full_name, created_at FROM managers ORDER BY created_at ASC'
    );
    res.json({ managers: rows });
  } catch (err) {
    next(err);
  }
});

// Create a new manager. Admin only.
router.post('/managers', authRequired, adminRequired, async (req, res, next) => {
  try {
    const { email, full_name, password, phone } = req.body || {};
    if (!email || !full_name || !password) {
      return res.status(400).json({ error: 'Email, full name, and password are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const hash = await bcrypt.hash(password, 10);
    try {
      const { rows } = await db.query(
        `INSERT INTO managers (email, password_hash, full_name, phone)
         VALUES ($1, $2, $3, $4) RETURNING id, email, full_name`,
        [email, hash, full_name, phone || null]
      );
      res.status(201).json({ manager: rows[0] });
    } catch (dbErr) {
      if (dbErr.code === '23505') return res.status(409).json({ error: 'A manager with that email already exists' });
      throw dbErr;
    }
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ error: 'Email required' });

    const { rows } = await db.query('SELECT id FROM managers WHERE email = $1', [email]);
    const manager = rows[0];
    if (manager) {
      const plain = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(plain).digest('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await db.query(
        `INSERT INTO password_resets (manager_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
        [manager.id, tokenHash, expiresAt]
      );

      try {
        await sendResetEmail(email, plain);
      } catch (mailErr) {
        console.error('Failed to send reset email:', mailErr.message);
      }
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password } = req.body || {};
    if (!token || !password) return res.status(400).json({ error: 'Token and password required' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const { rows } = await db.query(
      `SELECT id, manager_id FROM password_resets
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()`,
      [tokenHash]
    );
    const reset = rows[0];
    if (!reset) return res.status(400).json({ error: 'Invalid or expired token' });

    const hash = await bcrypt.hash(password, 10);
    await db.query('UPDATE managers SET password_hash = $1 WHERE id = $2', [hash, reset.manager_id]);
    await db.query('UPDATE password_resets SET used_at = NOW() WHERE id = $1', [reset.id]);

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
