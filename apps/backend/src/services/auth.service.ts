import { userRepository } from '../repositories/user.repository.js';
import { sessionRepository } from '../repositories/session.repository.js';
import { orgRepository } from '../repositories/org.repository.js';
import prisma from '../prisma/client.js';
import { hashPassword, comparePassword, hashToken } from '../utils/crypto.js';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import { logger } from '@novaflow/shared';
import { UserRole } from '@prisma/client';
import crypto from 'crypto';

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

const LOCKOUT_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export class AuthService {
  async register(data: { email: string; passwordHash: string; firstName: string; lastName: string }) {
    const existingUser = await userRepository.findByEmail(data.email);
    if (existingUser) {
      throw new AppError('Email already registered', 400);
    }

    const hashedPassword = await hashPassword(data.passwordHash);

    const result = await prisma.$transaction(async (tx) => {
      const newUser = await userRepository.create(
        {
          email: data.email,
          passwordHash: hashedPassword,
          firstName: data.firstName,
          lastName: data.lastName,
        },
        tx
      );

      const defaultOrg = await orgRepository.createOrg(
        {
          name: `${data.firstName}'s Org`,
          ownerId: newUser.id,
        },
        tx
      );

      await orgRepository.createMember(
        {
          organizationId: defaultOrg.id,
          userId: newUser.id,
          role: UserRole.OWNER,
        },
        tx
      );

      return { newUser, defaultOrg };
    });

    logger.info({
      msg: 'Audit: User registered successfully',
      email: result.newUser.email,
      userId: result.newUser.id,
    });

    return {
      user: {
        id: result.newUser.id,
        email: result.newUser.email,
        firstName: result.newUser.firstName,
        lastName: result.newUser.lastName,
      },
      organization: {
        id: result.defaultOrg.id,
        name: result.defaultOrg.name,
      },
    };
  }

  async login(
    data: { email: string; passwordHash: string },
    ipAddress: string,
    deviceInfo: string
  ) {
    const user = await userRepository.findByEmail(data.email);
    if (!user) {
      logger.warn({ msg: 'Audit: Login failure - user not found', email: data.email });
      throw new AppError('Invalid credentials', 401);
    }

    if (user.lockoutUntil && user.lockoutUntil.getTime() > Date.now()) {
      const minutesLeft = Math.ceil((user.lockoutUntil.getTime() - Date.now()) / (60 * 1000));
      throw new AppError(
        `Account is temporarily locked due to multiple failed login attempts. Try again in ${minutesLeft} minutes.`,
        423
      );
    }

    const isMatch = await comparePassword(data.passwordHash, user.passwordHash);
    if (!isMatch) {
      const attempts = user.failedLoginAttempts + 1;
      let lockoutUntil: Date | null = null;

      if (attempts >= LOCKOUT_ATTEMPTS) {
        lockoutUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
        logger.warn({ msg: 'Audit: Account locked out', email: user.email, lockoutUntil });
      }

      await userRepository.updateLockout(user.id, attempts, lockoutUntil);
      logger.warn({ msg: 'Audit: Login failure - invalid password', email: user.email });
      throw new AppError('Invalid credentials', 401);
    }

    await userRepository.resetLockout(user.id);

    const tokenFamilyId = crypto.randomUUID();
    const sessionId = crypto.randomUUID();

    const refreshToken = generateRefreshToken({ sessionId, tokenFamilyId });
    const hashedRefreshToken = hashToken(refreshToken);

    const session = await sessionRepository.createSession({
      id: sessionId,
      userId: user.id,
      hashedRefreshToken,
      tokenFamilyId,
      ipAddress,
      deviceInfo,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const accessToken = generateAccessToken({
      sub: user.id,
      sessionId: session.id,
      email: user.email,
    });

    logger.info({ msg: 'Audit: Login success', email: user.email, userId: user.id, sessionId: session.id });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    };
  }

  async refresh(rawRefreshToken: string, ipAddress: string, deviceInfo: string) {
    let payload;
    try {
      payload = verifyRefreshToken(rawRefreshToken);
    } catch (err) {
      throw new AppError('Invalid or expired refresh token', 401);
    }

    const hashedRefreshToken = hashToken(rawRefreshToken);
    const activeSession = await sessionRepository.findSessionByHash(hashedRefreshToken);

    // RTR Reuse Detection
    if (!activeSession) {
      logger.warn({ msg: 'Audit: Refresh token reuse detected! Revoking family...', familyId: payload.tokenFamilyId });
      await sessionRepository.revokeFamily(payload.tokenFamilyId);
      throw new AppError('Compromised session. Please login again.', 401);
    }

    // Rotated Strategy: Revoke active session first
    await sessionRepository.revokeSession(activeSession.id);

    // Create a new session record under the same tokenFamilyId
    const newSessionId = crypto.randomUUID();
    const newRefreshToken = generateRefreshToken({
      sessionId: newSessionId,
      tokenFamilyId: activeSession.tokenFamilyId,
    });
    const newHashedRefreshToken = hashToken(newRefreshToken);

    await sessionRepository.createSession({
      id: newSessionId,
      userId: activeSession.userId,
      hashedRefreshToken: newHashedRefreshToken,
      tokenFamilyId: activeSession.tokenFamilyId,
      ipAddress,
      deviceInfo,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const accessToken = generateAccessToken({
      sub: activeSession.user.id,
      sessionId: newSessionId,
      email: activeSession.user.email,
    });

    logger.info({ msg: 'Audit: Token refreshed successfully', email: activeSession.user.email, sessionId: newSessionId });

    return {
      accessToken,
      refreshToken: newRefreshToken,
    };
  }

  async logout(rawRefreshToken: string | undefined) {
    if (rawRefreshToken) {
      const hashedRefreshToken = hashToken(rawRefreshToken);
      const session = await sessionRepository.findSessionByHash(hashedRefreshToken);
      if (session) {
        await sessionRepository.revokeSession(session.id);
        logger.info({ msg: 'Audit: Logout success', sessionId: session.id });
      }
    }
  }
}
export const authService = new AuthService();
