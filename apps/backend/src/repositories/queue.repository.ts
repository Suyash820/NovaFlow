import prisma from '../prisma/client.js';
import { Queue, Prisma, JobStatus } from '@prisma/client';

export class QueueRepository {
  async create(data: Prisma.QueueUncheckedCreateInput): Promise<Queue> {
    return prisma.queue.create({ data });
  }

  async findById(id: string): Promise<Queue | null> {
    return prisma.queue.findUnique({ where: { id } });
  }

  async findByNameAndProject(projectId: string, name: string): Promise<Queue | null> {
    return prisma.queue.findUnique({
      where: {
        projectId_name: {
          projectId,
          name,
        },
      },
    });
  }

  async listByProject(projectId: string): Promise<Queue[]> {
    return prisma.queue.findMany({ where: { projectId } });
  }

  async update(id: string, data: Prisma.QueueUpdateInput): Promise<Queue> {
    return prisma.queue.update({ where: { id }, data });
  }

  async delete(id: string): Promise<Queue> {
    return prisma.queue.delete({ where: { id } });
  }

  async exists(id: string): Promise<boolean> {
    const count = await prisma.queue.count({ where: { id } });
    return count > 0;
  }

  async findExistingQueues(queueIds: string[]): Promise<Queue[]> {
    return prisma.queue.findMany({
      where: {
        id: { in: queueIds },
      },
    });
  }

  async countActiveWork(queueId: string): Promise<number> {
    return prisma.job.count({
      where: {
        queueId,
        status: {
          in: [
            JobStatus.QUEUED,
            JobStatus.SCHEDULED,
            JobStatus.CLAIMED,
            JobStatus.RUNNING,
            JobStatus.BLOCKED,
          ],
        },
      },
    });
  }

  async getStats(queueId: string) {
    const jobCounts = await prisma.job.groupBy({
      by: ['status'],
      where: { queueId },
      _count: true,
    });

    const counts = {
      queued: 0,
      scheduled: 0,
      claimed: 0,
      running: 0,
      completed: 0,
      failed: 0,
      deadLetter: 0,
      blocked: 0,
    };

    jobCounts.forEach((group) => {
      if (group.status === JobStatus.QUEUED) counts.queued = group._count;
      else if (group.status === JobStatus.SCHEDULED) counts.scheduled = group._count;
      else if (group.status === JobStatus.CLAIMED) counts.claimed = group._count;
      else if (group.status === JobStatus.RUNNING) counts.running = group._count;
      else if (group.status === JobStatus.COMPLETED) counts.completed = group._count;
      else if (group.status === JobStatus.FAILED) counts.failed = group._count;
      else if (group.status === JobStatus.DEAD_LETTER) counts.deadLetter = group._count;
      else if (group.status === JobStatus.BLOCKED) counts.blocked = group._count;
    });

    // Calculate rates
    const totalProcessed = counts.completed + counts.failed + counts.deadLetter;
    const successRate = totalProcessed > 0 ? (counts.completed / totalProcessed) * 100 : 100.0;
    const failureRate = totalProcessed > 0 ? ((counts.failed + counts.deadLetter) / totalProcessed) * 100 : 0.0;

    return {
      queueId,
      jobCounts: counts,
      successRate,
      failureRate,
      totalProcessed,
    };
  }
}
export const queueRepository = new QueueRepository();
