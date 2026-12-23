import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_PATH: z.string().min(1).default('data/konect.sqlite'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://localhost:5173,http://localhost:4200'),
  ALLOW_GUEST_MESSAGES: z.enum(['true', 'false']).optional(),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(24),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const values = envSchema.parse(env);
  const origins = values.CORS_ORIGINS.split(',').map(origin => origin.trim()).filter(Boolean);
  for (const origin of origins) {
    const url = new URL(origin);
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) {
      throw new Error('CORS_ORIGINS must contain exact HTTP(S) origins');
    }
  }
  return {
    port: values.PORT,
    databasePath: values.DATABASE_PATH,
    origins,
    allowGuestMessages: values.ALLOW_GUEST_MESSAGES === 'true' ||
      (values.ALLOW_GUEST_MESSAGES === undefined && values.NODE_ENV !== 'production'),
    sessionTtlHours: values.SESSION_TTL_HOURS,
    trustProxyHops: values.TRUST_PROXY_HOPS,
    environment: values.NODE_ENV,
  };
}

export type Config = ReturnType<typeof loadConfig>;
