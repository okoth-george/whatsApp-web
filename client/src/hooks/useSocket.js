import { useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';

let socketInstance = null;

export function getSocket() { return socketInstance; }

export function useSocket(token, onEvent) {
  const handlersRef = useRef(onEvent);
  handlersRef.current = onEvent;

  useEffect(() => {
    if (!token) return;

    socketInstance = io(import.meta.env.VITE_SERVER_URL || '', {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionDelay: 1000,
      reconnectionAttempts: 10,
    });

    const s = socketInstance;

    s.on('new_message', (msg)       => handlersRef.current?.onMessage?.(msg));
    s.on('typing',      (data)      => handlersRef.current?.onTyping?.(data));
    s.on('presence',    (data)      => handlersRef.current?.onPresence?.(data));
    s.on('receipt',     (data)      => handlersRef.current?.onReceipt?.(data));
    s.on('connect',     ()          => handlersRef.current?.onConnect?.());
    s.on('disconnect',  ()          => handlersRef.current?.onDisconnect?.());

    // Heartbeat every 30s to keep presence alive
    const hb = setInterval(() => s.emit('heartbeat'), 30000);

    return () => {
      clearInterval(hb);
      s.disconnect();
      socketInstance = null;
    };
  }, [token]);

  const sendMessage = useCallback((roomId, content) => {
    return new Promise((resolve, reject) => {
      if (!socketInstance) return reject(new Error('Not connected'));
      socketInstance.emit('send_message', { roomId, content }, (res) => {
        res.error ? reject(new Error(res.error)) : resolve(res.message);
      });
    });
  }, []);

  const sendTyping = useCallback((roomId, typing) => {
    socketInstance?.emit(typing ? 'typing_start' : 'typing_stop', { roomId });
  }, []);

  const markRead = useCallback((roomId, messageId) => {
    socketInstance?.emit('mark_read', { roomId, messageId });
  }, []);

  return { sendMessage, sendTyping, markRead };
}
