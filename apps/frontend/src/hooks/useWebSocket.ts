import { useEffect } from 'react';
import { socketService } from '../services/socket.service';

export function useWebSocket(
  event: string,
  callback: (data: any) => void,
  projectId?: string,
  queueId?: string
) {
  useEffect(() => {
    socketService.connect(projectId, queueId);

    socketService.on(event, callback);

    return () => {
      socketService.off(event, callback);
    };
  }, [event, callback, projectId, queueId]);
}
