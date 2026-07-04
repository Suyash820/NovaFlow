import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { jobService } from '../services/job.service.js';

export async function createJob(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const projectId = req.params.projectId;
    const queueId = req.params.queueId;
    const { job, created } = await jobService.createJob(projectId, queueId, req.body);
    const statusCode = created ? 201 : 200;
    return res.status(statusCode).json({ status: 'success', data: job });
  } catch (error) {
    next(error);
  }
}

export async function createBatchJobs(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const projectId = req.params.projectId;
    const queueId = req.params.queueId;
    const jobs = await jobService.createBatchJobs(projectId, queueId, req.body);
    return res.status(201).json({ status: 'success', data: jobs });
  } catch (error) {
    next(error);
  }
}

export async function listJobs(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const projectId = req.params.projectId;
    const queueId = req.params.queueId;

    const page = req.query.page ? Number(req.query.page) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const priority = req.query.priority ? Number(req.query.priority) : undefined;
    const status = req.query.status as string | undefined;
    const type = req.query.type as string | undefined;
    const sortBy = req.query.sortBy as string | undefined;
    const sortOrder = req.query.sortOrder as 'asc' | 'desc' | undefined;

    const jobs = await jobService.listJobs(projectId, queueId, {
      page,
      limit,
      status,
      type,
      priority,
      sortBy,
      sortOrder,
    });

    return res.json({ status: 'success', data: jobs });
  } catch (error) {
    next(error);
  }
}

export async function getJob(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const projectId = req.params.projectId;
    const queueId = req.params.queueId;
    const jobId = req.params.jobId;
    const job = await jobService.getJob(projectId, queueId, jobId);
    return res.json({ status: 'success', data: job });
  } catch (error) {
    next(error);
  }
}

export async function getWorkflowTree(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const projectId = req.params.projectId;
    const queueId = req.params.queueId;
    const jobId = req.params.jobId;
    const tree = await jobService.getWorkflowTree(projectId, queueId, jobId);
    return res.json({ status: 'success', data: tree });
  } catch (error) {
    next(error);
  }
}
