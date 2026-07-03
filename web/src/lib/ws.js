import { useEffect, useRef, useState } from 'react';

const buildWsUrl = (path = '/ws') => {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${protocol}://${window.location.host}${path}`;
};

export function useManagedSocket({ enabled = true, path = '/ws', onMessage }) {
  const [connected, setConnected] = useState(false);
  const retryRef = useRef(0);
  const aliveRef = useRef(false);
  const socketRef = useRef(null);
  const messageRef = useRef(onMessage);

  useEffect(() => {
    messageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (!enabled) return undefined;
    aliveRef.current = true;

    const connect = () => {
      const socket = new WebSocket(buildWsUrl(path));
      socketRef.current = socket;
      socket.onopen = () => {
        if (!aliveRef.current) return;
        retryRef.current = 0;
        setConnected(true);
      };
      socket.onmessage = (event) => {
        try {
          messageRef.current?.(JSON.parse(event.data));
        } catch {
          // ignore malformed frames
        }
      };
      socket.onclose = () => {
        if (!aliveRef.current) return;
        setConnected(false);
        retryRef.current += 1;
        window.setTimeout(() => {
          if (aliveRef.current) connect();
        }, Math.min(5000, 700 * retryRef.current));
      };
      socket.onerror = () => socket.close();
    };

    connect();
    return () => {
      aliveRef.current = false;
      socketRef.current?.close();
    };
  }, [enabled, path]);

  return connected;
}
