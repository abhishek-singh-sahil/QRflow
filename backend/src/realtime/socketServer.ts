import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

let io: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.allowedOrigins.includes(origin)) return callback(null, true);
        return callback(null, true);
      },
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    const auth = (socket.handshake.auth || {}) as Record<string, string>;
    const query = (socket.handshake.query || {}) as Record<string, string>;
    const businessId = (auth.businessId || query.businessId || '').trim();
    const role = (auth.role || query.role || 'dashboard').trim();

    if (businessId) {
      void socket.join(`business:${businessId}`);
    }
    if (role === 'desktop') {
      void socket.join('reception:desktop');
    }

    logger.info({ socketId: socket.id, businessId, role }, 'Socket.io client connected');

    socket.on('join-business', (nextBusinessId: string) => {
      if (typeof nextBusinessId === 'string' && nextBusinessId.trim()) {
        void socket.join(`business:${nextBusinessId.trim()}`);
      }
    });

    socket.on('disconnect', (reason) => {
      logger.debug({ socketId: socket.id, reason }, 'Socket.io client disconnected');
    });
  });

  return io;
}

export function getSocketServer(): SocketIOServer | null {
  return io;
}

export function emitToBusiness(businessId: string, event: string, payload: unknown) {
  if (!io) return;
  io.to(`business:${businessId}`).emit(event, payload);
  io.to('reception:desktop').emit(event, payload);
}
