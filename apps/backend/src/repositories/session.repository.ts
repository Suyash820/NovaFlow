import prisma from '../prisma/client.js';
import { UserSession, User, Prisma } from '@prisma/client';

export class SessionRepository {
  async createSession(data: Prisma.UserSessionUncheckedCreateInput): Promise<UserSession> {
    return prisma.userSession.create({ data });
  }

  async findSessionByHash(
    hashedRefreshToken: string
  ): Promise<(UserSession & { user: User }) | null> {
    return prisma.userSession.findFirst({
      where: {
        hashedRefreshToken,
        revokedAt: null,
      },
      include: { user: true },
    });
  }

  async findSessionById(id: string): Promise<UserSession | null> {
    return prisma.userSession.findUnique({
      where: { id },
    });
  }

  async revokeSession(id: string): Promise<UserSession> {
    return prisma.userSession.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  async revokeFamily(tokenFamilyId: string): Promise<void> {
    await prisma.userSession.updateMany({
      where: { tokenFamilyId },
      data: { revokedAt: new Date() },
    });
  }
}
export const sessionRepository = new SessionRepository();
