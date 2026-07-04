import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';

// Load env variables
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_SECRET: z.string().min(8),
  JWT_REFRESH_SECRET: z.string().min(8),
  JWT_ISSUER: z.string().min(1).default('novaflow-api'),
  JWT_AUDIENCE: z.string().min(1).default('novaflow-client'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().default(1000),
  WORKER_HEARTBEAT_INTERVAL_MS: z.coerce.number().default(5000),
  WORKER_CONCURRENCY_LIMIT: z.coerce.number().default(5),
  DEFAULT_QUEUE_CONCURRENCY_LIMIT: z.coerce.number().default(5),
  // Worker daemon specific
  BACKEND_URL: z.string().url().default('http://localhost:3000'),
  WORKER_API_TOKEN: z.string().min(1).default('worker-secret'),
  VISIBILITY_TIMEOUT_MS: z.coerce.number().default(30000),
  EXECUTION_HEARTBEAT_INTERVAL_MS: z.coerce.number().default(5000),
  WORKER_MAX_BACKOFF_MS: z.coerce.number().default(30000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
