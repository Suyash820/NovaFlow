import { Router } from 'express';
import {
  registerWorker,
  recordHeartbeat,
  initiateShutdown,
  completeShutdown,
  updateWorkerQueues,
  listActiveWorkers,
  pruneWorkers,
} from '../controllers/worker.controller.js';
import { validateBody } from '../middlewares/validation.js';
import {
  registerWorkerSchema,
  heartbeatWorkerSchema,
  updateWorkerQueuesSchema,
} from '@novaflow/shared';

const router = Router();

router.get('/', listActiveWorkers);
router.post('/register', validateBody(registerWorkerSchema), registerWorker);
router.post('/:workerId/heartbeat', validateBody(heartbeatWorkerSchema), recordHeartbeat);
router.post('/:workerId/shutdown/initiate', initiateShutdown);
router.post('/:workerId/shutdown/complete', completeShutdown);
router.patch('/:workerId/queues', validateBody(updateWorkerQueuesSchema), updateWorkerQueues);
router.post('/prune', pruneWorkers);

export default router;
