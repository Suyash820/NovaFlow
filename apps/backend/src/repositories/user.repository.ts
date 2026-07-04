import prisma from '../prisma/client.js';
import { User, Prisma } from '@prisma/client';

export class UserRepository {
  async findByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { email },
    });
  }

  async findById(id: string): Promise<User | null> {
    return prisma.user.findUnique({
      where: { id },
    });
  }

  async create(data: Prisma.UserCreateInput, tx?: Prisma.TransactionClient): Promise<User> {
    const client = tx || prisma;
    return client.user.create({ data });
  }

  async updateLockout(
    id: string,
    failedAttempts: number,
    lockoutUntil: Date | null
  ): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: {
        failedLoginAttempts: failedAttempts,
        lockoutUntil,
      },
    });
  }

  async resetLockout(id: string): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: {
        failedLoginAttempts: 0,
        lockoutUntil: null,
      },
    });
  }
}
export const userRepository = new UserRepository();
