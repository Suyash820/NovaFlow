import prisma from '../prisma/client.js';
import { scheduledJobRepository } from '../repositories/scheduled-job.repository.js';
import { retryService } from './retry.service.js';
import { logger } from '@novaflow/shared';
import { JobStatus } from '@prisma/client';
import { CronExpressionParser } from 'cron-parser';


const SCHEDULER_POLL_INTERVAL_MS = Number(process.env.SCHEDULER_POLL_INTERVAL_MS) || 5000;

/**
 * SchedulerService — independent background loop.
 *
 * Responsibilities:
 *   1. Trigger one-shot delayed/scheduled jobs whose scheduledTime has elapsed.
 *   2. Generate next recurring job instances for active cron templates.
 *   3. Re-queue FAILED jobs whose nextRetryAt delay has elapsed.
 *
 * This service runs as a background setInterval loop, started from server.ts
 * on application startup. It is intentionally decoupled from the HTTP request
 * pipeline — a slow sweep does not block API responses.
 */
export class SchedulerService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private isRunning = false;

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    logger.info({ intervalMs: SCHEDULER_POLL_INTERVAL_MS }, 'Scheduler loop started');
    this.timer = setInterval(() => this.runSweep(), SCHEDULER_POLL_INTERVAL_MS);
    // Run immediately on start
    this.runSweep();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
    logger.info('Scheduler loop stopped');
  }

  /**
   * Executes one full scheduler sweep:
   *   1. Trigger due one-shot scheduled jobs
   *   2. Generate new cron job instances
   *   3. Re-queue FAILED jobs due for retry
   */
  private async runSweep(): Promise<void> {
    const now = new Date();
    try {
      const [triggered, cronGenerated, requeued] = await Promise.allSettled([
        this.triggerDueJobs(now),
        this.generateCronJobs(now),
        retryService.requeueDueRetries(),
      ]);

      const triggeredCount = triggered.status === 'fulfilled' ? triggered.value : 0;
      const cronCount = cronGenerated.status === 'fulfilled' ? cronGenerated.value : 0;
      const requeueCount = requeued.status === 'fulfilled' ? requeued.value : 0;

      if (triggeredCount > 0 || cronCount > 0 || requeueCount > 0) {
        logger.info({ triggeredCount, cronCount, requeueCount }, 'Scheduler sweep completed');
      }

      if (triggered.status === 'rejected') logger.error({ err: triggered.reason }, 'Scheduler: triggerDueJobs failed');
      if (cronGenerated.status === 'rejected') logger.error({ err: cronGenerated.reason }, 'Scheduler: generateCronJobs failed');
      if (requeued.status === 'rejected') logger.error({ err: requeued.reason }, 'Scheduler: requeueDueRetries failed');
    } catch (err) {
      logger.error({ err }, 'Scheduler sweep encountered an unexpected error');
    }
  }

  /**
   * Triggers one-shot scheduled/delayed jobs by transitioning them from SCHEDULED → QUEUED.
   * Each ScheduledJob row is atomically marked TRIGGERED so re-triggering is impossible
   * even if the sweep runs concurrently (e.g. after a restart overlap).
   */
  async triggerDueJobs(now: Date): Promise<number> {
    const dueScheduledJobs = await scheduledJobRepository.findDueJobs(now);
    if (dueScheduledJobs.length === 0) return 0;

    let count = 0;
    for (const sj of dueScheduledJobs) {
      try {
        await prisma.$transaction(async (tx) => {
          // Mark scheduled record triggered
          await tx.scheduledJob.update({
            where: { id: sj.id },
            data: { status: 'TRIGGERED', actualTriggeredTime: now },
          });
          // Transition parent Job from SCHEDULED → QUEUED (now claimable)
          await tx.job.update({
            where: { id: sj.jobId },
            data: { status: JobStatus.QUEUED },
          });
        });
        count++;
      } catch (err) {
        logger.error({ scheduledJobId: sj.id, err }, 'Failed to trigger scheduled job');
      }
    }
    return count;
  }

  /**
   * Generates new Job instances for active cron templates whose nextExecution has elapsed.
   * Each new job is a fresh QUEUED record inheriting the template's payload and queue.
   */
  async generateCronJobs(now: Date): Promise<number> {
    const dueCronJobs = await scheduledJobRepository.findDueCronJobs(now);
    if (dueCronJobs.length === 0) return 0;

    let count = 0;
    for (const sj of dueCronJobs) {
      if (!sj.cronExpression) continue;

      try {
        // Calculate next execution time using cron-parser v5 API
        const interval = CronExpressionParser.parse(sj.cronExpression, {
          currentDate: now,
          tz: sj.timezone || 'UTC',
        });
        const nextExecution = interval.next().toDate();

        await prisma.$transaction(async (tx) => {
          // Create a new job instance for this cron tick
          await tx.job.create({
            data: {
              name: (sj as any).job?.name ?? 'Cron Job',
              type: (sj as any).job?.type ?? 'IMMEDIATE',
              payload: (sj as any).job?.payload ?? {},
              priority: (sj as any).job?.priority ?? 0,
              queueId: (sj as any).job?.queueId,
              maxRetries: (sj as any).job?.maxRetries ?? 3,
              retryPolicyId: (sj as any).job?.retryPolicyId ?? null,
              status: JobStatus.QUEUED,
              scheduledAt: now,
            },
          });

          // Advance the scheduled job's next execution pointer
          await tx.scheduledJob.update({
            where: { id: sj.id },
            data: { nextExecution, lastExecution: now },
          });
        });

        count++;
      } catch (err) {
        logger.error({ scheduledJobId: sj.id, cronExpression: sj.cronExpression, err }, 'Failed to generate cron job');
      }
    }
    return count;
  }
}

export const schedulerService = new SchedulerService();
