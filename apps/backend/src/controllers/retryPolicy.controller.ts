import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { retryPolicyService } from '../services/retryPolicy.service.js';

export async function createPolicy(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const policy = await retryPolicyService.createPolicy(req.body);
    return res.status(201).json({ status: 'success', data: policy });
  } catch (error) {
    next(error);
  }
}

export async function listPolicies(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const policies = await retryPolicyService.listPolicies();
    return res.json({ status: 'success', data: policies });
  } catch (error) {
    next(error);
  }
}

export async function getPolicy(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const policyId = req.params.policyId;
    const policy = await retryPolicyService.getPolicy(policyId);
    return res.json({ status: 'success', data: policy });
  } catch (error) {
    next(error);
  }
}

export async function updatePolicy(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const policyId = req.params.policyId;
    const policy = await retryPolicyService.updatePolicy(policyId, req.body);
    return res.json({ status: 'success', data: policy });
  } catch (error) {
    next(error);
  }
}

export async function deletePolicy(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const policyId = req.params.policyId;
    await retryPolicyService.deletePolicy(policyId);
    return res.json({ status: 'success', message: 'Retry policy deleted successfully' });
  } catch (error) {
    next(error);
  }
}
