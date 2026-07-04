import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import swaggerJsdoc from 'swagger-jsdoc';
import { logger } from '@novaflow/shared';
import authRoutes from './routes/auth.routes.js';
import orgRoutes from './routes/org.routes.js';
import queueRoutes from './routes/queue.routes.js';
import retryPolicyRoutes from './routes/retryPolicy.routes.js';
import jobRoutes from './routes/job.routes.js';
import workerRoutes from './routes/worker.routes.js';
import executionRoutes from './routes/execution.routes.js';
import { errorHandler } from './middlewares/errorHandler.js';
import prisma from './prisma/client.js';

const app = express();

app.use(helmet());
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(compression());
app.use(cookieParser());
app.use(express.json());

// Swagger configuration
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'NovaFlow API Documentation',
      version: '1.0.0',
      description: 'Production-grade Distributed Job Scheduler REST APIs'
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Development Server'
      }
    ]
  },
  apis: ['./src/routes/*.ts', './src/app.ts']
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

/**
 * @openapi
 * /health:
 *   get:
 *     description: Detailed diagnostics check for administrators
 *     responses:
 *       200:
 *         description: Success with system health information
 *       503:
 *         description: Health checks failing
 */
app.get('/health', async (req, res) => {
  let dbHealthy = false;
  let redisHealthy = false;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbHealthy = true;
  } catch (err) {}

  try {
    const { isRedisReady } = await import('./utils/redis.js');
    redisHealthy = isRedisReady();
  } catch (err) {}

  const isHealthy = dbHealthy && redisHealthy;

  return res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'healthy' : 'unhealthy',
    timestamp: new Date().toISOString(),
    checks: {
      database: dbHealthy ? 'up' : 'down',
      redis: redisHealthy ? 'up' : 'down',
    },
  });
});

/**
 * @openapi
 * /live:
 *   get:
 *     description: Liveness check for orchestrator process
 *     responses:
 *       200:
 *         description: Node process is alive
 */
app.get('/live', (req, res) => {
  res.status(200).send('OK');
});

/**
 * @openapi
 * /ready:
 *   get:
 *     description: Readiness probe for traffic routing
 *     responses:
 *       200:
 *         description: Database and Redis are ready
 *       503:
 *         description: Critical connections are failing
 */
app.get('/ready', async (req, res) => {
  try {
    // Check PostgreSQL
    await prisma.$queryRaw`SELECT 1`;
    
    // Check Redis
    const { isRedisReady } = await import('./utils/redis.js');
    if (!isRedisReady()) {
      return res.status(503).send('REDIS_UNAVAILABLE');
    }

    res.status(200).send('READY');
  } catch (err) {
    res.status(503).send('SERVICE_UNAVAILABLE');
  }
});

// v1 API Route Mounts
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/organizations', orgRoutes);
app.use('/api/v1/projects/:projectId/queues', queueRoutes);
app.use('/api/v1/retry-policies', retryPolicyRoutes);
app.use('/api/v1/projects/:projectId/queues/:queueId/jobs', jobRoutes);
app.use('/api/v1/workers', workerRoutes);
app.use('/api/v1/workers', executionRoutes);

// Global Error Handler
app.use(errorHandler);

export default app;
