import { Router } from 'express';
import {
  claimJobs,
  startJob,
  completeJob,
  failJob,
  renewExecutionHeartbeat,
} from '../controllers/execution.controller.js';
import { authenticateJWT } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validation.js';
import {
  claimJobsSchema,
  startJobSchema,
  completeJobSchema,
  failJobSchema,
  executionHeartbeatSchema,
} from '@novaflow/shared';

const router = Router({ mergeParams: true });

router.use(authenticateJWT);

/**
 * @openapi
 * /api/v1/workers/{workerId}/claim:
 *   post:
 *     summary: Atomically claim available jobs from a queue
 *     description: >
 *       Uses FOR UPDATE SKIP LOCKED to prevent concurrent workers from
 *       claiming the same job. Claims up to maxJobs ordered by priority DESC,
 *       createdAt ASC (FIFO within the same priority).
 *     tags: [Execution]
 */
router.post('/:workerId/claim', validateBody(claimJobsSchema), claimJobs);

/**
 * @openapi
 * /api/v1/workers/{workerId}/jobs/{jobId}/start:
 *   post:
 *     summary: Transition a claimed job to RUNNING state
 *     tags: [Execution]
 */
router.post('/:workerId/jobs/:jobId/start', validateBody(startJobSchema), startJob);

/**
 * @openapi
 * /api/v1/workers/{workerId}/jobs/{jobId}/complete:
 *   post:
 *     summary: Mark a running job as COMPLETED
 *     tags: [Execution]
 */
router.post('/:workerId/jobs/:jobId/complete', validateBody(completeJobSchema), completeJob);

/**
 * @openapi
 * /api/v1/workers/{workerId}/jobs/{jobId}/fail:
 *   post:
 *     summary: Mark a running job as FAILED
 *     description: >
 *       Records the error, increments retryCount, and clears the worker assignment.
 *       The Retry Engine will inspect the job and schedule re-queuing or DLQ escalation.
 *     tags: [Execution]
 */
router.post('/:workerId/jobs/:jobId/fail', validateBody(failJobSchema), failJob);

/**
 * @openapi
 * /api/v1/workers/{workerId}/jobs/{jobId}/heartbeat:
 *   post:
 *     summary: Renew execution heartbeat lease for an active job
 *     description: >
 *       Extends heartbeatTimeoutAt to prevent the Recovery Engine from treating
 *       this job as orphaned. Must be called more frequently than the recovery sweep interval.
 *     tags: [Execution]
 */
router.post('/:workerId/jobs/:jobId/heartbeat', validateBody(executionHeartbeatSchema), renewExecutionHeartbeat);

export default router;
