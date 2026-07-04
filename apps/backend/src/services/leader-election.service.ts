import { randomUUID } from 'crypto';
import { getRedisClient, isRedisReady } from '../utils/redis.js';
import { logger } from '@novaflow/shared';

export class LeaderElectionService {
  private readonly lockKey = 'novaflow:leader';
  private readonly leaseDurationMs = 15000; // 15 seconds lease TTL
  private readonly heartbeatIntervalMs = 5000; // 5 seconds renewal interval
  
  public readonly instanceId: string;
  private isLeaderActive = false;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private leaderCallback?: () => void;
  private standbyCallback?: () => void;

  constructor() {
    this.instanceId = `${process.env.HOSTNAME || 'orchestrator'}:${process.pid}:${randomUUID()}`;
  }

  start(onLeader: () => void, onStandby: () => void) {
    this.leaderCallback = onLeader;
    this.standbyCallback = onStandby;

    logger.info({ instanceId: this.instanceId }, 'Leader election service started');
    
    // Poll to acquire or renew leader lease
    this.heartbeatTimer = setInterval(() => this.runElectionCycle(), this.heartbeatIntervalMs);
    this.runElectionCycle();
  }

  stop() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    
    this.releaseLock();
  }

  isLeader(): boolean {
    return this.isLeaderActive;
  }

  private async runElectionCycle() {
    // Redis Outage Fallback Policy:
    // If Redis is offline, suspend background loops immediately to prevent split-brain cron execution
    if (!isRedisReady()) {
      logger.error('Redis is offline. Suspending scheduler sweeps and reverting to STANDBY mode.');
      this.demoteToStandby();
      return;
    }

    const redis = getRedisClient();
    if (!redis) {
      this.demoteToStandby();
      return;
    }

    try {
      if (this.isLeaderActive) {
        // Owner-safe renewal using Lua Script
        const renewScript = `
          if redis.call("get", KEYS[1]) == ARGV[1] then
            return redis.call("pexpire", KEYS[1], ARGV[2])
          else
            return 0
          end
        `;
        
        const renewed = await redis.eval(renewScript, 1, this.lockKey, this.instanceId, String(this.leaseDurationMs));
        
        if (renewed === 1) {
          logger.debug({ instanceId: this.instanceId }, 'Leader lease successfully renewed');
        } else {
          logger.warn('Leader lease renewal rejected. Local node demoted to STANDBY.');
          this.demoteToStandby();
        }
      } else {
        // Attempt to acquire lock
        const acquired = await redis.set(
          this.lockKey,
          this.instanceId,
          'PX',
          this.leaseDurationMs,
          'NX'
        );

        if (acquired === 'OK') {
          this.promoteToLeader();
        } else {
          logger.debug('Leader lease is held by another instance. Node remaining in STANDBY.');
          this.demoteToStandby();
        }
      }
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : err }, 'Error in leader election cycle. Demoting to STANDBY.');
      this.demoteToStandby();
    }
  }

  private promoteToLeader() {
    if (this.isLeaderActive) return;
    this.isLeaderActive = true;
    logger.info({ instanceId: this.instanceId }, 'Local node PROMOTED to LEADER. Enabling background tasks.');
    if (this.leaderCallback) this.leaderCallback();
  }

  private demoteToStandby() {
    if (!this.isLeaderActive) return;
    this.isLeaderActive = false;
    logger.warn({ instanceId: this.instanceId }, 'Local node DEMOTED to STANDBY. Disabling background tasks.');
    if (this.standbyCallback) this.standbyCallback();
  }

  private async releaseLock() {
    if (!this.isLeaderActive || !isRedisReady()) return;

    const redis = getRedisClient();
    if (!redis) return;

    try {
      // Owner-safe release using Lua Script
      const releaseScript = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        else
          return 0
        end
      `;
      await redis.eval(releaseScript, 1, this.lockKey, this.instanceId);
      logger.info({ instanceId: this.instanceId }, 'Leader lease released cleanly');
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : err }, 'Failed to release leader lease during shutdown');
    }
  }
}

export const leaderElectionService = new LeaderElectionService();
