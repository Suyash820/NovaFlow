import { z } from 'zod';

/**
 * Schema for a worker requesting to claim jobs from a specific queue.
 * The worker declares how many slots it has available.
 */
export const claimJobsSchema = z.object({
  queueId: z.string().uuid('Invalid queue ID'),
  maxJobs: z.number().int().min(1).max(50).default(1),
  visibilityTimeoutMs: z.number().int().min(1000).max(300000).default(30000),
});

/**
 * Schema for transitioning a claimed job to RUNNING state.
 */
export const startJobSchema = z.object({
  startedAt: z.string().datetime().optional(),
});

/**
 * Schema for marking a running job as COMPLETED.
 */
export const completeJobSchema = z.object({
  result: z.record(z.unknown()).optional(),
  completedAt: z.string().datetime().optional(),
});

/**
 * Schema for marking a running job as FAILED.
 */
export const failJobSchema = z.object({
  error: z.string().min(1, 'Error message is required').max(5000),
  failedAt: z.string().datetime().optional(),
});

/**
 * Schema for renewing the execution heartbeat timeout on a running job.
 */
export const executionHeartbeatSchema = z.object({
  visibilityTimeoutMs: z.number().int().min(1000).max(300000).default(30000),
});

export type ClaimJobsInput = z.infer<typeof claimJobsSchema>;
export type StartJobInput = z.infer<typeof startJobSchema>;
export type CompleteJobInput = z.infer<typeof completeJobSchema>;
export type FailJobInput = z.infer<typeof failJobSchema>;
export type ExecutionHeartbeatInput = z.infer<typeof executionHeartbeatSchema>;
