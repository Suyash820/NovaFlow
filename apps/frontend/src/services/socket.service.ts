import { io, Socket } from 'socket.io-client';

const BACKEND_URL = (import.meta as any).env.VITE_BACKEND_URL || 'http://localhost:3000';

class SocketService {
  private socket: Socket | null = null;

  connect(projectId?: string, queueId?: string) {
    if (this.socket?.connected) return;

    this.socket = io(BACKEND_URL, {
      transports: ['websocket', 'polling'],
    });

    this.socket.on('connect', () => {
      console.log('Connected to websocket server');
      if (projectId) this.subscribeToProject(projectId);
      if (queueId) this.subscribeToQueue(queueId);
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from websocket server');
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  subscribeToProject(projectId: string) {
    this.socket?.emit('subscribe:project', projectId);
  }

  unsubscribeFromProject(projectId: string) {
    this.socket?.emit('unsubscribe:project', projectId);
  }

  subscribeToQueue(queueId: string) {
    this.socket?.emit('subscribe:queue', queueId);
  }

  unsubscribeFromQueue(queueId: string) {
    this.socket?.emit('unsubscribe:queue', queueId);
  }

  on(event: string, callback: (data: any) => void) {
    this.socket?.on(event, callback);
  }

  off(event: string, callback?: (data: any) => void) {
    if (callback) {
      this.socket?.off(event, callback);
    } else {
      this.socket?.off(event);
    }
  }
}

export const socketService = new SocketService();
