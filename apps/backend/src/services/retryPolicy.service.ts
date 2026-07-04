import { retryPolicyRepository } from '../repositories/retryPolicy.repository.js';
import { AppError } from './auth.service.js';
import { CreateRetryPolicyInput, UpdateRetryPolicyInput } from '@novaflow/shared';

export class RetryPolicyService {
  async createPolicy(input: CreateRetryPolicyInput) {
    const existing = await retryPolicyRepository.findByName(input.name);
    if (existing) {
      throw new AppError(`Retry policy with name '${input.name}' already exists`, 400);
    }

    return retryPolicyRepository.create({
      name: input.name,
      strategy: input.strategy,
      maxRetries: input.maxRetries,
      delayMs: input.delayMs,
      backoffFactor: input.backoffFactor,
      jitterEnabled: input.jitterEnabled,
      maxDelayMs: input.maxDelayMs,
    });
  }

  async updatePolicy(policyId: string, input: UpdateRetryPolicyInput) {
    const exists = await retryPolicyRepository.exists(policyId);
    if (!exists) {
      throw new AppError('Retry policy not found', 404);
    }

    return retryPolicyRepository.update(policyId, {
      strategy: input.strategy,
      maxRetries: input.maxRetries,
      delayMs: input.delayMs,
      backoffFactor: input.backoffFactor,
      jitterEnabled: input.jitterEnabled,
      maxDelayMs: input.maxDelayMs,
    });
  }

  async listPolicies() {
    return retryPolicyRepository.findAll();
  }

  async getPolicy(policyId: string) {
    const policy = await retryPolicyRepository.findById(policyId);
    if (!policy) {
      throw new AppError('Retry policy not found', 404);
    }
    return policy;
  }

  async deletePolicy(policyId: string) {
    const exists = await retryPolicyRepository.exists(policyId);
    if (!exists) {
      throw new AppError('Retry policy not found', 404);
    }

    const inUse = await retryPolicyRepository.isAssignedToQueues(policyId);
    if (inUse) {
      throw new AppError(
        'Conflict: Cannot delete retry policy as it is currently assigned to one or more queues.',
        409
      );
    }

    return retryPolicyRepository.delete(policyId);
  }
}
export const retryPolicyService = new RetryPolicyService();
