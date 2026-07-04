import prisma from '../prisma/client.js';
import { RetryPolicy, Prisma } from '@prisma/client';

export class RetryPolicyRepository {
  async create(data: Prisma.RetryPolicyCreateInput): Promise<RetryPolicy> {
    return prisma.retryPolicy.create({ data });
  }

  async findById(id: string): Promise<RetryPolicy | null> {
    return prisma.retryPolicy.findUnique({ where: { id } });
  }

  async findByName(name: string): Promise<RetryPolicy | null> {
    return prisma.retryPolicy.findUnique({ where: { name } });
  }

  async findAll(): Promise<RetryPolicy[]> {
    return prisma.retryPolicy.findMany();
  }

  async update(id: string, data: Prisma.RetryPolicyUpdateInput): Promise<RetryPolicy> {
    return prisma.retryPolicy.update({ where: { id }, data });
  }

  async delete(id: string): Promise<RetryPolicy> {
    return prisma.retryPolicy.delete({ where: { id } });
  }

  async exists(id: string): Promise<boolean> {
    const count = await prisma.retryPolicy.count({ where: { id } });
    return count > 0;
  }

  async isAssignedToQueues(policyId: string): Promise<boolean> {
    const count = await prisma.queue.count({ where: { retryPolicyId: policyId } });
    return count > 0;
  }
}
export const retryPolicyRepository = new RetryPolicyRepository();
