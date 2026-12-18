const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');

const config = require('./config');
const { notFound, errorHandler } = require('./middleware/error');

const authRoutes = require('./routes/auth');
const studentsRoutes = require('./routes/students');
const coursesRoutes = require('./routes/courses');
const invoicesRoutes = require('./routes/invoices');
const notificationsRoutes = require('./routes/notifications');
const settingsRoutes = require('./routes/settings');
const studioRoutes = require('./routes/studio');

const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// API responses (especially /api/auth/me) must never be cached by the browser —
// otherwise a stale "logged in" response can be replayed after logout, e.g. on
// back-button navigation.
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use('/api/auth', authRoutes);
app.use('/api/students', studentsRoutes);
app.use('/api/courses', coursesRoutes);
app.use('/api/invoices', invoicesRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/studio', studioRoutes);

// Serve frontend (same origin → no CORS).
const frontendDir = path.resolve(__dirname, '..', '..', 'frontend');

// Prevent admin HTML pages from being stored in the browser cache or bfcache.
// Without this, pressing the back button after logout restores the frozen page
// from bfcache without re-running the auth guard.
app.use('/pages', (req, res, next) => {
  if (req.path.endsWith('.html')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

app.use(express.static(frontendDir));

// 404 for unknown /api/* paths
app.use('/api', notFound);

app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`Music Academy server listening on http://localhost:${config.port}`);
});
