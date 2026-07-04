import { Router } from 'express';
import {
  createPolicy,
  listPolicies,
  getPolicy,
  updatePolicy,
  deletePolicy,
} from '../controllers/retryPolicy.controller.js';
import { authenticateJWT } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validation.js';
import { createRetryPolicySchema, updateRetryPolicySchema } from '@novaflow/shared';

const router = Router();

// Enforce authentication on all retry policy routes
router.use(authenticateJWT);

router.get('/', listPolicies);
router.get('/:policyId', getPolicy);

router.post('/', validateBody(createRetryPolicySchema), createPolicy);
router.patch('/:policyId', validateBody(updateRetryPolicySchema), updatePolicy);
router.delete('/:policyId', deletePolicy);

export default router;
