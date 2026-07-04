import { queueRepository } from '../repositories/queue.repository.js';
import { retryPolicyRepository } from '../repositories/retryPolicy.repository.js';
import { projectRepository } from '../repositories/project.repository.js';
import { AppError } from './auth.service.js';
import { CreateQueueInput, UpdateQueueInput } from '@novaflow/shared';

export class QueueService {
  async createQueue(projectId: string, input: CreateQueueInput) {
    const project = await projectRepository.findProjectById(projectId);
    if (!project) {
      throw new AppError('Project not found', 404);
    }

    const existingQueue = await queueRepository.findByNameAndProject(projectId, input.name);
    if (existingQueue) {
      throw new AppError(`Queue with name '${input.name}' already exists in this project`, 400);
    }

    if (input.retryPolicyId) {
      const policyExists = await retryPolicyRepository.exists(input.retryPolicyId);
      if (!policyExists) {
        throw new AppError('Retry policy not found', 404);
      }
    }

    return queueRepository.create({
      name: input.name,
      concurrencyLimit: input.concurrencyLimit,
      defaultJobTimeoutMs: input.defaultJobTimeoutMs,
      visibilityTimeoutMs: input.visibilityTimeoutMs,
      rateLimit: input.rateLimit ?? null,
      retryPolicyId: input.retryPolicyId ?? null,
      projectId,
    });
  }

  async updateQueue(queueId: string, input: UpdateQueueInput) {
    const queue = await queueRepository.findById(queueId);
    if (!queue) {
      throw new AppError('Queue not found', 404);
    }

    if (input.retryPolicyId) {
      const policyExists = await retryPolicyRepository.exists(input.retryPolicyId);
      if (!policyExists) {
        throw new AppError('Retry policy not found', 404);
      }
    }

    return queueRepository.update(queueId, {
      concurrencyLimit: input.concurrencyLimit,
      defaultJobTimeoutMs: input.defaultJobTimeoutMs,
      visibilityTimeoutMs: input.visibilityTimeoutMs,
      rateLimit: input.rateLimit ?? null,
      retryPolicy: input.retryPolicyId !== undefined
        ? input.retryPolicyId
          ? { connect: { id: input.retryPolicyId } }
          : { disconnect: true }
        : undefined,
    });
  }

  async pauseQueue(queueId: string) {
    const queue = await queueRepository.update(queueId, { isPaused: true });
    try {
      const { emitSocketEvent } = await import('../socket/socket.js');
      emitSocketEvent(`project:${queue.projectId}`, 'queue:paused', { queueId: queue.id, isPaused: true });
    } catch (err) {}
    return queue;
  }

  async resumeQueue(queueId: string) {
    const queue = await queueRepository.update(queueId, { isPaused: false });
    try {
      const { emitSocketEvent } = await import('../socket/socket.js');
      emitSocketEvent(`project:${queue.projectId}`, 'queue:resumed', { queueId: queue.id, isPaused: false });
    } catch (err) {}
    return queue;
  }

  async listQueues(projectId: string) {
    const project = await projectRepository.findProjectById(projectId);
    if (!project) {
      throw new AppError('Project not found', 404);
    }
    return queueRepository.listByProject(projectId);
  }

  async getQueue(queueId: string) {
    const queue = await queueRepository.findById(queueId);
    if (!queue) {
      throw new AppError('Queue not found', 404);
    }
    return queue;
  }

  async deleteQueue(queueId: string) {
    const queue = await queueRepository.findById(queueId);
    if (!queue) {
      throw new AppError('Queue not found', 404);
    }

    const activeCount = await queueRepository.countActiveWork(queueId);
    if (activeCount > 0) {
      throw new AppError(
        `Cannot delete queue: it contains ${activeCount} active or pending jobs.`,
        409
      );
    }

    return queueRepository.delete(queueId);
  }

  async getQueueStats(queueId: string) {
    const exists = await queueRepository.exists(queueId);
    if (!exists) {
      throw new AppError('Queue not found', 404);
    }
    return queueRepository.getStats(queueId);
  }
}
export const queueService = new QueueService();
