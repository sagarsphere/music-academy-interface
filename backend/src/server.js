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

const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.use('/api/auth', authRoutes);
app.use('/api/students', studentsRoutes);
app.use('/api/courses', coursesRoutes);
app.use('/api/invoices', invoicesRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/settings', settingsRoutes);

// Serve frontend (same origin → no CORS).
const frontendDir = path.resolve(__dirname, '..', '..', 'frontend');
app.use(express.static(frontendDir));

// 404 for unknown /api/* paths
app.use('/api', notFound);

app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`Music Academy server listening on http://localhost:${config.port}`);
});
