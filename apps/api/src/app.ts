import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import type { DatabaseSync } from 'node:sqlite';
import type { Config } from './config.js';
import { handleError, HttpError, notFound, requestContext } from './http.js';
import { createAuth } from './modules/auth.js';
import { createPostsRouter } from './modules/posts.js';
import { createMessagesRouter } from './modules/messages.js';

export function createApp(config: Config, database: DatabaseSync) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops || false);
  app.use(requestContext);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(cors({ origin: config.origins, exposedHeaders: ['X-Request-Id', 'RateLimit', 'Retry-After'] }));
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'konect-api' }));
  app.get('/api/ready', (_req, res) => {
    try {
      database.prepare('SELECT 1').get();
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });
  app.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, _res, next) => next(new HttpError(429, 'RATE_LIMITED', 'Too many requests')) }));
  app.use(express.json({ limit: '256kb' }));
  const auth = createAuth(database, config.sessionTtlHours);
  app.use('/api/auth', auth.router);
  app.use('/api/posts', createPostsRouter(database, auth));
  app.use('/api/messages', createMessagesRouter(database, auth, config.allowGuestMessages));
  app.get('/api/admin/stats', auth.requireUser, auth.requireAdmin, (_req, res) => {
    res.json(database.prepare(`SELECT (SELECT count(*) FROM users) AS users,
      (SELECT count(*) FROM posts) AS posts, (SELECT count(*) FROM messages) AS messages`).get());
  });
  app.use((_req, _res, next) => next(notFound()));
  app.use(handleError);
  return app;
}
