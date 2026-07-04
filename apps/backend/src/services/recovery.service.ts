import prisma from '../prisma/client.js';
import { workerRepository } from '../repositories/worker.repository.js';
import { retryService } from './retry.service.js';
import { logger } from '@novaflow/shared';
import { JobStatus } from '@prisma/client';

const RECOVERY_SWEEP_INTERVAL_MS = Number(process.env.RECOVERY_SWEEP_INTERVAL_MS) || 30000;

/**
 * RecoveryService — independent background loop.
 *
 * Responsibilities:
 *   1. Prune expired worker leases (leaseExpiresAt < NOW() → OFFLINE).
 *   2. Recover orphaned jobs (CLAIMED/RUNNING with heartbeatTimeoutAt < NOW()):
 *      - If retries remain: schedule retry via RetryService.
 *      - If retries exhausted: escalate to DLQ.
 *
 * This service runs on a separate interval from the Scheduler. It is designed
 * to be safe to run concurrently with active workers — a job is only recovered
 * if its heartbeatTimeoutAt has definitively expired.
 *
 * Configuration:
 *   RECOVERY_SWEEP_INTERVAL_MS  default 30000ms
 */
export class RecoveryService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private isRunning = false;

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    logger.info({ intervalMs: RECOVERY_SWEEP_INTERVAL_MS }, 'Recovery loop started');
    this.timer = setInterval(() => this.runSweep(), RECOVERY_SWEEP_INTERVAL_MS);
    // Run immediately on start to catch any orphans from a previous crash
    this.runSweep();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
    logger.info('Recovery loop stopped');
  }

  /**
   * Executes one full recovery sweep:
   *   1. Prune expired worker leases
   *   2. Recover orphaned jobs
   */
  private async runSweep(): Promise<void> {
    try {
      const [pruned, recovered] = await Promise.allSettled([
        this.pruneExpiredWorkers(),
        this.recoverOrphanedJobs(),
      ]);

      const prunedCount = pruned.status === 'fulfilled' ? pruned.value : 0;
      const recoveredCount = recovered.status === 'fulfilled' ? recovered.value : 0;

      if (prunedCount > 0 || recoveredCount > 0) {
        logger.info({ prunedCount, recoveredCount }, 'Recovery sweep completed');
      }

      if (pruned.status === 'rejected') logger.error({ err: pruned.reason }, 'Recovery: pruneExpiredWorkers failed');
      if (recovered.status === 'rejected') logger.error({ err: recovered.reason }, 'Recovery: recoverOrphanedJobs failed');
    } catch (err) {
      logger.error({ err }, 'Recovery sweep encountered an unexpected error');
    }
  }

  /**
   * Transitions workers whose leaseExpiresAt has passed to OFFLINE status.
   * A worker is considered unreachable once its lease expires without renewal.
   */
  async pruneExpiredWorkers(): Promise<number> {
    return workerRepository.pruneExpiredWorkers(new Date());
  }

  /**
   * Finds CLAIMED or RUNNING jobs whose heartbeatTimeoutAt has elapsed —
   * meaning the worker that claimed them has crashed, stalled, or gone offline.
   *
   * For each orphaned job:
   *   - If retries remain: invoke RetryService.scheduleRetry() to re-queue.
   *   - If retries exhausted: invoke RetryService.escalateToDLQ().
   *
   * Returns the count of jobs processed.
   */
  async recoverOrphanedJobs(): Promise<number> {
    const now = new Date();

    // Find all orphaned jobs in a single query
    const orphanedJobs = await prisma.job.findMany({
      where: {
        status: { in: [JobStatus.CLAIMED, JobStatus.RUNNING] },
        heartbeatTimeoutAt: { lt: now },
      },
    });

    if (orphanedJobs.length === 0) return 0;

    logger.warn({ count: orphanedJobs.length }, 'Orphaned jobs detected — initiating recovery');

    let recoveredCount = 0;

    for (const job of orphanedJobs) {
      try {
        const errorMessage = `Job orphaned: no heartbeat received before ${job.heartbeatTimeoutAt?.toISOString()}`;

        if (job.retryCount < job.maxRetries) {
          // Retries remain — schedule a retry (e.g. if retryCount=0, maxRetries=3, next will be 1 <= 3, retrying is safe)
          await retryService.scheduleRetry(job, errorMessage, job.workerId ?? undefined);
        } else {
          // Retries exhausted — send directly to DLQ
          await retryService.escalateToDLQ(job, errorMessage, job.workerId ?? undefined);
        }

        recoveredCount++;
        logger.info({ jobId: job.id, retryCount: job.retryCount, maxRetries: job.maxRetries }, 'Orphaned job recovered');
      } catch (err) {
        logger.error({ jobId: job.id, err }, 'Failed to recover orphaned job');
      }
    }

    return recoveredCount;
  }
}

export const recoveryService = new RecoveryService();
