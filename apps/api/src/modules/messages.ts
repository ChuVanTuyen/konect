import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { HttpError, idSchema, notFound, pageSchema } from '../http.js';
import type { Auth } from './auth.js';

const textSchema = z.object({ text: z.string().trim().min(1).max(2000) });
const guestSchema = textSchema.extend({ author: z.string().trim().min(1).max(80) });

export function createMessagesRouter(database: DatabaseSync, auth: Auth, allowGuests: boolean) {
  const router = Router();
  router.get('/', (req, res) => {
    const { after, limit } = pageSchema.parse(req.query);
    const messages = req.query.after === undefined
      ? database.prepare('SELECT id, author, text FROM (SELECT id, author, text FROM messages ORDER BY id DESC LIMIT ?) ORDER BY id').all(limit)
      : database.prepare('SELECT id, author, text FROM messages WHERE id > ? ORDER BY id LIMIT ?').all(after, limit);
    res.json(messages);
  });

  const writeLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, _res, next) => next(new HttpError(429, 'RATE_LIMITED', 'Too many messages')) });

  router.post('/', writeLimiter, (req, res) => {
    const session = auth.authenticate(req);
    if (!session && !allowGuests) throw new HttpError(401, 'UNAUTHORIZED', 'Authentication required');
    const input = session
      ? { ...textSchema.parse(req.body), author: session.user.displayName }
      : guestSchema.parse(req.body);
    const message = database.prepare('INSERT INTO messages(user_id, author, text) VALUES (?, ?, ?) RETURNING id, author, text')
      .get(session?.user.id ?? null, input.author, input.text);
    res.status(201).json(message);
  });
  router.delete('/:id', auth.requireUser, auth.requireAdmin, (req, res) => {
    const result = database.prepare('DELETE FROM messages WHERE id = ?').run(idSchema.parse(req.params.id));
    if (!result.changes) throw notFound();
    res.sendStatus(204);
  });
  return router;
}
