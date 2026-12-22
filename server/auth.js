import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { getDb, isUniqueConstraintError } from './db.js';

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

export async function resolveUserFromToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const db = await getDb();
    const row = await db.get(
      'SELECT id, email, name, role, created_at FROM users WHERE id = ?',
      [payload.sub]
    );
    return row ? sanitizeUser(row) : null;
  } catch {
    return null;
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    req.user = await resolveUserFromToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    const user = await resolveUserFromToken(token);
    if (!user) {
      return res
        .status(401)
        .json({ error: 'Authentication required. Provide a valid Bearer token.' });
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAdmin(req, res, next) {
  try {
    const token = extractBearerToken(req);
    const user = await resolveUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin role required for this action.' });
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function signupUser({ email, password, name }) {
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

  const db = await getDb();
  const existing = await db.get('SELECT id FROM users WHERE email = ?', [cleanEmail]);
  if (existing) {
    return { status: 409, error: 'An account with this email already exists.' };
  }

  // Always enforce 'fan' role on public signup — ignore any client-supplied role
  const id = crypto.randomUUID();
  const hash = await bcrypt.hash(rawPassword, 10);
  const now = new Date().toISOString();

  try {
    await db.run(
      `INSERT INTO users (id, email, name, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, 'fan', ?)`,
      [id, cleanEmail, cleanName, hash, now]
    );
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return { status: 409, error: 'An account with this email already exists.' };
    }
    throw err;
  }

  const user = { id, email: cleanEmail, name: cleanName, role: 'fan', createdAt: now };
  return { status: 201, token: signToken(user), user };
}

export async function loginUser({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  if (!cleanEmail || !rawPassword) {
    return { status: 400, error: 'Email and password are required.' };
  }

  const db = await getDb();
  const row = await db.get(
    'SELECT id, email, name, password_hash, role, created_at FROM users WHERE email = ?',
    [cleanEmail]
  );
  if (!row || !(await bcrypt.compare(rawPassword, row.password_hash))) {
    return { status: 401, error: 'Invalid email or password.' };
  }

  const user = sanitizeUser(row);
  return { status: 200, token: signToken(user), user };
}
