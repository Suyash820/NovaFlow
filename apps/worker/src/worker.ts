import { env, logger } from '@novaflow/shared';
import { apiClient, JobExecutor, ClaimedJob } from './executor.js';

/**
 * WorkerDaemon drives the job polling loop for the NovaFlow worker process.
 *
 * Architecture:
 *   - Runs as an independent process (apps/worker) separate from the backend API.
 *   - Communicates with the backend exclusively via REST (apiClient).
 *   - Maintains a set of in-flight job executor promises (concurrencySlots).
 *   - Implements exponential backoff when no jobs are available.
 *   - Responds to SIGTERM/SIGINT by entering DRAINING state:
 *       stops polling, waits for in-flight jobs to complete, then exits.
 *
 * Configuration (from env):
 *   WORKER_POLL_INTERVAL_MS        default 1000ms  — base polling interval
 *   WORKER_MAX_BACKOFF_MS          default 30000ms — max backoff on empty polls
 *   WORKER_CONCURRENCY_LIMIT       default 5       — max concurrent jobs per worker
 *   VISIBILITY_TIMEOUT_MS          default 30000ms — initial heartbeat timeout on claim
 *   WORKER_HEARTBEAT_INTERVAL_MS   default 5000ms  — worker-level heartbeat to backend
 */
export class WorkerDaemon {
  private workerId: string;
  private queueIds: string[];
  private isRunning = false;
  private isDraining = false;
  private inFlightJobs = new Set<Promise<void>>();
  private pollBackoffMs = env.WORKER_POLL_INTERVAL_MS;
  private workerHeartbeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor(workerId: string, queueIds: string[]) {
    this.workerId = workerId;
    this.queueIds = queueIds;
  }

  async start(): Promise<void> {
    this.isRunning = true;
    logger.info({ workerId: this.workerId, queueIds: this.queueIds }, 'Worker daemon polling started');

    // Start the worker-level heartbeat (keeps lease alive independently of job execution)
    this.workerHeartbeatTimer = setInterval(async () => {
      try {
        await apiClient.post(`/api/v1/workers/${this.workerId}/heartbeat`, {
          activeJobsCount: this.inFlightJobs.size,
          uptimeSeconds: Math.floor(process.uptime()),
          queueLag: 0,
        });
      } catch (err) {
        logger.warn({ workerId: this.workerId, err }, 'Worker heartbeat failed');
      }
    }, env.WORKER_HEARTBEAT_INTERVAL_MS);

    while (this.isRunning) {
      if (this.isDraining) {
        // Wait for in-flight jobs to finish then exit cleanly
        if (this.inFlightJobs.size === 0) break;
        await this.sleep(500);
        continue;
      }

      const claimedCount = await this.pollForJobs();

      if (claimedCount === 0) {
        // Exponential backoff on empty polls — reduces DB load when queue is idle
        this.pollBackoffMs = Math.min(this.pollBackoffMs * 1.5, env.WORKER_MAX_BACKOFF_MS);
        await this.sleep(this.pollBackoffMs);
      } else {
        // Reset backoff on a successful claim — stay responsive
        this.pollBackoffMs = env.WORKER_POLL_INTERVAL_MS;
        await this.sleep(env.WORKER_POLL_INTERVAL_MS);
      }
    }

    // Wait for all in-flight jobs to settle before stopping
    if (this.inFlightJobs.size > 0) {
      logger.info({ count: this.inFlightJobs.size }, 'Waiting for in-flight jobs to finish...');
      await Promise.allSettled(this.inFlightJobs);
    }

    this.stop();
    logger.info({ workerId: this.workerId }, 'Worker daemon stopped cleanly');
  }

  /**
   * Polls each assigned queue for claimable jobs.
   * Respects worker-level concurrency limit (WORKER_CONCURRENCY_LIMIT).
   * Returns the total number of jobs claimed in this cycle.
   */
  private async pollForJobs(): Promise<number> {
    const maxConcurrency = env.WORKER_CONCURRENCY_LIMIT;
    const availableSlots = maxConcurrency - this.inFlightJobs.size;
    if (availableSlots <= 0) return 0;

    let totalClaimed = 0;

    for (const queueId of this.queueIds) {
      if (this.isDraining) break;
      const remainingSlots = maxConcurrency - this.inFlightJobs.size;
      if (remainingSlots <= 0) break;

      try {
        const jobs = await apiClient.post<ClaimedJob[]>(`/api/v1/workers/${this.workerId}/claim`, {
          queueId,
          maxJobs: remainingSlots,
          visibilityTimeoutMs: env.VISIBILITY_TIMEOUT_MS,
        });

        for (const job of jobs) {
          const executor = new JobExecutor();
          const promise = executor.execute(this.workerId, job).finally(() => {
            this.inFlightJobs.delete(promise);
          });
          // We track the promise after assigning it to the variable
          this.inFlightJobs.add(promise);
          totalClaimed++;
        }
      } catch (err) {
        logger.warn({ queueId, err }, 'Job claim request failed — will retry next poll');
      }
    }

    return totalClaimed;
  }

  /**
   * Initiates graceful drain:
   *   1. Notifies backend (DRAINING state).
   *   2. Stops accepting new polls.
   *   3. Lets in-flight executions finish.
   */
  async drain(): Promise<void> {
    logger.info({ workerId: this.workerId }, 'Initiating graceful drain...');
    this.isDraining = true;

    try {
      await apiClient.post(`/api/v1/workers/${this.workerId}/shutdown/initiate`, {});
    } catch (err) {
      logger.warn({ err }, 'Failed to notify backend of drain — continuing local drain');
    }
  }

  /**
   * Final offline transition after drain completes.
   */
  async offline(): Promise<void> {
    try {
      await apiClient.post(`/api/v1/workers/${this.workerId}/shutdown/complete`, {});
    } catch (err) {
      logger.warn({ err }, 'Failed to notify backend of offline transition');
    }
  }

  private stop(): void {
    this.isRunning = false;
    if (this.workerHeartbeatTimer) {
      clearInterval(this.workerHeartbeatTimer);
      this.workerHeartbeatTimer = null;
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
