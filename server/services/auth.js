import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { getDb } from '../db/index.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

export function sanitizeUser(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.created_at,
  };
}

export function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export function resolveUserFromToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const db = getDb();
    const row = db
      .prepare('SELECT id, email, name, role, created_at FROM users WHERE id = ?')
      .get(payload.sub);
    return row ? sanitizeUser(row) : null;
  } catch {
    return null;
  }
}

export function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  req.user = resolveUserFromToken(token);
  next();
}

export function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  const user = resolveUserFromToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Provide a valid Bearer token.' });
  }
  req.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  const token = extractBearerToken(req);
  const user = resolveUserFromToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin role required for this action.' });
  }
  req.user = user;
  next();
}

export function signupUser({ email, password, name }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  const rawPassword = String(password || '');

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { status: 400, error: 'A valid email address is required.' };
  }
  if (rawPassword.length < 6) {
    return { status: 400, error: 'Password must be at least 6 characters long.' };
  }
  if (cleanName.length < 2 || cleanName.length > 60) {
    return { status: 400, error: 'Name must be between 2 and 60 characters.' };
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    return { status: 409, error: 'An account with this email already exists.' };
  }

  // Always enforce 'fan' role on public signup — ignore any client-supplied role
  const id = crypto.randomUUID();
  const hash = bcrypt.hashSync(rawPassword, 10);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, email, name, password_hash, role, created_at)
     VALUES (?, ?, ?, ?, 'fan', ?)`
  ).run(id, cleanEmail, cleanName, hash, now);

  const user = { id, email: cleanEmail, name: cleanName, role: 'fan', createdAt: now };
  return { status: 201, token: signToken(user), user };
}

export function loginUser({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (!cleanEmail || !rawPassword) {
    return { status: 400, error: 'Email and password are required.' };
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, email, name, password_hash, role, created_at FROM users WHERE email = ?')
    .get(cleanEmail);
  if (!row || !bcrypt.compareSync(rawPassword, row.password_hash)) {
    return { status: 401, error: 'Invalid email or password.' };
  }

  const user = sanitizeUser(row);
  return { status: 200, token: signToken(user), user };
}
