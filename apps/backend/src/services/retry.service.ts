import prisma from '../prisma/client.js';
import { retryRepository } from '../repositories/retry.repository.js';
import { deadLetterRepository } from '../repositories/dead-letter.repository.js';
import { retryPolicyRepository } from '../repositories/retryPolicy.repository.js';
import { logger } from '@novaflow/shared';
import { Job, JobStatus, RetryStrategy, LogLevel } from '@prisma/client';

export class RetryService {
  /**
   * Calculates the next retry delay in milliseconds using the configured strategy.
   */
  calculateNextRetryDelayMs(
    strategy: RetryStrategy,
    attempt: number,
    delayMs: number,
    backoffFactor: number,
    maxDelayMs: number,
    jitterEnabled: boolean
  ): number {
    let delay: number;

    switch (strategy) {
      case RetryStrategy.FIXED:
        delay = delayMs;
        break;
      case RetryStrategy.LINEAR:
        delay = delayMs * attempt;
        break;
      case RetryStrategy.EXPONENTIAL:
        delay = Math.min(delayMs * Math.pow(backoffFactor, attempt - 1), maxDelayMs);
        break;
      default:
        delay = delayMs;
    }

    if (jitterEnabled) {
      const jitter = delay * 0.1 * (Math.random() * 2 - 1); // ±10%
      delay = Math.max(0, delay + jitter);
    }

    return Math.round(delay);
  }

  /**
   * Full retry pipeline — executed atomically in a single transaction.
   *
   * Off-by-one verification:
   * A job with maxRetries = N starts at retryCount = 0.
   * - Attempt 1: retryCount becomes 1 (1 <= N). Retries.
   * - Attempt N: retryCount becomes N (N <= N). Retries.
   * - Attempt N+1: retryCount becomes N+1 (N+1 > N). Exceeded! Sent to DLQ.
   * Thus, the job receives exactly N retry attempts.
   */
  async scheduleRetry(
    job: Job,
    errorMessage: string,
    workerId?: string
  ): Promise<{ action: 'retrying' | 'dead_letter' }> {
    const newRetryCount = job.retryCount + 1;

    // If newRetryCount exceeds maxRetries, move directly to DLQ
    if (newRetryCount > job.maxRetries) {
      await this.escalateToDLQ(job, errorMessage, workerId);
      return { action: 'dead_letter' };
    }

    // Resolve retry policy: job-level → queue-level → system default
    let retryPolicy = null;
    if (job.retryPolicyId) {
      retryPolicy = await retryPolicyRepository.findById(job.retryPolicyId);
    }
    if (!retryPolicy) {
      const queue = await prisma.queue.findUnique({
        where: { id: job.queueId },
        include: { retryPolicy: true },
      });
      retryPolicy = queue?.retryPolicy ?? null;
    }

    const strategy = retryPolicy?.strategy ?? RetryStrategy.EXPONENTIAL;
    const delayMs = retryPolicy?.delayMs ?? 1000;
    const backoffFactor = retryPolicy?.backoffFactor ?? 2;
    const maxDelayMs = retryPolicy?.maxDelayMs ?? 60000;
    const jitterEnabled = retryPolicy?.jitterEnabled ?? true;

    const retryDelayMs = this.calculateNextRetryDelayMs(
      strategy,
      newRetryCount,
      delayMs,
      backoffFactor,
      maxDelayMs,
      jitterEnabled
    );

    const scheduledRetryTime = new Date(Date.now() + retryDelayMs);

    // Atomically: insert RetryHistory + update Job + JobLog audit entry
    await prisma.$transaction(async (tx) => {
      await retryRepository.insertRetryHistory(
        {
          jobId: job.id,
          workerId: workerId ?? null,
          attempt: newRetryCount,
          retryDelay: retryDelayMs,
          retryReason: errorMessage,
          scheduledRetryTime,
        },
        tx
      );

      await tx.job.update({
        where: { id: job.id },
        data: {
          status: JobStatus.FAILED,
          retryCount: newRetryCount,
          nextRetryAt: scheduledRetryTime,
          lastError: errorMessage,
          heartbeatTimeoutAt: null,
          worker: workerId ? { disconnect: true } : undefined,
        },
      });

      await tx.jobLog.create({
        data: {
          jobId: job.id,
          level: LogLevel.WARN,
          message: `Job execution failed. Scheduled retry attempt ${newRetryCount}/${job.maxRetries} to trigger at ${scheduledRetryTime.toISOString()} after delay of ${retryDelayMs}ms`,
        },
      });
    });

    try {
      const { emitSocketEvent } = await import('../socket/socket.js');
      emitSocketEvent(`queue:${job.queueId}`, 'job:retrying', { jobId: job.id, attempt: newRetryCount, nextRetryAt: scheduledRetryTime });
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : err, jobId: job.id }, 'Failed to emit job:retrying WebSocket event');
    }

    logger.info(
      { jobId: job.id, attempt: newRetryCount, retryDelayMs, strategy },
      'Job scheduled for retry'
    );

    return { action: 'retrying' };
  }

  /**
   * Escalates a fully-exhausted job to the Dead Letter Queue — atomically.
   */
  async escalateToDLQ(job: Job, reason: string, workerId?: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await deadLetterRepository.insertDLQ(
        {
          jobId: job.id,
          workerId: workerId ?? null,
          attempt: job.retryCount,
          reason,
        },
        tx
      );

      await tx.job.update({
        where: { id: job.id },
        data: {
          status: JobStatus.DEAD_LETTER,
          lastError: reason,
          heartbeatTimeoutAt: null,
          worker: workerId ? { disconnect: true } : undefined,
        },
      });

      await tx.jobLog.create({
        data: {
          jobId: job.id,
          level: LogLevel.ERROR,
          message: `Job retries exhausted (${job.retryCount}/${job.maxRetries}). Moving job to Dead Letter Queue. Reason: ${reason}`,
        },
      });
    });

    try {
      const { emitSocketEvent } = await import('../socket/socket.js');
      emitSocketEvent(`queue:${job.queueId}`, 'job:deadletter', { jobId: job.id, reason });
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : err, jobId: job.id }, 'Failed to emit job:deadletter WebSocket event');
    }

    logger.warn({ jobId: job.id, attempt: job.retryCount, reason }, 'Job moved to Dead Letter Queue');
  }

  /**
   * Re-queues all FAILED jobs whose nextRetryAt has elapsed.
   */
  async requeueDueRetries(): Promise<number> {
    const now = new Date();
    const dueJobs = await retryRepository.findJobsDueForRetry(now);

    if (dueJobs.length === 0) return 0;

    const ids = dueJobs.map((j) => j.id);

    const result = await prisma.job.updateMany({
      where: {
        id: { in: ids },
        status: JobStatus.FAILED,
      },
      data: {
        status: JobStatus.QUEUED,
        nextRetryAt: null,
      },
    });

    if (result.count > 0) {
      logger.info({ count: result.count }, 'Retried jobs re-queued');
    }

    return result.count;
  }
}

export const retryService = new RetryService();
