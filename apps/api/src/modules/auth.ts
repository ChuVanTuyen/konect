import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router, type Request, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { HttpError } from '../http.js';

export const signupSchema = z.object({
  email: z.email().max(254).transform(value => value.toLowerCase()),
  displayName: z.string().trim().min(1).max(80),
  password: z.string().min(12).max(128),
});
const loginSchema = signupSchema.pick({ email: true }).extend({ password: z.string().min(1).max(128) });
type User = { id: number; email: string; displayName: string; role: 'admin' | 'member' };
type UserWithPassword = User & { passwordHash: string };
const userFields = 'id, email, display_name AS displayName, role';

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':');
  const key = await deriveKey(password, Buffer.from(salt, 'hex'));
  return timingSafeEqual(key, Buffer.from(hash, 'hex'));
}

const dummyHash = `${'0'.repeat(32)}:${'0'.repeat(128)}`;
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

export function createAuth(database: DatabaseSync, ttlHours: number) {
  const findUser = database.prepare(`SELECT ${userFields}, password_hash AS passwordHash FROM users WHERE email = ?`);
  const insert = database.prepare(`INSERT INTO users(email, display_name, password_hash, role)
    VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING RETURNING ${userFields}`);

  async function createUser(input: z.infer<typeof signupSchema>, role: User['role'] = 'member') {
    const passwordHash = await hashPassword(input.password);
    const user = insert.get(input.email, input.displayName, passwordHash, role) as User | undefined;
    if (!user) throw new HttpError(409, 'EMAIL_IN_USE', 'Email is already registered');
    return user;
  }

  function issueSession(user: User) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + ttlHours * 3600000;
    database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
    database.prepare('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(digest(token), user.id, expiresAt);
    return { user, token, expiresAt: new Date(expiresAt).toISOString() };
  }

  function authenticate(req: Request) {
    const authorization = req.get('authorization');
    if (!authorization) return undefined;
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(authorization);
    if (!match) throw new HttpError(401, 'UNAUTHORIZED', 'Invalid session');
    const tokenHash = digest(match[1]);
    const user = database.prepare(`SELECT u.id, u.email, u.display_name AS displayName, u.role
      FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`)
      .get(tokenHash, Date.now()) as User | undefined;
    if (!user) throw new HttpError(401, 'UNAUTHORIZED', 'Invalid or expired session');
    return { user, tokenHash };
  }

  const requireUser: RequestHandler = (req, res, next) => {
    const session = authenticate(req);
    if (!session) throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
    res.locals.session = session;
    next();
  };
  const requireAdmin: RequestHandler = (_req, res, next) => {
    if (res.locals.session.user.role !== 'admin') throw new HttpError(403, 'FORBIDDEN', 'Administrator access required');
    next();
  };

  const router = Router();
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, _res, next) => next(new HttpError(429, 'RATE_LIMITED', 'Too many authentication attempts')) });
  router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  router.post('/register', authLimiter, async (req, res) => {
    const user = await createUser(signupSchema.parse(req.body));
    res.status(201).json(issueSession(user));
  });
  router.post('/login', authLimiter, async (req, res) => {
    const input = loginSchema.parse(req.body);
    const record = findUser.get(input.email) as UserWithPassword | undefined;
    const valid = await verifyPassword(input.password, record?.passwordHash ?? dummyHash);
    if (!record || !valid) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    const { passwordHash: _, ...user } = record;
    res.json(issueSession(user));
  });
  router.get('/me', requireUser, (_req, res) => res.json(res.locals.session.user));
  router.post('/logout', requireUser, (_req, res) => {
    database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(res.locals.session.tokenHash);
    res.sendStatus(204);
  });
  return { router, createUser, authenticate, requireUser, requireAdmin };
}

export type Auth = ReturnType<typeof createAuth>;
