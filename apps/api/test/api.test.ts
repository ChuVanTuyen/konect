import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/database.js';
import { createAuth } from '../src/modules/auth.js';

const config = loadConfig({ NODE_ENV: 'test', ALLOW_GUEST_MESSAGES: 'false' });
async function withApi(run: (request: (path: string, options?: RequestInit) => Promise<Response>) => Promise<void>) {
  const db = openDatabase(':memory:');
  await createAuth(db, 24).createUser({ email: 'admin@example.com', displayName: 'Admin', password: 'admin-password-123' }, 'admin');
  const server = createApp(config, db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  try {
    await run((path, options) => fetch(`http://127.0.0.1:${address.port}/api${path}`, options));
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    db.close();
  }
}
const json = (body: unknown, token?: string, method = 'POST'): RequestInit => ({
  method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(body),
});

test('health, validation, authentication, authorization and moderation', async () => {
  await withApi(async request => {
    assert.equal((await request('/health')).status, 200);
    assert.equal((await request('/ready')).status, 200);
    assert.equal((await request('/posts?limit=101')).status, 400);
    assert.equal((await request('/missing')).status, 404);
    assert.equal((await request('/messages', json({ author: 'Guest', text: 'Hello' }))).status, 401);
    const registration = await request('/auth/register', json({
      email: 'Member@example.com', displayName: 'Member', password: 'member-password-123', role: 'admin',
    }));
    assert.equal(registration.status, 201);
    const member = await registration.json() as { token: string; user: { role: string } };
    assert.equal(member.user.role, 'member');
    assert.equal((await request('/auth/register', json({
      email: 'member@example.com', displayName: 'Duplicate', password: 'member-password-123',
    }))).status, 409);
    assert.equal((await request('/admin/stats', { headers: { Authorization: `Bearer ${member.token}` } })).status, 403);
    const messageResponse = await request('/messages', json({ author: 'Admin', text: ' Hello ' }, member.token));
    assert.equal(messageResponse.status, 201);
    const message = await messageResponse.json() as { id: number; author: string; text: string };
    assert.equal(message.author, 'Member');
    assert.equal(message.text, 'Hello');
    assert.deepEqual(await (await request('/messages?after=1')).json(), [message]);
    assert.equal((await request('/auth/login', json({ email: 'admin@example.com', password: 'wrong' }))).status, 401);
    const admin = await (await request('/auth/login', json({ email: 'admin@example.com', password: 'admin-password-123' }))).json() as { token: string };
    const adminHeaders = { Authorization: `Bearer ${admin.token}` };
    const created = await request('/posts', json({ title: 'New', excerpt: 'Description', body: 'Content' }, admin.token));
    assert.equal(created.status, 201);
    const post = await created.json() as { id: number };
    assert.equal((await request(`/posts/${post.id}`)).status, 200);
    assert.equal((await request(`/posts/${post.id}`, json({ title: 'Updated', excerpt: 'Description' }, admin.token, 'PUT'))).status, 200);
    assert.equal((await request('/admin/stats', { headers: adminHeaders })).status, 200);
    assert.equal((await request(`/posts/${post.id}`, { method: 'DELETE', headers: adminHeaders })).status, 204);
    assert.equal((await request(`/messages/${message.id}`, { method: 'DELETE', headers: adminHeaders })).status, 204);
    assert.equal((await request('/auth/logout', { method: 'POST', headers: adminHeaders })).status, 204);
    assert.equal((await request('/auth/me', { headers: adminHeaders })).status, 401);
    assert.equal((await request('/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' })).status, 400);
  });
});

test('database persists messages and migrations seed once', () => {
  const directory = mkdtempSync(join(tmpdir(), 'konect-test-'));
  try {
    const path = join(directory, 'test.sqlite');
    let db = openDatabase(path);
    db.prepare('INSERT INTO messages(author, text) VALUES (?, ?)').run('Guest', 'Persistent message');
    db.close();
    db = openDatabase(path);
    try {
      assert.equal(db.prepare('SELECT count(*) AS count FROM messages').get()?.count, 2);
      assert.equal(db.prepare('SELECT count(*) AS count FROM posts').get()?.count, 1);
    } finally {
      db.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('development guest mode preserves the existing chat contract', async () => {
  const db = openDatabase(':memory:');
  const server = createApp(loadConfig({ NODE_ENV: 'development' }), db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/messages`, json({ author: ' Guest ', text: ' Hello ' }));
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { id: 2, author: 'Guest', text: 'Hello' });
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    db.close();
  }
});
