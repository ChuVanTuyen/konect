import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import { z } from 'zod';
import { idSchema, notFound, pageSchema } from '../http.js';
import type { Auth } from './auth.js';

const postSchema = z.object({
  title: z.string().trim().min(1).max(200),
  excerpt: z.string().trim().min(1).max(1000),
  body: z.string().trim().max(30000).default(''),
});
const fields = 'id, title, excerpt, body, created_at AS createdAt, updated_at AS updatedAt';

export function createPostsRouter(database: DatabaseSync, auth: Auth) {
  const router = Router();
  router.get('/', (req, res) => {
    const { after, limit } = pageSchema.parse(req.query);
    res.json(database.prepare('SELECT id, title, excerpt FROM posts WHERE id > ? ORDER BY id LIMIT ?').all(after, limit));
  });
  router.get('/:id', (req, res) => {
    const post = database.prepare(`SELECT ${fields} FROM posts WHERE id = ?`).get(idSchema.parse(req.params.id));
    if (!post) throw notFound();
    res.json(post);
  });
  router.post('/', auth.requireUser, auth.requireAdmin, (req, res) => {
    const post = postSchema.parse(req.body);
    const created = database.prepare(`INSERT INTO posts(title, excerpt, body) VALUES (?, ?, ?) RETURNING ${fields}`)
      .get(post.title, post.excerpt, post.body);
    res.status(201).json(created);
  });
  router.put('/:id', auth.requireUser, auth.requireAdmin, (req, res) => {
    const id = idSchema.parse(req.params.id);
    const post = postSchema.parse(req.body);
    const updated = database.prepare(`UPDATE posts SET title = ?, excerpt = ?, body = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? RETURNING ${fields}`).get(post.title, post.excerpt, post.body, id);
    if (!updated) throw notFound();
    res.json(updated);
  });
  router.delete('/:id', auth.requireUser, auth.requireAdmin, (req, res) => {
    const result = database.prepare('DELETE FROM posts WHERE id = ?').run(idSchema.parse(req.params.id));
    if (!result.changes) throw notFound();
    res.sendStatus(204);
  });
  return router;
}
