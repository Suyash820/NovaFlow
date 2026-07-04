import Redis from 'ioredis';
import { env, logger } from '@novaflow/shared';

let redisClient: Redis | null = null;
let isConnected = false;

export function getRedisClient(): Redis | null {
  if (redisClient) return redisClient;

  const redisUrl = env.REDIS_URL || 'redis://localhost:6379';

  try {
    redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      retryStrategy(times) {
        // Retry every 3 seconds up to 5 times, then return null to fail-over
        if (times > 5) return null;
        return 3000;
      },
    });

    redisClient.on('connect', () => {
      isConnected = true;
      logger.info('Connected to Redis server');
    });

    redisClient.on('error', (err) => {
      isConnected = false;
      logger.error({ err: err.message }, 'Redis client error encountered');
    });

    redisClient.on('close', () => {
      isConnected = false;
      logger.warn('Redis connection closed');
    });

  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : err }, 'Failed to initialize Redis client');
    redisClient = null;
  }

  return redisClient;
}

export function isRedisReady(): boolean {
  return isConnected && redisClient !== null && redisClient.status === 'ready';
}
