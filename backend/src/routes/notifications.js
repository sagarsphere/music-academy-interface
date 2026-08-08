const express = require('express');
const db = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

router.get('/', async (req, res, next) => {
  try {
    const filter = req.query.filter || 'all';
    const where = ['manager_id = $1'];
    const params = [req.user.id];

    if (filter === 'unread') where.push('read_at IS NULL');
    else if (filter === 'important') where.push(`priority = 'high'`);
    else if (filter === 'system') where.push(`type = 'system'`);

    const listRes = await db.query(
      `SELECT * FROM notifications WHERE ${where.join(' AND ')} ORDER BY created_at DESC`,
      params
    );
    const unreadRes = await db.query(
      `SELECT COUNT(*)::int AS unread_count FROM notifications WHERE manager_id = $1 AND read_at IS NULL`,
      [req.user.id]
    );

    res.json({ notifications: listRes.rows, unread_count: unreadRes.rows[0].unread_count });
  } catch (err) { next(err); }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { rows } = await db.query(
      `UPDATE notifications SET read_at = NOW() WHERE id = $1 AND manager_id = $2 RETURNING *`,
      [id, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Notification not found' });
    res.json({ notification: rows[0] });
  } catch (err) { next(err); }
});

router.patch('/all/read', async (req, res, next) => {
  try {
    const { rowCount } = await db.query(
      `UPDATE notifications SET read_at = NOW() WHERE manager_id = $1 AND read_at IS NULL`,
      [req.user.id]
    );
    res.json({ updated: rowCount });
  } catch (err) { next(err); }
});

router.delete('/all', async (req, res, next) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin access required' });
  try {
    const { rowCount } = await db.query(
      `DELETE FROM notifications WHERE manager_id = $1`,
      [req.user.id]
    );
    res.json({ deleted: rowCount });
  } catch (err) { next(err); }
});

module.exports = router;
