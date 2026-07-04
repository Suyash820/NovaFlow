import prisma from '../prisma/client.js';
import { ScheduledJob, ScheduledJobStatus } from '@prisma/client';

export class ScheduledJobRepository {
  /**
   * Returns all PENDING scheduled jobs whose scheduledTime has arrived.
   * Used by the Scheduler to trigger one-shot delayed/scheduled jobs.
   */
  async findDueJobs(now: Date): Promise<ScheduledJob[]> {
    return prisma.scheduledJob.findMany({
      where: {
        status: ScheduledJobStatus.PENDING,
        scheduledTime: { lte: now },
        enabled: true,
      },
      orderBy: { scheduledTime: 'asc' },
    });
  }

  /**
   * Returns all enabled cron-backed scheduled jobs whose nextExecution has arrived.
   * Used by the Scheduler to generate the next recurring job instance.
   */
  async findDueCronJobs(now: Date): Promise<ScheduledJob[]> {
    return prisma.scheduledJob.findMany({
      where: {
        cronExpression: { not: null },
        enabled: true,
        OR: [
          { nextExecution: { lte: now } },
          { nextExecution: null },
        ],
      },
      include: { job: true },
    });
  }

  /**
   * Marks a scheduled job as TRIGGERED and records the actual trigger time.
   */
  async markTriggered(id: string, actualTriggeredTime: Date): Promise<ScheduledJob> {
    return prisma.scheduledJob.update({
      where: { id },
      data: {
        status: ScheduledJobStatus.TRIGGERED,
        actualTriggeredTime,
      },
    });
  }

  /**
   * Updates the next execution time for recurring cron jobs after they fire.
   */
  async updateNextExecution(id: string, nextExecution: Date, lastExecution: Date): Promise<ScheduledJob> {
    return prisma.scheduledJob.update({
      where: { id },
      data: { nextExecution, lastExecution },
    });
  }

  async findByJobId(jobId: string): Promise<ScheduledJob | null> {
    return prisma.scheduledJob.findFirst({ where: { jobId } });
  }
}
export const scheduledJobRepository = new ScheduledJobRepository();
