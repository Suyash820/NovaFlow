import prisma from '../prisma/client.js';
import { DeadLetterQueue, Prisma } from '@prisma/client';

export class DeadLetterRepository {
  /**
   * Inserts a DLQ record for a job whose retries have been fully exhausted.
   * Called atomically alongside the Job status update inside a transaction.
   */
  async insertDLQ(
    data: Prisma.DeadLetterQueueUncheckedCreateInput,
    tx?: Prisma.TransactionClient
  ): Promise<DeadLetterQueue> {
    const client = tx || prisma;
    return client.deadLetterQueue.create({ data });
  }

  async findByJobId(jobId: string): Promise<DeadLetterQueue | null> {
    return prisma.deadLetterQueue.findFirst({ where: { jobId } });
  }

  async listByQueue(queueId: string, limit = 50): Promise<DeadLetterQueue[]> {
    return prisma.deadLetterQueue.findMany({
      where: { job: { queueId } },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { job: { select: { name: true, type: true, retryCount: true } } },
    });
  }
}
export const deadLetterRepository = new DeadLetterRepository();
