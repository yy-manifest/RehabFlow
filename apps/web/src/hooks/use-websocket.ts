/**
 * WebSocket Hook — Real-time notifications
 *
 * Connects to the WebSocket server with auth token.
 * Receives alert toasts, task updates, care-due reminders.
 */
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

interface WsMessage {
  type: string;
  alertId?: string;
  taskId?: string;
  priority?: string;
  title?: string;
  timestamp?: string;
  [key: string]: unknown;
}

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<WsMessage | null>(null);
  const [messages, setMessages] = useState<WsMessage[]>([]);
  const reconnectTimer = useRef<NodeJS.Timeout>();

  const connect = useCallback(() => {
    const token = localStorage.getItem('rehabflow-token');
    if (!token) return;

    const wsUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000')
      .replace('http', 'ws');

    const ws = new WebSocket(`${wsUrl}/ws?token=${token}`);

    ws.onopen = () => {
      setIsConnected(true);
      console.log('[WS] Connected');
    };

    ws.onmessage = (event) => {
      try {
        const msg: WsMessage = JSON.parse(event.data);
        setLastMessage(msg);
        setMessages((prev) => [...prev.slice(-99), msg]); // Keep last 100
      } catch {
        console.warn('[WS] Invalid message:', event.data);
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      console.log('[WS] Disconnected, reconnecting in 5s...');
      reconnectTimer.current = setTimeout(connect, 5000);
    };

    ws.onerror = () => {
      ws.close();
    };

    wsRef.current = ws;
  }, []);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const clearMessages = useCallback(() => setMessages([]), []);

  return { isConnected, lastMessage, messages, clearMessages };
}
