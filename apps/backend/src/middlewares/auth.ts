import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt.js';
import prisma from '../prisma/client.js';
import { UserRole } from '@prisma/client';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
  };
  sessionId?: string;
}

export function authenticateJWT(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ status: 'error', message: 'Access token required' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, email: payload.email };
    req.sessionId = payload.sessionId;
    next();
  } catch (error) {
    return res.status(401).json({ status: 'error', message: 'Invalid or expired access token' });
  }
}

export function optionalAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const payload = verifyAccessToken(token);
      req.user = { id: payload.sub, email: payload.email };
      req.sessionId = payload.sessionId;
    } catch (error) {
      // Ignore token validation error since auth is optional
    }
  }
  next();
}

export function authorizeOrganization(allowedRoles: UserRole[] = [UserRole.OWNER, UserRole.ADMIN, UserRole.MEMBER]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ status: 'error', message: 'Unauthorized' });
    }

    const orgId = req.params.orgId || req.body.organizationId || req.query.organizationId;
    if (!orgId) {
      return res.status(400).json({ status: 'error', message: 'Organization ID is required' });
    }

    try {
      const member = await prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: orgId,
            userId: req.user.id,
          },
        },
      });

      if (!member || !allowedRoles.includes(member.role)) {
        return res.status(403).json({
          status: 'error',
          message: 'Forbidden: Insufficient privileges in this organization',
        });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function authorizeProject(allowedRoles: UserRole[] = [UserRole.OWNER, UserRole.ADMIN, UserRole.MEMBER]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ status: 'error', message: 'Unauthorized' });
    }

    const projectId = req.params.projectId || req.body.projectId || req.query.projectId;
    if (!projectId) {
      return res.status(400).json({ status: 'error', message: 'Project ID is required' });
    }

    try {
      const project = await prisma.project.findUnique({
        where: { id: projectId },
      });

      if (!project) {
        return res.status(404).json({ status: 'error', message: 'Project not found' });
      }

      const member = await prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: project.organizationId,
            userId: req.user.id,
          },
        },
      });

      if (!member || !allowedRoles.includes(member.role)) {
        return res.status(403).json({
          status: 'error',
          message: 'Forbidden: Insufficient privileges to access this project',
        });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
