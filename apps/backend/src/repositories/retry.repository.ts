import prisma from '../prisma/client.js';
import { RetryHistory, Prisma } from '@prisma/client';

export class RetryRepository {
  /**
   * Inserts a RetryHistory record documenting a scheduled retry attempt.
   * Called atomically alongside the Job status update inside a transaction.
   */
  async insertRetryHistory(
    data: Prisma.RetryHistoryUncheckedCreateInput,
    tx?: Prisma.TransactionClient
  ): Promise<RetryHistory> {
    const client = tx || prisma;
    return client.retryHistory.create({ data });
  }

  /**
   * Returns all FAILED jobs whose retryCount has reached or exceeded maxRetries.
   * These jobs are candidates for DLQ escalation.
   */
  async findExhaustedJobs(): Promise<Array<{ id: string; retryCount: number; maxRetries: number; lastError: string | null; queueId: string }>> {
    return prisma.$queryRaw`
      SELECT id, "retryCount", "maxRetries", "lastError", "queueId"
      FROM "Job"
      WHERE status = 'FAILED'
        AND "retryCount" >= "maxRetries"
    `;
  }

  /**
   * Returns all FAILED jobs that are due for re-queuing (nextRetryAt <= NOW()).
   * These jobs are picked up by the scheduler re-queue sweep.
   */
  async findJobsDueForRetry(now: Date): Promise<Array<{ id: string; retryCount: number; maxRetries: number }>> {
    return prisma.$queryRaw`
      SELECT id, "retryCount", "maxRetries"
      FROM "Job"
      WHERE status = 'FAILED'
        AND "nextRetryAt" IS NOT NULL
        AND "nextRetryAt" <= ${now}
        AND "retryCount" < "maxRetries"
    `;
  }

  async findByJobId(jobId: string): Promise<RetryHistory[]> {
    return prisma.retryHistory.findMany({
      where: { jobId },
      orderBy: { attempt: 'asc' },
    });
  }
}
export const retryRepository = new RetryRepository();
