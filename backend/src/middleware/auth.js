const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');

async function authRequired(req, res, next) {
  const token = req.cookies && req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const { rows } = await db.query(
      'SELECT id, email, full_name, phone FROM managers WHERE id = $1',
      [payload.sub]
    );
    if (!rows.length) return res.status(401).json({ error: 'Not authenticated' });
    req.user = rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
}

module.exports = { authRequired };
