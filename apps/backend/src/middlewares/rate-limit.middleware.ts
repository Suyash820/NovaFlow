import { Request, Response, NextFunction } from 'express';
import { getRedisClient, isRedisReady } from '../utils/redis.js';
import { logger } from '@novaflow/shared';

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

/**
 * Redis-backed Sliding Window Rate Limiter with Fail-Open policy.
 */
export function rateLimiter(config: RateLimitConfig) {
  const { windowMs, maxRequests } = config;

  return async (req: any, res: any, next: NextFunction) => {
    // Fallback/Fail-Open if Redis is unavailable
    if (!isRedisReady()) {
      logger.warn('Redis is offline. Rate Limiter running in fail-open mode (request allowed).');
      return next();
    }

    const redis = getRedisClient();
    if (!redis) {
      return next();
    }

    // Identify user/session or fall back to IP Address
    const identifier = req.user?.id || req.sessionId || req.ip || 'anonymous';
    const key = `ratelimit:${req.method}:${req.baseUrl || req.path}:${identifier}`;

    try {
      const now = Date.now();
      const clearBefore = now - windowMs;

      // Pipeline for sliding window operations
      const multi = redis.multi();
      multi.zremrangebyscore(key, 0, clearBefore);
      multi.zadd(key, now, String(now));
      multi.zcard(key);
      multi.expire(key, Math.ceil(windowMs / 1000));

      const results = await multi.exec();
      if (!results || results.length < 3) {
        throw new Error('Pipeline execution failed');
      }

      const requestCount = results[2][1] as number;

      res.setHeader('X-RateLimit-Limit', maxRequests);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, maxRequests - requestCount));

      if (requestCount > maxRequests) {
        logger.warn({ identifier, key, requestCount, maxRequests }, 'Rate limit exceeded');
        return res.status(429).json({
          status: 'error',
          message: 'Too many requests. Please try again later.',
        });
      }

      next();
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : err, key }, 'Rate limit check failed. Failing open.');
      next();
    }
  };
}
