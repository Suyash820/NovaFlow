import { z } from 'zod';
import { JobType } from '@prisma/client';

export const createJobSchema = z.object({
  name: z
    .string()
    .min(1, 'Job name is required')
    .max(100, 'Job name must be under 100 characters'),
  type: z.nativeEnum(JobType).default(JobType.IMMEDIATE),
  payload: z.record(z.unknown()).default({}),
  priority: z
    .number()
    .int()
    .min(0, 'Priority must be at least 0')
    .default(0),
  retryPolicyId: z
    .string()
    .uuid('Invalid retry policy ID format')
    .nullable()
    .optional(),
  maxRetries: z
    .number()
    .int()
    .min(0, 'Max retries must be at least 0')
    .default(3),
  idempotencyKey: z
    .string()
    .min(1, 'Idempotency key cannot be empty')
    .nullable()
    .optional(),
  scheduledAt: z
    .string()
    .datetime({ message: 'Invalid ISO 8601 date-time format for scheduledAt' })
    .nullable()
    .optional(),
  parentJobId: z
    .string()
    .uuid('Invalid parent job ID format')
    .nullable()
    .optional(),
});

export const batchCreateJobsSchema = z.object({
  jobs: z.array(createJobSchema).min(1, 'Batch must contain at least 1 job').max(100, 'Batch size cannot exceed 100 jobs'),
});

export type CreateJobInput = z.infer<typeof createJobSchema>;
export type BatchCreateJobsInput = z.infer<typeof batchCreateJobsSchema>;
