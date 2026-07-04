import app from './app.js';
import { createServer } from 'http';
import { env, logger } from '@novaflow/shared';
import { schedulerService } from './services/scheduler.service.js';
import { recoveryService } from './services/recovery.service.js';
import { metricsService } from './services/metrics.service.js';
import { initSocketServer } from './socket/socket.js';
import { leaderElectionService } from './services/leader-election.service.js';
import { getRedisClient } from './utils/redis.js';

const PORT = env.PORT || 3000;
const httpServer = createServer(app);

// Initialize WebSockets
initSocketServer(httpServer);

// Trigger Redis Client initialization
getRedisClient();

const server = httpServer.listen(PORT, () => {
  logger.info(`NovaFlow Backend Server is running in ${env.NODE_ENV} mode on port ${PORT}`);
  logger.info(`Swagger API Documentation available at http://localhost:${PORT}/docs`);

  // Initialize Leader Election
  // Start sweeps only when node is elected LEADER. Suspend them on DEMOTION.
  leaderElectionService.start(
    () => {
      schedulerService.start();
      recoveryService.start();
      metricsService.start();
    },
    () => {
      schedulerService.stop();
      recoveryService.stop();
      metricsService.stop();
    }
  );
});

const shutdown = (signal: string) => {
  logger.info(`${signal} signal received: stopping background services and closing HTTP server`);

  // Stop leader election and background loops gracefully
  leaderElectionService.stop();
  schedulerService.stop();
  recoveryService.stop();
  metricsService.stop();

  server.close(() => {
    logger.info('HTTP server closed cleanly');
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
