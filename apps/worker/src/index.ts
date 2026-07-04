import { logger, env } from '@novaflow/shared';
import { apiClient } from './executor.js';
import { WorkerDaemon } from './worker.js';
import os from 'os';

/**
 * NovaFlow Worker Daemon — Entry Point
 *
 * Startup sequence:
 *   1. Register the worker with the backend (hostname + PID = unique instance identity).
 *   2. Receive the workerId and assigned queueIds from the backend.
 *   3. Start the polling daemon.
 *
 * Shutdown sequence (on SIGTERM / SIGINT):
 *   1. Drain (stop polls, finish in-flight jobs).
 *   2. Notify backend of OFFLINE state.
 *   3. Exit cleanly.
 */

const QUEUE_IDS: string[] = process.env.WORKER_QUEUE_IDS
  ? process.env.WORKER_QUEUE_IDS.split(',').map((id) => id.trim())
  : [];

async function bootstrap(): Promise<void> {
  logger.info(`NovaFlow Worker Daemon starting in ${env.NODE_ENV} mode`);

  // Register the worker — composite key: hostname + processId
  const registrationPayload = {
    hostname: os.hostname(),
    processId: process.pid,
    ipAddress: null,
    version: '1.0.0',
    queueIds: QUEUE_IDS,
  };

  logger.info({ registrationPayload }, 'Registering worker with backend...');

  const registration = await apiClient.post<{ id: string; queues: Array<{ id: string }> }>(
    '/api/v1/workers',
    registrationPayload
  );

  const workerId = registration.id;
  const queueIds = registration.queues.map((q) => q.id);

  logger.info(
    { workerId, assignedQueues: queueIds.length },
    `Worker registered successfully — Poll interval: ${env.WORKER_POLL_INTERVAL_MS}ms, Concurrency: ${env.WORKER_CONCURRENCY_LIMIT}`
  );

  const daemon = new WorkerDaemon(workerId, queueIds);

  // Graceful shutdown handlers
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutdown signal received — draining worker...');
    await daemon.drain();
    await daemon.offline();
    logger.info('Worker offline. Exiting.');
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Start polling (blocking until drain completes)
  await daemon.start();
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Worker daemon failed to start');
  process.exit(1);
});
