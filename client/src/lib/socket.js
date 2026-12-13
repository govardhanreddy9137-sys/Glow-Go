import { io } from 'socket.io-client';

let socketInstance = null;

export function getSocket() {
  if (!socketInstance) {
    const isVercel = typeof window !== 'undefined' && window.location.hostname.includes('vercel.app');
    socketInstance = io('/', {
      transports: ['websocket', 'polling'],
      autoConnect: !isVercel,
    });
  }
  return socketInstance;
}
