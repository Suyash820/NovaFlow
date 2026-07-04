import prisma from '../prisma/client.js';
import { jobRepository } from '../repositories/job.repository.js';
import { queueRepository } from '../repositories/queue.repository.js';
import { workerRepository } from '../repositories/worker.repository.js';
import { AppError } from './auth.service.js';
import {
  ClaimJobsInput,
  StartJobInput,
  CompleteJobInput,
  FailJobInput,
  ExecutionHeartbeatInput,
} from '@novaflow/shared';
import { Job, JobStatus, WorkerStatus, LogLevel } from '@prisma/client';
import { logger } from '@novaflow/shared';

export class ExecutionService {
  /**
   * Worker requests to claim available jobs from a specific queue.
   */
  async claimJobs(workerId: string, input: ClaimJobsInput): Promise<Job[]> {
    const worker = await workerRepository.findById(workerId);
    if (!worker) throw new AppError('Worker not found', 404);

    if (worker.status === WorkerStatus.DRAINING) {
      return [];
    }
    if (worker.status !== WorkerStatus.ACTIVE) {
      throw new AppError('Worker is not in ACTIVE state and cannot claim jobs', 409);
    }

    const queue = await queueRepository.findById(input.queueId);
    if (!queue) throw new AppError('Queue not found', 404);
    if (queue.isPaused) throw new AppError('Queue is paused — job claiming is suspended', 409);

    const activeInQueue = await jobRepository.countActiveByQueue(input.queueId);
    const queueSlots = queue.concurrencyLimit - activeInQueue;
    if (queueSlots <= 0) return [];

    const batchSize = Math.min(input.maxJobs, queueSlots);

    // Enforce Queue Rate Limit Throttling (if configured)
    if (queue.rateLimit && queue.rateLimit > 0) {
      const { queueThrottlerService } = await import('./queue-throttler.service.js');
      const isThrottled = await queueThrottlerService.throttleClaim(queue.id, queue.rateLimit, batchSize);
      if (isThrottled) {
        return []; // Suppress claim, returning empty batch
      }
    }

    const heartbeatTimeoutAt = new Date(Date.now() + input.visibilityTimeoutMs);

    const claimedJobs = await prisma.$transaction(async (tx) => {
      const jobs = await jobRepository.claimNextJobs(workerId, input.queueId, batchSize, heartbeatTimeoutAt, tx);

      // Audit Log for claims
      for (const job of jobs) {
        await tx.jobLog.create({
          data: {
            jobId: job.id,
            level: LogLevel.INFO,
            message: `Job claimed by worker ${workerId}. Heartbeat timeout set to ${heartbeatTimeoutAt.toISOString()}`,
          },
        });
      }
      return jobs;
    });

    try {
      const { emitSocketEvent } = await import('../socket/socket.js');
      claimedJobs.forEach((job) => {
        emitSocketEvent(`queue:${job.queueId}`, 'job:claimed', { jobId: job.id, workerId: job.workerId, status: job.status });
      });
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : err, queueId: input.queueId }, 'Failed to emit job:claimed WebSocket event');
    }

    return claimedJobs;
  }

  /**
   * Transitions a claimed job to RUNNING state.
   */
  async startJob(workerId: string, jobId: string, _input: StartJobInput): Promise<Job> {
    const job = await jobRepository.findById(jobId);
    if (!job) throw new AppError('Job not found', 404);

    if (job.workerId !== workerId) {
      throw new AppError('This job is not assigned to this worker', 403);
    }
    if (job.status !== JobStatus.CLAIMED) {
      throw new AppError(`Job is in ${job.status} state — can only start a CLAIMED job`, 409);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.job.update({
        where: { id: jobId },
        data: {
          status: JobStatus.RUNNING,
          claimedAt: new Date(),
        },
      });

      await tx.jobLog.create({
        data: {
          jobId,
          level: LogLevel.INFO,
          message: `Job execution started by worker ${workerId}`,
        },
      });

      return res;
    });

    try {
      const { emitSocketEvent } = await import('../socket/socket.js');
      emitSocketEvent(`queue:${updated.queueId}`, 'job:running', { jobId: updated.id, workerId: updated.workerId, status: updated.status });
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : err, jobId }, 'Failed to emit job:running WebSocket event');
    }

    return updated;
  }

  /**
   * Marks a RUNNING job as COMPLETED.
   */
  async completeJob(workerId: string, jobId: string, _input: CompleteJobInput): Promise<Job> {
    const job = await jobRepository.findById(jobId);
    if (!job) throw new AppError('Job not found', 404);

    if (job.workerId !== workerId) {
      throw new AppError('This job is not assigned to this worker', 403);
    }
    if (job.status !== JobStatus.RUNNING) {
      throw new AppError(`Job is in ${job.status} state — can only complete a RUNNING job`, 409);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.job.update({
        where: { id: jobId },
        data: {
          status: JobStatus.COMPLETED,
          completedAt: new Date(),
          heartbeatTimeoutAt: null,
          worker: { disconnect: true },
        },
      });

      await tx.jobLog.create({
        data: {
          jobId,
          level: LogLevel.INFO,
          message: `Job completed successfully by worker ${workerId}`,
        },
      });

      return res;
    });

    try {
      const { emitSocketEvent } = await import('../socket/socket.js');
      emitSocketEvent(`queue:${updated.queueId}`, 'job:completed', { jobId: updated.id, status: updated.status });
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : err, jobId }, 'Failed to emit job:completed WebSocket event');
    }

    return updated;
  }

  /**
   * Marks a RUNNING or CLAIMED job as FAILED.
   */
  async failJob(workerId: string, jobId: string, input: FailJobInput): Promise<Job> {
    const job = await jobRepository.findById(jobId);
    if (!job) throw new AppError('Job not found', 404);

    if (job.workerId !== workerId) {
      throw new AppError('This job is not assigned to this worker', 403);
    }
    if (job.status !== JobStatus.RUNNING && job.status !== JobStatus.CLAIMED) {
      throw new AppError(`Job is in ${job.status} state — cannot fail a job that is not active`, 409);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.job.update({
        where: { id: jobId },
        data: {
          status: JobStatus.FAILED,
          lastError: input.error,
          retryCount: { increment: 1 },
          heartbeatTimeoutAt: null,
          worker: { disconnect: true },
        },
      });

      await tx.jobLog.create({
        data: {
          jobId,
          level: LogLevel.ERROR,
          message: `Job execution failed on worker ${workerId}. Error: ${input.error}`,
        },
      });

      return res;
    });

    return updated;
  }

  /**
   * Renews the execution heartbeat timeout for a RUNNING job.
   */
  async renewExecutionHeartbeat(
    workerId: string,
    jobId: string,
    input: ExecutionHeartbeatInput
  ): Promise<{ jobId: string; heartbeatTimeoutAt: Date }> {
    const job = await jobRepository.findById(jobId);
    if (!job) throw new AppError('Job not found', 404);

    if (job.workerId !== workerId) {
      throw new AppError('This job is not assigned to this worker', 403);
    }
    if (job.status !== JobStatus.RUNNING && job.status !== JobStatus.CLAIMED) {
      throw new AppError('Cannot renew heartbeat on a job that is not actively running', 409);
    }

    const heartbeatTimeoutAt = new Date(Date.now() + input.visibilityTimeoutMs);

    await prisma.$transaction(async (tx) => {
      await tx.job.update({
        where: { id: jobId },
        data: { heartbeatTimeoutAt },
      });

      await tx.jobLog.create({
        data: {
          jobId,
          level: LogLevel.INFO,
          message: `Heartbeat renewed by worker ${workerId}. Timeout extended to ${heartbeatTimeoutAt.toISOString()}`,
        },
      });
    });

    return { jobId, heartbeatTimeoutAt };
  }
}

export const executionService = new ExecutionService();
