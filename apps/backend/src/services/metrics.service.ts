import prisma from '../prisma/client.js';
import { logger } from '@novaflow/shared';
import { queueRepository } from '../repositories/queue.repository.js';

const METRICS_SWEEP_INTERVAL_MS = Number(process.env.METRICS_SWEEP_INTERVAL_MS) || 10000;

export class MetricsService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private isRunning = false;

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    logger.info({ intervalMs: METRICS_SWEEP_INTERVAL_MS }, 'Metrics collection loop started');
    this.timer = setInterval(() => this.runCollectionSweep(), METRICS_SWEEP_INTERVAL_MS);
    this.runCollectionSweep();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
    logger.info('Metrics collection loop stopped');
  }

  /**
   * Periodically collects metrics across all active queues and persists
   * a timeseries metric snapshot in the database.
   */
  private async runCollectionSweep(): Promise<void> {
    try {
      const queues = await prisma.queue.findMany({ select: { id: true } });
      const snapshotTime = new Date();

      for (const queue of queues) {
        try {
          const stats = await queueRepository.getStats(queue.id);
          const counts = stats.jobCounts;

          // Simple calculations for averages and timeseries metadata
          await prisma.queueMetric.upsert({
            where: {
              queueId_snapshotTime: {
                queueId: queue.id,
                snapshotTime,
              },
            },
            create: {
              queueId: queue.id,
              pendingJobs: counts.queued + counts.scheduled + counts.claimed,
              runningJobs: counts.running,
              completedJobs: counts.completed,
              failedJobs: counts.failed,
              deadLetterCount: counts.deadLetter,
              queueLength: counts.queued + counts.running + counts.claimed + counts.scheduled,
              successRate: stats.successRate,
              failureRate: stats.failureRate,
              throughput: stats.totalProcessed,
              snapshotTime,
            },
            update: {},
          });
        } catch (err) {
          logger.error({ queueId: queue.id, err }, 'Failed to record metrics for queue');
        }
      }
    } catch (err) {
      logger.error({ err }, 'Error in metrics collection sweep');
    }
  }

  /**
   * Retrieves historical queue metrics to plot charts on the dashboard.
   */
  async getQueueMetricHistory(queueId: string, limit = 50) {
    return prisma.queueMetric.findMany({
      where: { queueId },
      orderBy: { snapshotTime: 'desc' },
      take: limit,
    });
  }
}

export const metricsService = new MetricsService();
