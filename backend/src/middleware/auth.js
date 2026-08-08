const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');

async function authRequired(req, res, next) {
  const token = req.cookies && req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const { rows } = await db.query(
      'SELECT id, email, full_name, phone, is_admin, theme_color FROM managers WHERE id = $1',
      [payload.sub]
    );
    if (!rows.length) return res.status(401).json({ error: 'Not authenticated' });
    req.user = rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
}

// Must run after authRequired. Restricts a route to admin managers.
function adminRequired(req, res, next) {
  if (!req.user || !req.user.is_admin) {
    return res.status(403).json({ error: 'Administrator access required' });
  }
  next();
}

module.exports = { authRequired, adminRequired };
