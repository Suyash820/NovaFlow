import { z } from 'zod';
import { RetryStrategy } from '@prisma/client';

export const createQueueSchema = z.object({
  name: z
    .string()
    .min(1, 'Queue name is required')
    .max(100, 'Queue name must be under 100 characters')
    .regex(/^[a-zA-Z0-9-_]+$/, 'Queue name can only contain letters, numbers, dashes, and underscores'),
  concurrencyLimit: z
    .number()
    .int()
    .min(1, 'Concurrency limit must be at least 1')
    .max(1000, 'Concurrency limit cannot exceed 1000')
    .default(5),
  defaultJobTimeoutMs: z
    .number()
    .int()
    .min(1000, 'Default job timeout must be at least 1000ms')
    .default(60000),
  visibilityTimeoutMs: z
    .number()
    .int()
    .min(1000, 'Visibility timeout must be at least 1000ms')
    .default(30000),
  rateLimit: z
    .number()
    .int()
    .min(1, 'Rate limit must be at least 1')
    .nullable()
    .optional(),
  retryPolicyId: z
    .string()
    .uuid('Invalid retry policy ID format')
    .nullable()
    .optional(),
});

export const updateQueueSchema = z.object({
  concurrencyLimit: z
    .number()
    .int()
    .min(1)
    .max(1000)
    .optional(),
  defaultJobTimeoutMs: z
    .number()
    .int()
    .min(1000)
    .optional(),
  visibilityTimeoutMs: z
    .number()
    .int()
    .min(1000)
    .optional(),
  rateLimit: z
    .number()
    .int()
    .min(1)
    .nullable()
    .optional(),
  retryPolicyId: z
    .string()
    .uuid('Invalid retry policy ID format')
    .nullable()
    .optional(),
});

export const createRetryPolicySchema = z
  .object({
    name: z
      .string()
      .min(1, 'Policy name is required')
      .max(100, 'Policy name must be under 100 characters'),
    strategy: z.nativeEnum(RetryStrategy).default(RetryStrategy.FIXED),
    maxRetries: z
      .number()
      .int()
      .min(0, 'Max retries must be at least 0')
      .default(3),
    delayMs: z
      .number()
      .int()
      .min(0, 'Delay must be at least 0ms')
      .default(1000),
    backoffFactor: z
      .number()
      .int()
      .min(1, 'Backoff factor must be at least 1')
      .default(2),
    jitterEnabled: z.boolean().default(true),
    maxDelayMs: z
      .number()
      .int()
      .min(0, 'Max delay must be at least 0ms')
      .default(60000),
  })
  .refine((data) => data.delayMs <= data.maxDelayMs, {
    message: 'Delay cannot be greater than maximum delay',
    path: ['delayMs'],
  });

export const updateRetryPolicySchema = z
  .object({
    strategy: z.nativeEnum(RetryStrategy).optional(),
    maxRetries: z
      .number()
      .int()
      .min(0)
      .optional(),
    delayMs: z
      .number()
      .int()
      .min(0)
      .optional(),
    backoffFactor: z
      .number()
      .int()
      .min(1)
      .optional(),
    jitterEnabled: z.boolean().optional(),
    maxDelayMs: z
      .number()
      .int()
      .min(0)
      .optional(),
  })
  .refine(
    (data) => {
      if (data.delayMs !== undefined && data.maxDelayMs !== undefined) {
        return data.delayMs <= data.maxDelayMs;
      }
      return true;
    },
    {
      message: 'Delay cannot be greater than maximum delay',
      path: ['delayMs'],
    }
  );
export type CreateQueueInput = z.infer<typeof createQueueSchema>;
export type UpdateQueueInput = z.infer<typeof updateQueueSchema>;
export type CreateRetryPolicyInput = z.infer<typeof createRetryPolicySchema>;
export type UpdateRetryPolicyInput = z.infer<typeof updateRetryPolicySchema>;
