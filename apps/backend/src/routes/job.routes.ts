import { Router } from 'express';
import {
  createJob,
  createBatchJobs,
  listJobs,
  getJob,
  getWorkflowTree,
} from '../controllers/job.controller.js';
import { authenticateJWT, authorizeProject } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validation.js';
import { createJobSchema, batchCreateJobsSchema } from '@novaflow/shared';
import { UserRole } from '@prisma/client';

const router = Router({ mergeParams: true });

router.use(authenticateJWT);

router.get('/', authorizeProject(), listJobs);
router.get('/:jobId', authorizeProject(), getJob);
router.get('/:jobId/workflow', authorizeProject(), getWorkflowTree);

router.post(
  '/',
  authorizeProject([UserRole.OWNER, UserRole.ADMIN]),
  validateBody(createJobSchema),
  createJob
);

router.post(
  '/batch',
  authorizeProject([UserRole.OWNER, UserRole.ADMIN]),
  validateBody(batchCreateJobsSchema),
  createBatchJobs
);

export default router;
