import { getRedisClient, isRedisReady } from '../utils/redis.js';
import { logger } from '@novaflow/shared';

export class QueueThrottlerService {
  /**
   * Tracks and increments throughput of a queue.
   * Throttles (returns true) if the limit is exceeded.
   */
  async throttleClaim(queueId: string, limitPerSecond: number, jobsToClaim: number): Promise<boolean> {
    if (!isRedisReady()) {
      // Fail-open: log warning and bypass throttling
      logger.warn({ queueId }, 'Redis is offline. Throttler running in fail-open mode.');
      return false;
    }

    const redis = getRedisClient();
    if (!redis) return false;

    const key = `throttle:claims:${queueId}:${Math.floor(Date.now() / 1000)}`;

    try {
      const current = await redis.get(key);
      const currentCount = current ? parseInt(current, 10) : 0;

      if (currentCount + jobsToClaim > limitPerSecond) {
        logger.warn({ queueId, currentCount, limitPerSecond }, 'Queue claiming rate limit hit');
        return true;
      }

      const multi = redis.multi();
      multi.incrby(key, jobsToClaim);
      multi.expire(key, 2);
      await multi.exec();

      return false;
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : err, queueId }, 'Error checking queue throttle. Failing open.');
      return false;
    }
  }
}

export const queueThrottlerService = new QueueThrottlerService();
