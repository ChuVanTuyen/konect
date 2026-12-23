import { randomUUID } from 'node:crypto';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { z } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export const requestContext: RequestHandler = (req, res, next) => {
  const requestId = randomUUID();
  const start = performance.now();
  res.setHeader('X-Request-Id', requestId);
  res.locals.requestId = requestId;
  res.on('finish', () => {
    console.log(JSON.stringify({ event: 'http_request', requestId, method: req.method,
      path: req.route ? req.baseUrl + req.route.path : req.path, status: res.statusCode, durationMs: Math.round(performance.now() - start) }));
  });
  next();
};

export const handleError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) return next(error);
  const requestId = res.locals.requestId;
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: 'Invalid request', code: 'VALIDATION_ERROR', requestId,
      details: error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })) });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message, code: error.code, requestId });
    return;
  }
  if (typeof error === 'object' && error !== null && 'type' in error) {
    if (error.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Malformed JSON', code: 'INVALID_JSON', requestId });
      return;
    }
    if (error.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request body too large', code: 'BODY_TOO_LARGE', requestId });
      return;
    }
    if (error.type === 'encoding.unsupported' || error.type === 'charset.unsupported') {
      res.status(415).json({ error: 'Unsupported request encoding', code: 'UNSUPPORTED_ENCODING', requestId });
      return;
    }
  }
  console.error(JSON.stringify({ event: 'request_error', requestId,
    message: error instanceof Error ? error.message : 'Unknown error' }));
  res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR', requestId });
};

const integer = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().safe());
export const idSchema = integer.pipe(z.number().positive());
export const pageSchema = z.object({
  after: integer.optional().default(0),
  limit: integer.pipe(z.number().min(1).max(100)).optional().default(100),
});

export const notFound = () => new HttpError(404, 'NOT_FOUND', 'Resource not found');
