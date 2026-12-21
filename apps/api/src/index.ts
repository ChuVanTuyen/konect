import 'dotenv/config';
import cors from 'cors';
import express from 'express';

const app = express();
const port = Number(process.env.PORT || 4000);
const origins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173,http://localhost:4200').split(',').map(value => value.trim());
app.use(cors({ origin: origins }));
app.use(express.json({ limit: '100kb' }));

const posts = [{ id: 1, title: 'Welcome to Konect', excerpt: 'Your community starts here.' }];
const messages: { id: number; author: string; text: string }[] = [{ id: 1, author: 'Konect', text: 'Welcome to the conversation!' }];
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'konect-api' }));
app.get('/api/posts', (_req, res) => res.json(posts));
app.get('/api/messages', (_req, res) => res.json(messages));
app.post('/api/messages', (req, res) => {
  const { author, text } = req.body ?? {};
  if (typeof author !== 'string' || typeof text !== 'string' || !author.trim() || !text.trim() || author.length > 80 || text.length > 2000) {
    res.status(400).json({ error: 'Author and message are required (maximum 80 and 2000 characters).' });
    return;
  }
  const message = { id: (messages.at(-1)?.id ?? 0) + 1, author: author.trim(), text: text.trim() };
  messages.push(message);
  res.status(201).json(message);
});
app.listen(port, () => console.log(`Konect API listening on http://localhost:${port}`));
