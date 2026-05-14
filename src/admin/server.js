'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const jwt = require('jsonwebtoken');

const config = require('../config');
const logger = require('../infra/logger');
const userRepo = require('../repositories/userRepo');
const itemRepo = require('../repositories/itemRepo');
const usageRepo = require('../repositories/usageRepo');
const activityRepo = require('../repositories/activityRepo');
const { query } = require('../infra/db/pool');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());

// ---- Auth ----
function sign(username) {
  return jwt.sign({ u: username }, config.admin.jwtSecret, { expiresIn: '12h' });
}
function authMw(req, res, next) {
  const h = req.headers.authorization || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!tok) return res.status(401).json({ error: 'unauthorized' });
  try { req.admin = jwt.verify(tok, config.admin.jwtSecret); next(); }
  catch (e) { return res.status(401).json({ error: 'invalid_token' }); }
}

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  if (username !== config.admin.username || password !== config.admin.password) {
    return res.status(401).json({ error: 'bad_credentials' });
  }
  res.json({ token: sign(username) });
});

// ---- Stats endpoints ----
app.get('/api/stats/overview', authMw, async (req, res) => {
  const users = await userRepo.countAll();
  const items = await itemRepo.totalCount();
  const usage = await usageRepo.globalStats();
  const { rows: activeToday } = await query(`
    SELECT COUNT(DISTINCT user_id)::int AS c
    FROM activity_log WHERE created_at >= NOW() - INTERVAL '24 hours'
  `);
  const { rows: premium } = await query(
    `SELECT COUNT(*)::int AS c FROM users WHERE plan = 'premium'`
  );
  res.json({
    users,
    items,
    activeToday: activeToday[0].c,
    premium: premium[0].c,
    aiUsage: usage,
  });
});

app.get('/api/stats/daily', authMw, async (req, res) => {
  const days = parseInt(req.query.days || '14', 10);
  const series = await activityRepo.dailyCounts(days);
  res.json(series);
});

app.get('/api/stats/kinds', authMw, async (req, res) => {
  const { rows } = await query(`
    SELECT kind, COUNT(*)::int AS c FROM items
    WHERE status = 'active'
    GROUP BY kind ORDER BY c DESC
  `);
  res.json(rows);
});

app.get('/api/users', authMw, async (req, res) => {
  const limit = Math.min(200, parseInt(req.query.limit || '50', 10));
  const offset = parseInt(req.query.offset || '0', 10);
  const { rows } = await query(`
    SELECT u.id, u.telegram_id, u.username, u.first_name, u.plan, u.is_blocked,
           u.created_at, u.last_seen_at,
           (SELECT COUNT(*)::int FROM items i WHERE i.user_id = u.id AND i.status='active') AS items
    FROM users u
    ORDER BY u.created_at DESC
    LIMIT $1 OFFSET $2
  `, [limit, offset]);
  res.json(rows);
});

app.post('/api/users/:id/block', authMw, async (req, res) => {
  await userRepo.setBlocked(parseInt(req.params.id, 10), true);
  res.json({ ok: true });
});
app.post('/api/users/:id/unblock', authMw, async (req, res) => {
  await userRepo.setBlocked(parseInt(req.params.id, 10), false);
  res.json({ ok: true });
});
app.post('/api/users/:id/plan', authMw, async (req, res) => {
  const { plan } = req.body || {};
  if (!['free','premium'].includes(plan)) return res.status(400).json({ error: 'bad_plan' });
  await userRepo.setPlan(parseInt(req.params.id, 10), plan);
  res.json({ ok: true });
});

app.get('/api/activity', authMw, async (req, res) => {
  const limit = Math.min(200, parseInt(req.query.limit || '50', 10));
  const rows = await activityRepo.recent(limit);
  res.json(rows);
});

// ---- Static SPA ----
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(config.admin.port, () => {
  logger.info({ port: config.admin.port }, '🛠 admin dashboard up');
});
