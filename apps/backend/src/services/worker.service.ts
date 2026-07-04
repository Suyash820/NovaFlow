import { workerRepository } from '../repositories/worker.repository.js';
import { queueRepository } from '../repositories/queue.repository.js';
import prisma from '../prisma/client.js';
import { AppError } from './auth.service.js';
import {
  RegisterWorkerInput,
  HeartbeatWorkerInput,
  UpdateWorkerQueuesInput,
} from '@novaflow/shared';
import { Worker, WorkerStatus } from '@prisma/client';

export class WorkerService {
  // Configurable distributed system parameters
  private readonly LEASE_DURATION_MS = Number(process.env.WORKER_LEASE_TIMEOUT_MS) || 15000;
  private readonly HEARTBEAT_INTERVAL_MS = Number(process.env.WORKER_HEARTBEAT_INTERVAL_MS) || 5000;

  async registerWorker(input: RegisterWorkerInput): Promise<Worker> {
    // Validate target queues in a single batch query
    if (input.queueIds && input.queueIds.length > 0) {
      const existingQueues = await queueRepository.findExistingQueues(input.queueIds);
      if (existingQueues.length !== input.queueIds.length) {
        throw new AppError('One or more target queues not found', 404);
      }
    }

    const leaseExpiresAt = new Date(Date.now() + this.LEASE_DURATION_MS);

    const worker = await workerRepository.register(
      {
        hostname: input.hostname,
        ipAddress: input.ipAddress || null,
        processId: input.processId,
        version: input.version,
        leaseExpiresAt,
      },
      input.queueIds
    ) as any;

    // Emit socket event to project rooms if queues belong to projects
    try {
      const { emitSocketEvent } = await import('../socket/socket.js');
      if (worker.queues && worker.queues.length > 0) {
        worker.queues.forEach((q: any) => {
          emitSocketEvent(`project:${q.projectId}`, 'worker:registered', { workerId: worker.id, hostname: worker.hostname, status: worker.status });
        });
      }
    } catch (err) {}

    return worker;
  }

  async recordHeartbeat(workerId: string, input: HeartbeatWorkerInput) {
    const worker = await workerRepository.findById(workerId);
    if (!worker) {
      throw new AppError('Worker not found', 404);
    }

    const now = new Date();

    // Verify lease has not expired
    if (worker.leaseExpiresAt && worker.leaseExpiresAt.getTime() < now.getTime()) {
      await workerRepository.updateStatus(workerId, WorkerStatus.OFFLINE);
      throw new AppError('Worker lease expired. Re-registration required.', 401);
    }

    if (worker.status === WorkerStatus.OFFLINE) {
      throw new AppError('Worker is offline. Re-registration required.', 400);
    }

    const nextStatus = worker.status === WorkerStatus.DRAINING ? WorkerStatus.DRAINING : WorkerStatus.ACTIVE;
    const nextLeaseExpiry = new Date(now.getTime() + this.LEASE_DURATION_MS);

    // Heartbeat transactional lease renewal and record creation
    await prisma.$transaction(async (tx) => {
      await tx.worker.update({
        where: { id: workerId },
        data: {
          status: nextStatus,
          leaseExpiresAt: nextLeaseExpiry,
          lastHeartbeat: now,
        },
      });

      await tx.workerHeartbeat.create({
        data: {
          workerId,
          activeJobsCount: input.activeJobsCount,
          uptimeSeconds: input.uptimeSeconds,
          queueLag: input.queueLag,
          heartbeatTime: now,
        },
      });
    });

    return {
      status: 'success',
      leaseExpiresAt: nextLeaseExpiry,
      workerStatus: nextStatus,
    };
  }

  async initiateShutdown(workerId: string): Promise<Worker> {
    const worker = await workerRepository.findById(workerId);
    if (!worker) {
      throw new AppError('Worker not found', 404);
    }

    // Transition to DRAINING state
    return workerRepository.updateStatus(workerId, WorkerStatus.DRAINING);
  }

  async completeShutdown(workerId: string): Promise<Worker> {
    const worker = await workerRepository.findById(workerId);
    if (!worker) {
      throw new AppError('Worker not found', 404);
    }

    // Transition to OFFLINE state
    const updated = await workerRepository.updateStatus(workerId, WorkerStatus.OFFLINE) as any;

    try {
      const { emitSocketEvent } = await import('../socket/socket.js');
      if (updated.queues && updated.queues.length > 0) {
        updated.queues.forEach((q: any) => {
          emitSocketEvent(`project:${q.projectId}`, 'worker:offline', { workerId: updated.id, hostname: updated.hostname });
        });
      }
    } catch (err) {}

    return updated;
  }

  async updateWorkerQueues(workerId: string, input: UpdateWorkerQueuesInput): Promise<Worker> {
    const worker = await workerRepository.findById(workerId);
    if (!worker) {
      throw new AppError('Worker not found', 404);
    }

    if (input.queueIds && input.queueIds.length > 0) {
      const existingQueues = await queueRepository.findExistingQueues(input.queueIds);
      if (existingQueues.length !== input.queueIds.length) {
        throw new AppError('One or more target queues not found', 404);
      }
    }

    return workerRepository.updateQueues(workerId, input.queueIds);
  }

  async listActiveWorkers(): Promise<Worker[]> {
    return workerRepository.listActiveAndDraining();
  }

  async pruneWorkers(): Promise<{ prunedCount: number }> {
    const pruned = await workerRepository.pruneExpiredWorkers(new Date());
    return { prunedCount: pruned };
  }

  async cleanHeartbeatLogs(daysToKeep = 7): Promise<{ deletedCount: number }> {
    const olderThan = new Date(Date.now() - daysToKeep * 24 * 60 * 60 * 1000);
    const deleted = await workerRepository.cleanHeartbeatLogs(olderThan);
    return { deletedCount: deleted };
  }
}
export const workerService = new WorkerService();
