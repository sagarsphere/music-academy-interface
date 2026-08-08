const express = require('express');
const bcrypt = require('bcrypt');
const db = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

router.get('/', async (req, res, next) => {
  try {
    const academyRes = await db.query('SELECT * FROM academy_settings WHERE id = 1');
    res.json({
      academy: academyRes.rows[0] || null,
      manager: req.user,
    });
  } catch (err) { next(err); }
});

router.patch('/', async (req, res, next) => {
  try {
    const { academy, manager } = req.body || {};

    if (academy) {
      // Academy-wide settings are admin-only; personal settings (below) are not.
      if (!req.user.is_admin) {
        return res.status(403).json({ error: 'Only an administrator can change academy settings' });
      }
      const allowed = ['name', 'support_email', 'support_phone', 'primary_color'];
      const updates = [];
      const params = [];
      for (const key of allowed) {
        if (key in academy) {
          params.push(academy[key]);
          updates.push(`${key} = $${params.length}`);
        }
      }
      if (updates.length) {
        // upsert singleton row
        const existing = await db.query('SELECT id FROM academy_settings WHERE id = 1');
        if (existing.rows.length) {
          await db.query(`UPDATE academy_settings SET ${updates.join(', ')} WHERE id = 1`, params);
        } else {
          await db.query(
            `INSERT INTO academy_settings (id, name, support_email, support_phone, primary_color)
             VALUES (1, $1, $2, $3, $4)`,
            [academy.name || 'Music Academy', academy.support_email || null, academy.support_phone || null, academy.primary_color || null]
          );
        }
      }
    }

    if (manager) {
      // A manager may always edit their own profile, contact details and theme.
      const allowed = ['full_name', 'phone', 'theme_color'];
      const updates = [];
      const params = [];
      for (const key of allowed) {
        if (key in manager) {
          params.push(manager[key]);
          updates.push(`${key} = $${params.length}`);
        }
      }

      if (manager.password) {
        if (!manager.current_password) {
          return res.status(400).json({ error: 'current_password required to change password' });
        }
        const { rows } = await db.query('SELECT password_hash FROM managers WHERE id = $1', [req.user.id]);
        const ok = await bcrypt.compare(manager.current_password, rows[0].password_hash);
        if (!ok) return res.status(400).json({ error: 'Current password is incorrect' });
        if (manager.password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
        const hash = await bcrypt.hash(manager.password, 10);
        params.push(hash);
        updates.push(`password_hash = $${params.length}`);
      }

      if (updates.length) {
        params.push(req.user.id);
        await db.query(`UPDATE managers SET ${updates.join(', ')} WHERE id = $${params.length}`, params);
      }
    }

    const academyRes = await db.query('SELECT * FROM academy_settings WHERE id = 1');
    const managerRes = await db.query('SELECT id, email, full_name, phone, is_admin, theme_color FROM managers WHERE id = $1', [req.user.id]);
    res.json({ academy: academyRes.rows[0] || null, manager: managerRes.rows[0] });
  } catch (err) { next(err); }
});

module.exports = router;
