import prisma from '../prisma/client.js';
import { Worker, WorkerStatus, WorkerHeartbeat, Prisma } from '@prisma/client';

export class WorkerRepository {
  async register(
    data: {
      hostname: string;
      ipAddress?: string | null;
      processId: number;
      version: string;
      leaseExpiresAt: Date;
    },
    queueIds: string[]
  ): Promise<Worker> {
    return prisma.worker.upsert({
      where: {
        hostname_processId: {
          hostname: data.hostname,
          processId: data.processId,
        },
      },
      create: {
        hostname: data.hostname,
        ipAddress: data.ipAddress,
        processId: data.processId,
        version: data.version,
        leaseExpiresAt: data.leaseExpiresAt,
        status: WorkerStatus.REGISTERING,
        queues: {
          connect: queueIds.map((id) => ({ id })),
        },
      },
      update: {
        ipAddress: data.ipAddress,
        processId: data.processId,
        version: data.version,
        leaseExpiresAt: data.leaseExpiresAt,
        status: WorkerStatus.REGISTERING,
        queues: {
          set: queueIds.map((id) => ({ id })),
        },
      },
      include: {
        queues: true,
      },
    });
  }

  async findById(id: string): Promise<Worker | null> {
    return prisma.worker.findUnique({
      where: { id },
      include: { queues: true },
    });
  }

  async updateStatus(id: string, status: WorkerStatus): Promise<Worker> {
    return prisma.worker.update({
      where: { id },
      data: { status },
      include: { queues: true },
    });
  }

  async renewLease(id: string, leaseExpiresAt: Date): Promise<Worker> {
    return prisma.worker.update({
      where: { id },
      data: {
        leaseExpiresAt,
        lastHeartbeat: new Date(),
      },
    });
  }

  async updateQueues(id: string, queueIds: string[]): Promise<Worker> {
    return prisma.worker.update({
      where: { id },
      data: {
        queues: {
          set: queueIds.map((qid) => ({ id: qid })),
        },
      },
      include: { queues: true },
    });
  }

  async listActiveAndDraining(): Promise<Worker[]> {
    return prisma.worker.findMany({
      where: {
        status: {
          in: [WorkerStatus.ACTIVE, WorkerStatus.DRAINING],
        },
      },
      include: { queues: true },
    });
  }

  async pruneExpiredWorkers(now: Date): Promise<number> {
    const result = await prisma.worker.updateMany({
      where: {
        leaseExpiresAt: {
          lt: now,
        },
        status: {
          in: [WorkerStatus.REGISTERING, WorkerStatus.ACTIVE, WorkerStatus.DRAINING],
        },
      },
      data: {
        status: WorkerStatus.OFFLINE,
      },
    });
    return result.count;
  }

  async createHeartbeatRecord(data: Prisma.WorkerHeartbeatUncheckedCreateInput): Promise<WorkerHeartbeat> {
    return prisma.workerHeartbeat.create({ data });
  }

  async cleanHeartbeatLogs(olderThan: Date): Promise<number> {
    const result = await prisma.workerHeartbeat.deleteMany({
      where: {
        heartbeatTime: {
          lt: olderThan,
        },
      },
    });
    return result.count;
  }
}
export const workerRepository = new WorkerRepository();
