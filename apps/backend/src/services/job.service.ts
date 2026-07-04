import { jobRepository } from '../repositories/job.repository.js';
import { queueRepository } from '../repositories/queue.repository.js';
import prisma from '../prisma/client.js';
import { AppError } from './auth.service.js';
import { CreateJobInput, BatchCreateJobsInput } from '@novaflow/shared';
import { Job, JobType, Prisma } from '@prisma/client';

export interface WorkflowNode {
  id: string;
  name: string;
  type: string;
  status: string;
  parentId: string | null;
  children: WorkflowNode[];
}

export class JobService {
  private async validateQueueAndProject(projectId: string, queueId: string) {
    const queue = await queueRepository.findById(queueId);
    if (!queue) {
      throw new AppError('Queue not found', 404);
    }
    if (queue.projectId !== projectId) {
      throw new AppError('Conflict: Target queue does not belong to this project', 409);
    }
    if (queue.isPaused) {
      throw new AppError('Queue is currently paused. Ingestion rejected.', 400);
    }
    return queue;
  }

  private validateJobSchedule(input: CreateJobInput) {
    if (input.type === JobType.DELAYED || input.type === JobType.SCHEDULED) {
      if (!input.scheduledAt) {
        throw new AppError('scheduledAt is required for delayed or scheduled jobs', 400);
      }
      const scheduledTime = new Date(input.scheduledAt);
      if (scheduledTime.getTime() < Date.now()) {
        throw new AppError('scheduledAt cannot be in the past', 400);
      }
    }
  }

  private async validateWorkflow(parentJobId: string | null | undefined) {
    if (!parentJobId) return null;

    const parent = await jobRepository.findById(parentJobId);
    if (!parent) {
      throw new AppError('Parent job not found', 404);
    }

    // Traverse ancestors to check depth limits
    const ancestors = await jobRepository.getAncestors(parentJobId, 11);
    if (ancestors.length >= 10) {
      throw new AppError('Workflow chain exceeds maximum allowed depth of 10 levels', 400);
    }

    return parent;
  }

  async createJob(projectId: string, queueId: string, input: CreateJobInput): Promise<{ job: Job; created: boolean }> {
    await this.validateQueueAndProject(projectId, queueId);
    this.validateJobSchedule(input);
    const parent = await this.validateWorkflow(input.parentJobId);

    // Determine rootJobId
    const rootJobId = parent ? (parent.rootJobId || parent.id) : null;

    const jobData: Prisma.JobUncheckedCreateInput = {
      name: input.name,
      type: input.type,
      payload: (input.payload || {}) as Prisma.InputJsonValue,
      priority: input.priority,
      queueId,
      retryPolicyId: input.retryPolicyId || null,
      maxRetries: input.maxRetries,
      idempotencyKey: input.idempotencyKey || null,
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : new Date(),
      parentJobId: input.parentJobId || null,
      rootJobId,
      status: input.type === JobType.DELAYED || input.type === JobType.SCHEDULED ? 'SCHEDULED' : 'QUEUED',
    };

    try {
      const createdJob = await jobRepository.create(jobData);
      try {
        const { emitSocketEvent } = await import('../socket/socket.js');
        emitSocketEvent(`queue:${queueId}`, 'job:queued', { jobId: createdJob.id, status: createdJob.status });
      } catch (err) {}
      return { job: createdJob, created: true };
    } catch (error) {
      // Prisma unique constraint violation code is P2002
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        if (input.idempotencyKey) {
          const existingJob = await jobRepository.findByIdempotencyKey(input.idempotencyKey);
          if (existingJob) {
            return { job: existingJob, created: false };
          }
        }
      }
      throw error;
    }
  }

  /**
   * Batch Ingestion - atomic all-or-nothing transaction model.
   * If any validation or creation fails, the entire transaction rolls back.
   */
  async createBatchJobs(
    projectId: string,
    queueId: string,
    input: BatchCreateJobsInput
  ): Promise<Job[]> {
    await this.validateQueueAndProject(projectId, queueId);

    // Validate all scheduling configs and workflow rules
    for (const job of input.jobs) {
      this.validateJobSchedule(job);
      await this.validateWorkflow(job.parentJobId);
    }

    return prisma.$transaction(async (tx) => {
      const createdJobs: Job[] = [];

      for (const job of input.jobs) {
        // Resolve parent directly in transaction if referenced from earlier batch steps
        let rootJobId: string | null = null;
        if (job.parentJobId) {
          const parent = await tx.job.findUnique({ where: { id: job.parentJobId } });
          if (parent) {
            rootJobId = parent.rootJobId || parent.id;
          }
        }

        const jobData: Prisma.JobUncheckedCreateInput = {
          name: job.name,
          type: job.type,
          payload: (job.payload || {}) as Prisma.InputJsonValue,
          priority: job.priority,
          queueId,
          retryPolicyId: job.retryPolicyId || null,
          maxRetries: job.maxRetries,
          idempotencyKey: job.idempotencyKey || null,
          scheduledAt: job.scheduledAt ? new Date(job.scheduledAt) : new Date(),
          parentJobId: job.parentJobId || null,
          rootJobId,
          status: job.type === JobType.DELAYED || job.type === JobType.SCHEDULED ? 'SCHEDULED' : 'QUEUED',
        };

        try {
          const created = await jobRepository.create(jobData, tx);
          createdJobs.push(created);
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            if (job.idempotencyKey) {
              const existingJob = await tx.job.findUnique({
                where: { idempotencyKey: job.idempotencyKey },
              });
              if (existingJob) {
                createdJobs.push(existingJob);
                continue;
              }
            }
          }
          throw error;
        }
      }

      const resultJobs = await Promise.all(
        createdJobs.map(async (job) => {
          try {
            const { emitSocketEvent } = await import('../socket/socket.js');
            emitSocketEvent(`queue:${queueId}`, 'job:queued', { jobId: job.id, status: job.status });
          } catch (err) {}
          return job;
        })
      );

      return resultJobs;
    });
  }

  async listJobs(
    projectId: string,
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
    await this.validateQueueAndProject(projectId, queueId);
    return jobRepository.listByQueue(queueId, params);
  }

  async getJob(projectId: string, queueId: string, jobId: string): Promise<Job> {
    await this.validateQueueAndProject(projectId, queueId);
    const job = await jobRepository.findById(jobId);
    if (!job || job.queueId !== queueId) {
      throw new AppError('Job not found in this queue', 404);
    }
    return job;
  }

  async getWorkflowTree(projectId: string, queueId: string, jobId: string): Promise<WorkflowNode | null> {
    await this.validateQueueAndProject(projectId, queueId);
    const job = await jobRepository.findById(jobId);
    if (!job || job.queueId !== queueId) {
      throw new AppError('Job not found in this queue', 404);
    }

    const rootId = job.rootJobId || job.id;
    const flatList = await prisma.job.findMany({
      where: {
        OR: [
          { id: rootId },
          { rootJobId: rootId },
        ],
      },
    });

    const nodeMap = new Map<string, WorkflowNode>();
    flatList.forEach((j) => {
      nodeMap.set(j.id, {
        id: j.id,
        name: j.name,
        type: j.type,
        status: j.status,
        parentId: j.parentJobId,
        children: [],
      });
    });

    let rootNode: WorkflowNode | null = null;

    nodeMap.forEach((node) => {
      if (node.parentId && nodeMap.has(node.parentId)) {
        nodeMap.get(node.parentId)!.children.push(node);
      } else {
        if (node.id === rootId) {
          rootNode = node;
        }
      }
    });

    return rootNode || nodeMap.get(rootId) || null;
  }
}
export const jobService = new JobService();
