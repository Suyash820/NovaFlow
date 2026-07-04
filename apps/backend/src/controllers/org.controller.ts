import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { orgService } from '../services/org.service.js';

export async function createOrg(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({ status: 'error', message: 'Unauthorized' });
    }
    const org = await orgService.createOrg(req.body.name, req.user.id);
    return res.status(201).json({ status: 'success', data: org });
  } catch (error) {
    next(error);
  }
}

export async function listOrgs(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({ status: 'error', message: 'Unauthorized' });
    }
    const organizations = await orgService.listOrgs(req.user.id);
    return res.json({ status: 'success', data: organizations });
  } catch (error) {
    next(error);
  }
}

export async function addMember(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const orgId = req.params.orgId;
    const newMember = await orgService.addMember(orgId, req.body.email, req.body.role);
    return res.status(201).json({ status: 'success', data: newMember });
  } catch (error) {
    next(error);
  }
}

export async function createProject(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const orgId = req.params.orgId;
    const project = await orgService.createProject(req.body.name, orgId);
    return res.status(201).json({ status: 'success', data: project });
  } catch (error) {
    next(error);
  }
}

export async function listProjects(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const orgId = req.params.orgId;
    const projects = await orgService.listProjects(orgId);
    return res.json({ status: 'success', data: projects });
  } catch (error) {
    next(error);
  }
}
