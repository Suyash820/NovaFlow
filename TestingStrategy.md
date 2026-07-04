# Testing Strategy Document

NovaFlow utilizes a layered testing matrix to ensure code robustness, transaction isolation, and high availability.

---

## 1. Testing Layers

### Unit Testing Strategy
- **Validation Schemas**: Unit tests verifying request schemas validate correct inputs and fail on invalid schemas (e.g. invalid emails, negative queue concurrency bounds).
- **Retry Jitter Policies**: Testing retry interval computations (Linear, Jittered Exponential) to verify they match target configurations.

### Integration Testing Strategy
- **Ingestion Pipeline**: End-to-end API testing of `/jobs` submission to confirm the job status transitions to `QUEUED`.
- **Atomic Claiming Isolation**: High-concurrency integration tests running multiple simulated threads claiming jobs concurrently from the same queue. Assert that no duplicate claims occur.

### Failure Scenario Testing
- **Worker Crash Recovery**: Simulate a worker crash during execution. The test script verifies that after the visibility lease expires, the scheduler sweeps and marks the job back to `QUEUED` or redirects it to the DLQ.
- **Fail-Open Rate Limiter**: Simulate a Redis connection outage. The rate limiter should log warnings and let traffic flow through (fail-open strategy) without crashing the application.

---

## 2. Test Execution Plan

### Test Command Structures
Configure test packages inside root workspaces:
```bash
# Run unit tests
npm run test -w packages/shared

# Run API endpoint integration tests
npm run test -w apps/backend
```

### Example Concurrent Claim Test
```typescript
it('should atomically claim jobs and avoid double-processing', async () => {
  // 1. Seed 10 queued jobs
  // 2. Spawn 5 parallel claim promises simulating concurrent workers
  const results = await Promise.all([
    executionService.claimJobs(w1, { queueId, maxJobs: 5 }),
    executionService.claimJobs(w2, { queueId, maxJobs: 5 }),
  ]);
  
  // 3. Assert that claimed job sets have zero intersection
  const intersect = results[0].filter(j0 => results[1].some(j1 => j0.id === j1.id));
  expect(intersect.length).toBe(0);
});
```
