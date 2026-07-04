import { Request, Response, NextFunction } from 'express';
import { workerService } from '../services/worker.service.js';

export async function registerWorker(req: Request, res: Response, next: NextFunction) {
  try {
    const worker = await workerService.registerWorker(req.body);
    return res.status(201).json({ status: 'success', data: worker });
  } catch (error) {
    next(error);
  }
}

export async function recordHeartbeat(req: Request, res: Response, next: NextFunction) {
  try {
    const workerId = req.params.workerId;
    const heartbeatResult = await workerService.recordHeartbeat(workerId, req.body);
    return res.json({ status: 'success', data: heartbeatResult });
  } catch (error) {
    next(error);
  }
}

export async function initiateShutdown(req: Request, res: Response, next: NextFunction) {
  try {
    const workerId = req.params.workerId;
    const worker = await workerService.initiateShutdown(workerId);
    return res.json({ status: 'success', data: worker });
  } catch (error) {
    next(error);
  }
}

export async function completeShutdown(req: Request, res: Response, next: NextFunction) {
  try {
    const workerId = req.params.workerId;
    const worker = await workerService.completeShutdown(workerId);
    return res.json({ status: 'success', data: worker });
  } catch (error) {
    next(error);
  }
}

export async function updateWorkerQueues(req: Request, res: Response, next: NextFunction) {
  try {
    const workerId = req.params.workerId;
    const worker = await workerService.updateWorkerQueues(workerId, req.body);
    return res.json({ status: 'success', data: worker });
  } catch (error) {
    next(error);
  }
}

export async function listActiveWorkers(req: Request, res: Response, next: NextFunction) {
  try {
    const workers = await workerService.listActiveWorkers();
    return res.json({ status: 'success', data: workers });
  } catch (error) {
    next(error);
  }
}

/**
 * Prunes offline/expired workers and cleans up old heartbeat logs.
 * NOTE: This endpoint is primarily intended for scheduled/background maintenance jobs
 * and is exposed mainly for administrative or testing purposes.
 */
export async function pruneWorkers(req: Request, res: Response, next: NextFunction) {
  try {
    const pruneResult = await workerService.pruneWorkers();
    const cleanResult = await workerService.cleanHeartbeatLogs();
    return res.json({
      status: 'success',
      data: {
        prunedWorkersCount: pruneResult.prunedCount,
        deletedHeartbeatsCount: cleanResult.deletedCount,
      },
    });
  } catch (error) {
    next(error);
  }
}
