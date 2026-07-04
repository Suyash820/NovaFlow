import { env, logger } from '@novaflow/shared';

/**
 * Lightweight typed HTTP client for the NovaFlow backend REST API.
 * The worker daemon communicates with the backend exclusively through
 * this client — it never touches the database directly.
 */
export class ApiClient {
  private readonly baseUrl: string;
  private readonly token: string;

  constructor() {
    this.baseUrl = env.BACKEND_URL;
    this.token = env.WORKER_API_TOKEN;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => 'unknown error');
      throw new Error(`API ${method} ${path} → ${res.status}: ${text}`);
    }

    const json = await res.json() as { data: T };
    return json.data;
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, body);
  }
}

export const apiClient = new ApiClient();

/**
 * Job payload shape returned by the claim endpoint.
 * Uses snake_case column names as returned by the raw SQL query in claimNextJobs.
 */
export interface ClaimedJob {
  id: string;
  name: string;
  type: string;
  status: string;
  payload: Record<string, unknown>;
  priority: number;
  queueId: string;
  workerId: string;
  claimedAt: string;
  heartbeatTimeoutAt: string;
  maxRetries: number;
  retryCount: number;
}

/**
 * JobExecutor handles the lifecycle of a single claimed job:
 *   CLAIMED → RUNNING (via start)
 *   RUNNING → COMPLETED or FAILED (via complete/fail)
 *
 * While the job is RUNNING, a heartbeat interval keeps renewing the
 * heartbeatTimeoutAt so the Recovery Engine does not treat it as orphaned.
 */
export class JobExecutor {
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  async execute(workerId: string, job: ClaimedJob): Promise<void> {
    logger.info({ jobId: job.id, jobName: job.name }, 'Starting job execution');

    try {
      // Transition CLAIMED → RUNNING
      await apiClient.post(`/api/v1/workers/${workerId}/jobs/${job.id}/start`, {});

      // Start sending execution heartbeats while job runs
      this.startHeartbeat(workerId, job.id);

      // ------------------------------------------------------------------
      // PLACEHOLDER: In a real implementation, the worker would load and
      // invoke a handler function registered for job.type (handler registry).
      // For Phase 7 the executor simulates a 200ms workload so the
      // pipeline compiles and runs end-to-end.
      // ------------------------------------------------------------------
      await this.runJobHandler(job);

      // Stop heartbeat and transition RUNNING → COMPLETED
      this.stopHeartbeat();
      await apiClient.post(`/api/v1/workers/${workerId}/jobs/${job.id}/complete`, {});
      logger.info({ jobId: job.id }, 'Job completed successfully');
    } catch (err) {
      this.stopHeartbeat();
      const error = err instanceof Error ? err.message : String(err);
      logger.error({ jobId: job.id, error }, 'Job execution failed');

      try {
        await apiClient.post(`/api/v1/workers/${workerId}/jobs/${job.id}/fail`, { error });
      } catch (failErr) {
        logger.error({ jobId: job.id, failErr }, 'Failed to report job failure to backend');
      }
    }
  }

  /**
   * Simulates executing the job payload.
   * Replace this with a handler registry lookup in production.
   */
  private runJobHandler(_job: ClaimedJob): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 200));
  }

  private startHeartbeat(workerId: string, jobId: string): void {
    this.heartbeatTimer = setInterval(async () => {
      try {
        await apiClient.post(`/api/v1/workers/${workerId}/jobs/${jobId}/heartbeat`, {
          visibilityTimeoutMs: env.VISIBILITY_TIMEOUT_MS,
        });
      } catch (err) {
        logger.warn({ jobId, err }, 'Execution heartbeat renewal failed');
      }
    }, env.EXECUTION_HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
}
