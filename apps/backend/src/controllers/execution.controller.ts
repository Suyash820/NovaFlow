import { Request, Response, NextFunction } from 'express';
import { executionService } from '../services/execution.service.js';

export async function claimJobs(req: Request, res: Response, next: NextFunction) {
  try {
    const workerId = req.params.workerId;
    const jobs = await executionService.claimJobs(workerId, req.body);
    return res.json({ status: 'success', data: jobs, count: jobs.length });
  } catch (error) {
    next(error);
  }
}

export async function startJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { workerId, jobId } = req.params;
    const job = await executionService.startJob(workerId, jobId, req.body);
    return res.json({ status: 'success', data: job });
  } catch (error) {
    next(error);
  }
}

export async function completeJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { workerId, jobId } = req.params;
    const job = await executionService.completeJob(workerId, jobId, req.body);
    return res.json({ status: 'success', data: job });
  } catch (error) {
    next(error);
  }
}

export async function failJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { workerId, jobId } = req.params;
    const job = await executionService.failJob(workerId, jobId, req.body);
    return res.json({ status: 'success', data: job });
  } catch (error) {
    next(error);
  }
}

export async function renewExecutionHeartbeat(req: Request, res: Response, next: NextFunction) {
  try {
    const { workerId, jobId } = req.params;
    const result = await executionService.renewExecutionHeartbeat(workerId, jobId, req.body);
    return res.json({ status: 'success', data: result });
  } catch (error) {
    next(error);
  }
}
