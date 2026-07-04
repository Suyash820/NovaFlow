import prisma from '../prisma/client.js';
import { Job, JobStatus, Prisma } from '@prisma/client';

export class JobRepository {
  async create(data: Prisma.JobUncheckedCreateInput, tx?: Prisma.TransactionClient): Promise<Job> {
    const client = tx || prisma;
    return client.job.create({ data });
  }

  async findById(id: string): Promise<Job | null> {
    return prisma.job.findUnique({
      where: { id },
      include: {
        parent: true,
        children: true,
      },
    });
  }

  async findByIdempotencyKey(idempotencyKey: string): Promise<Job | null> {
    return prisma.job.findUnique({
      where: { idempotencyKey },
    });
  }

  async update(id: string, data: Prisma.JobUpdateInput): Promise<Job> {
    return prisma.job.update({ where: { id }, data });
  }

  async listByQueue(
    queueId: string,
    params: {
      page?: number;
      limit?: number;
      status?: any;
      type?: any;
      priority?: number;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    } = {}
  ): Promise<Job[]> {
    const {
      page = 1,
      limit = 20,
      status,
      type,
      priority,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = params;

    const skip = (page - 1) * limit;
    const take = limit;

    const where: Prisma.JobWhereInput = {
      queueId,
      status: status || undefined,
      type: type || undefined,
      priority: priority !== undefined ? Number(priority) : undefined,
    };

    const allowedSortFields = ['createdAt', 'updatedAt', 'priority', 'scheduledAt'];
    const orderField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';

    return prisma.job.findMany({
      where,
      skip,
      take,
      orderBy: {
        [orderField]: sortOrder,
      },
    });
  }

  async exists(id: string): Promise<boolean> {
    const count = await prisma.job.count({ where: { id } });
    return count > 0;
  }

  // Iteratively walks up the parent chain to collect ancestors (to check cycles)
  async getAncestors(jobId: string, maxDepth = 10): Promise<string[]> {
    const ancestors: string[] = [];
    let currentId: string | null = jobId;
    let depth = 0;

    while (currentId && depth < maxDepth) {
      const foundJob: { parentJobId: string | null } | null = await prisma.job.findUnique({
        where: { id: currentId },
        select: { parentJobId: true },
      });

      if (!foundJob || !foundJob.parentJobId) {
        break;
      }

      ancestors.push(foundJob.parentJobId);
      currentId = foundJob.parentJobId;
      depth++;
    }

    return ancestors;
  }

  /**
   * Atomically claims up to `limit` jobs from the given queue using
   * FOR UPDATE SKIP LOCKED to prevent double-claiming across parallel workers.
   * Jobs are ordered by priority DESC (highest first), then createdAt ASC (FIFO).
   * Must be called inside an existing prisma.$transaction.
   */
  async claimNextJobs(
    workerId: string,
    queueId: string,
    limit: number,
    heartbeatTimeoutAt: Date,
    tx: Prisma.TransactionClient
  ): Promise<Job[]> {
    const now = new Date();

    const claimedJobs = await tx.$queryRaw<Job[]>`
      UPDATE "Job"
      SET
        status               = 'CLAIMED',
        "workerId"           = ${workerId}::uuid,
        "claimedAt"          = ${now},
        "heartbeatTimeoutAt" = ${heartbeatTimeoutAt},
        "updatedAt"          = ${now}
      WHERE id IN (
        SELECT id FROM "Job"
        WHERE
          "queueId"     = ${queueId}::uuid
          AND status    IN ('QUEUED', 'SCHEDULED')
          AND "scheduledAt" <= ${now}
        ORDER BY priority DESC, "createdAt" ASC
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING *
    `;

    return claimedJobs;
  }

  /**
   * Counts CLAIMED + RUNNING jobs for a given queue.
   * Used to enforce queue-level concurrency limits before issuing a claim.
   */
  async countActiveByQueue(queueId: string): Promise<number> {
    return prisma.job.count({
      where: {
        queueId,
        status: { in: [JobStatus.CLAIMED, JobStatus.RUNNING] },
      },
    });
  }

  /**
   * Counts CLAIMED + RUNNING jobs assigned to a specific worker.
   * Used to enforce worker-level concurrency limits before issuing a claim.
   */
  async countActiveByWorker(workerId: string): Promise<number> {
    return prisma.job.count({
      where: {
        workerId,
        status: { in: [JobStatus.CLAIMED, JobStatus.RUNNING] },
      },
    });
  }

  /**
   * Applies a lifecycle state transition update to a job (start, complete, fail, heartbeat renewal).
   */
  async updateJobExecution(id: string, data: Prisma.JobUpdateInput): Promise<Job> {
    return prisma.job.update({ where: { id }, data });
  }
}
export const jobRepository = new JobRepository();
