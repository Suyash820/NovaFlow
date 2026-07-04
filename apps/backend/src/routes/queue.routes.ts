import { Router } from 'express';
import {
  createQueue,
  listQueues,
  getQueue,
  updateQueue,
  deleteQueue,
  pauseQueue,
  resumeQueue,
  getStats,
} from '../controllers/queue.controller.js';
import { authenticateJWT, authorizeProject } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validation.js';
import { createQueueSchema, updateQueueSchema } from '@novaflow/shared';
import { UserRole } from '@prisma/client';

const router = Router({ mergeParams: true });

// Enforce authentication on all project queue routes
router.use(authenticateJWT);

// Read actions require basic project access (MEMBER, ADMIN, OWNER)
router.get('/', authorizeProject(), listQueues);
router.get('/:queueId', authorizeProject(), getQueue);
router.get('/:queueId/stats', authorizeProject(), getStats);
router.get('/:queueId/metrics-history', authorizeProject(), async (req, res, next) => {
  try {
    const { metricsService } = await import('../services/metrics.service.js');
    const history = await metricsService.getQueueMetricHistory(req.params.queueId);
    return res.json({ status: 'success', data: history });
  } catch (err) {
    next(err);
  }
});

// Write actions require OWNER or ADMIN privilege
router.post(
  '/',
  authorizeProject([UserRole.OWNER, UserRole.ADMIN]),
  validateBody(createQueueSchema),
  createQueue
);
router.patch(
  '/:queueId',
  authorizeProject([UserRole.OWNER, UserRole.ADMIN]),
  validateBody(updateQueueSchema),
  updateQueue
);
router.delete(
  '/:queueId',
  authorizeProject([UserRole.OWNER, UserRole.ADMIN]),
  deleteQueue
);

// Explicit business actions
router.post(
  '/:queueId/pause',
  authorizeProject([UserRole.OWNER, UserRole.ADMIN]),
  pauseQueue
);
router.post(
  '/:queueId/resume',
  authorizeProject([UserRole.OWNER, UserRole.ADMIN]),
  resumeQueue
);

export default router;
