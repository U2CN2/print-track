require('dotenv').config();
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');
const db = require('./database');

const secret = process.env.SESSION_SECRET;
if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');

const app = express();
app.use(express.json());
app.use(express.static('public'));
app.use(session({
  secret,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 1000 }
}));

// Extension: slow down password guessing (only failed attempts count).
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 5, skipSuccessfulRequests: true,
  message: { error: 'Too many failed logins. Try again in 15 minutes.' }
});

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Please sign in' });
  next();
}

const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;

app.post('/api/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (!text(name, 50)) return res.status(400).json({ error: 'Name is required (max 50)' });
    if (!text(email, 100) || !/^\S+@\S+\.\S+$/.test(email.trim()))
      return res.status(400).json({ error: 'Enter a valid email' });
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72)
      return res.status(400).json({ error: 'Password must be 8 to 72 characters' });
    const hash = await bcrypt.hash(password, 10);
    db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
      .run(name.trim(), email.trim().toLowerCase(), hash);
    res.status(201).json({ message: 'Account created. You can sign in now.' });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE')
      return res.status(409).json({ error: 'Email already registered' });
    next(err);
  }
});

app.post('/api/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string')
      return res.status(400).json({ error: 'Email and password are required' });
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      return res.status(401).json({ error: 'Invalid email or password' });
    // New session ID on login prevents session fixation.
    req.session.regenerate(err => {
      if (err) return next(err);
      req.session.userId = user.id;
      res.json({ name: user.name });
    });
  } catch (err) { next(err); }
});

app.post('/api/logout', requireAuth, (req, res, next) => {
  req.session.destroy(err => {
    if (err) return next(err);
    res.clearCookie('connect.sid');
    res.json({ message: 'Signed out' });
  });
});

app.get('/api/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT name FROM users WHERE id = ?').get(req.session.userId);
  res.json(user);
});

const STATUSES = ['queued', 'printing', 'done', 'failed'];
function readJob(body = {}) {
  const { title, printer_id, material, status } = body;
  if (!text(title, 100) || !Number.isInteger(Number(printer_id)) || !text(material, 30) || !STATUSES.includes(status)) return null;
  return [title.trim(), Number(printer_id), material.trim(), status];
}
// A job may only point at a printer that belongs to the signed-in user.
const ownsPrinter = (req, id) =>
  db.prepare('SELECT 1 FROM printers WHERE id = ? AND owner_id = ?').get(id, req.session.userId);

app.get('/api/printers', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT id, name FROM printers WHERE owner_id = ?').all(req.session.userId));
});

app.post('/api/printers', requireAuth, (req, res) => {
  const { name } = req.body || {};
  if (!text(name, 50)) return res.status(400).json({ error: 'Printer name is required (max 50)' });
  const info = db.prepare('INSERT INTO printers (owner_id, name) VALUES (?, ?)').run(req.session.userId, name.trim());
  res.status(201).json({ id: info.lastInsertRowid, message: 'Printer added' });
});

const findJob = req =>
  db.prepare('SELECT * FROM jobs WHERE id = ? AND owner_id = ?').get(req.params.id, req.session.userId);

app.get('/api/jobs', requireAuth, (req, res) => {
  res.json(db.prepare(`SELECT jobs.*, printers.name AS printer FROM jobs
    JOIN printers ON printers.id = jobs.printer_id WHERE jobs.owner_id = ? ORDER BY jobs.id DESC`).all(req.session.userId));
});

app.get('/api/jobs/:id', requireAuth, (req, res) => {
  const job = findJob(req);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json(job);
});

app.post('/api/jobs', requireAuth, (req, res) => {
  const values = readJob(req.body);
  if (!values) return res.status(400).json({ error: 'Fill in every field correctly' });
  if (!ownsPrinter(req, values[1])) return res.status(404).json({ error: 'Printer not found' });
  // owner_id comes from the session, never from the browser.
  const info = db.prepare('INSERT INTO jobs (owner_id, title, printer_id, material, status) VALUES (?, ?, ?, ?, ?)')
    .run(req.session.userId, ...values);
  res.status(201).json({ id: info.lastInsertRowid });
});

app.put('/api/jobs/:id', requireAuth, (req, res) => {
  const values = readJob(req.body);
  if (!values) return res.status(400).json({ error: 'Fill in every field correctly' });
  if (!ownsPrinter(req, values[1])) return res.status(404).json({ error: 'Printer not found' });
  const info = db.prepare('UPDATE jobs SET title = ?, printer_id = ?, material = ?, status = ? WHERE id = ? AND owner_id = ?')
    .run(...values, req.params.id, req.session.userId);
  if (!info.changes) return res.status(404).json({ error: 'Job not found' });
  res.json({ message: 'Job updated' });
});

app.delete('/api/jobs/:id', requireAuth, (req, res) => {
  const info = db.prepare('DELETE FROM jobs WHERE id = ? AND owner_id = ?').run(req.params.id, req.session.userId);
  if (!info.changes) return res.status(404).json({ error: 'Job not found' });
  res.json({ message: 'Job deleted' });
});

app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.status(404).send('<h1>Page not found</h1><img src="https://http.cat/404" alt="404 cat"><p><a href="/">Back home</a></p>');
});
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err.message);
  res.status(500).json({ error: 'Server error' });
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Running on http://localhost:${port}`));
}
module.exports = app;
