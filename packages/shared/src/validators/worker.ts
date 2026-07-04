import { z } from 'zod';

export const registerWorkerSchema = z.object({
  hostname: z
    .string()
    .min(1, 'Hostname is required')
    .max(100, 'Hostname must be under 100 characters'),
  ipAddress: z
    .string()
    .ip({ message: 'Invalid IP address format' })
    .nullable()
    .optional(),
  processId: z
    .number()
    .int()
    .min(1, 'Process ID must be greater than 0'),
  version: z
    .string()
    .min(1, 'Version is required')
    .max(50, 'Version must be under 50 characters'),
  queueIds: z
    .array(z.string().uuid('Invalid queue ID format'))
    .default([]),
});

export const heartbeatWorkerSchema = z.object({
  activeJobsCount: z
    .number()
    .int()
    .min(0, 'Active jobs count must be at least 0')
    .default(0),
  uptimeSeconds: z
    .number()
    .int()
    .min(0, 'Uptime seconds must be at least 0')
    .default(0),
  queueLag: z
    .number()
    .int()
    .min(0, 'Queue lag must be at least 0')
    .default(0),
});

export const updateWorkerQueuesSchema = z.object({
  queueIds: z
    .array(z.string().uuid('Invalid queue ID format'))
    .min(1, 'At least one queue ID must be provided'),
});

export type RegisterWorkerInput = z.infer<typeof registerWorkerSchema>;
export type HeartbeatWorkerInput = z.infer<typeof heartbeatWorkerSchema>;
export type UpdateWorkerQueuesInput = z.infer<typeof updateWorkerQueuesSchema>;
