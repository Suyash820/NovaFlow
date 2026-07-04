import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { queueService } from '../services/queue.service.js';

export async function createQueue(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const projectId = req.params.projectId;
    const queue = await queueService.createQueue(projectId, req.body);
    return res.status(201).json({ status: 'success', data: queue });
  } catch (error) {
    next(error);
  }
}

export async function listQueues(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const projectId = req.params.projectId;
    const queues = await queueService.listQueues(projectId);
    return res.json({ status: 'success', data: queues });
  } catch (error) {
    next(error);
  }
}

export async function getQueue(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const queueId = req.params.queueId;
    const queue = await queueService.getQueue(queueId);
    return res.json({ status: 'success', data: queue });
  } catch (error) {
    next(error);
  }
}

export async function updateQueue(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const queueId = req.params.queueId;
    const queue = await queueService.updateQueue(queueId, req.body);
    return res.json({ status: 'success', data: queue });
  } catch (error) {
    next(error);
  }
}

export async function deleteQueue(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const queueId = req.params.queueId;
    await queueService.deleteQueue(queueId);
    return res.json({ status: 'success', message: 'Queue deleted successfully' });
  } catch (error) {
    next(error);
  }
}

export async function pauseQueue(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const queueId = req.params.queueId;
    const queue = await queueService.pauseQueue(queueId);
    return res.json({ status: 'success', data: queue });
  } catch (error) {
    next(error);
  }
}

export async function resumeQueue(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const queueId = req.params.queueId;
    const queue = await queueService.resumeQueue(queueId);
    return res.json({ status: 'success', data: queue });
  } catch (error) {
    next(error);
  }
}

export async function getStats(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const queueId = req.params.queueId;
    const stats = await queueService.getQueueStats(queueId);
    return res.json({ status: 'success', data: stats });
  } catch (error) {
    next(error);
  }
}
