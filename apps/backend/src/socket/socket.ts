import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import { logger } from '@novaflow/shared';
import { verifyAccessToken } from '../utils/jwt.js';
import prisma from '../prisma/client.js';

let io: SocketIOServer | null = null;

interface AuthenticatedSocket extends Socket {
  user?: {
    id: string;
    email: string;
  };
}

export function initSocketServer(server: HttpServer): SocketIOServer {
  io = new SocketIOServer(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  // JWT Authentication middleware on Socket.IO Handshake
  io.use((socket: AuthenticatedSocket, next) => {
    try {
      const authHeader = socket.handshake.headers.authorization || socket.handshake.auth?.token;
      if (!authHeader || typeof authHeader !== 'string') {
        return next(new Error('Authentication error: Token required'));
      }

      const token = authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : authHeader;
      const payload = verifyAccessToken(token);
      
      socket.user = { id: payload.sub, email: payload.email };
      next();
    } catch (err) {
      logger.warn({ socketId: socket.id, err: err instanceof Error ? err.message : err }, 'Socket.IO handshake authentication failed');
      next(new Error('Authentication error: Invalid or expired token'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    logger.info({ socketId: socket.id, userId: socket.user?.id }, 'Secure WebSocket connection established');

    // Authorize project subscription based on user membership
    socket.on('subscribe:project', async (projectId: string) => {
      try {
        if (!socket.user) throw new Error('Unauthenticated');

        const project = await prisma.project.findUnique({
          where: { id: projectId },
          select: { organizationId: true },
        });

        if (!project) {
          logger.warn({ socketId: socket.id, projectId }, 'Subscription rejected: Project not found');
          socket.emit('error', { message: 'Project not found' });
          return;
        }

        const member = await prisma.organizationMember.findUnique({
          where: {
            organizationId_userId: {
              organizationId: project.organizationId,
              userId: socket.user.id,
            },
          },
        });

        if (!member) {
          logger.warn({ socketId: socket.id, projectId, userId: socket.user.id }, 'Subscription rejected: Forbidden');
          socket.emit('error', { message: 'Forbidden' });
          return;
        }

        socket.join(`project:${projectId}`);
        logger.info({ socketId: socket.id, projectId }, 'Authorized client joined project room');
      } catch (err) {
        logger.error({ socketId: socket.id, projectId, err: err instanceof Error ? err.message : err }, 'Error in subscribe:project');
      }
    });

    socket.on('unsubscribe:project', (projectId: string) => {
      socket.leave(`project:${projectId}`);
      logger.info({ socketId: socket.id, projectId }, 'Client left project room');
    });

    // Authorize queue subscription based on project permissions
    socket.on('subscribe:queue', async (queueId: string) => {
      try {
        if (!socket.user) throw new Error('Unauthenticated');

        const queue = await prisma.queue.findUnique({
          where: { id: queueId },
          select: { projectId: true },
        });

        if (!queue) {
          logger.warn({ socketId: socket.id, queueId }, 'Subscription rejected: Queue not found');
          socket.emit('error', { message: 'Queue not found' });
          return;
        }

        const project = await prisma.project.findUnique({
          where: { id: queue.projectId },
          select: { organizationId: true },
        });

        if (!project) {
          logger.warn({ socketId: socket.id, queueId }, 'Subscription rejected: Project not found');
          socket.emit('error', { message: 'Project not found' });
          return;
        }

        const member = await prisma.organizationMember.findUnique({
          where: {
            organizationId_userId: {
              organizationId: project.organizationId,
              userId: socket.user.id,
            },
          },
        });

        if (!member) {
          logger.warn({ socketId: socket.id, queueId, userId: socket.user.id }, 'Subscription rejected: Forbidden');
          socket.emit('error', { message: 'Forbidden' });
          return;
        }

        socket.join(`queue:${queueId}`);
        logger.info({ socketId: socket.id, queueId }, 'Authorized client joined queue room');
      } catch (err) {
        logger.error({ socketId: socket.id, queueId, err: err instanceof Error ? err.message : err }, 'Error in subscribe:queue');
      }
    });

    socket.on('unsubscribe:queue', (queueId: string) => {
      socket.leave(`queue:${queueId}`);
      logger.info({ socketId: socket.id, queueId }, 'Client left queue room');
    });

    socket.on('disconnect', () => {
      logger.info({ socketId: socket.id }, 'WebSocket connection disconnected');
    });
  });

  return io;
}

export function getIO(): SocketIOServer {
  if (!io) {
    throw new Error('Socket.io server has not been initialized. Call initSocketServer first.');
  }
  return io;
}

export function emitSocketEvent(room: string, event: string, payload: any) {
  try {
    const ioServer = getIO();
    ioServer.to(room).emit(event, payload);
  } catch (err) {
    logger.debug({ err: err instanceof Error ? err.message : err }, 'Silent socket event skip (Server uninitialized/offline)');
  }
}
