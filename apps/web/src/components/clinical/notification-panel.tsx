/**
 * Notification Panel — Slide-out panel for real-time notifications
 *
 * Powered by WebSocket. Shows alert toasts, task updates, care reminders.
 * Priority-sorted: critical first, then by time.
 */
'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useWebSocket } from '@/hooks/use-websocket';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatRelativeTime } from '@/lib/utils';

interface NotificationPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function NotificationPanel({ isOpen, onClose }: NotificationPanelProps) {
  const { messages: wsMessages, isConnected } = useWebSocket();

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.alerts.notifications(),
    refetchInterval: 30000,
  });

  const notifications = data?.notifications || [];
  const unreadCount = data?.unreadCount || 0;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/20" onClick={onClose} />

      {/* Panel */}
      <div className="relative w-full max-w-md bg-white shadow-xl flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center justify-between border-b p-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold">Notifications</h2>
            {unreadCount > 0 && (
              <Badge variant="critical">{unreadCount}</Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className={`h-2 w-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
            <span className="text-xs text-gray-500">{isConnected ? 'Live' : 'Reconnecting...'}</span>
            <button onClick={onClose} className="ml-2 text-gray-400 hover:text-gray-600 text-xl">✕</button>
          </div>
        </div>

        {/* Real-time messages from WebSocket */}
        {wsMessages.filter(m => m.type !== 'connected').length > 0 && (
          <div className="border-b bg-blue-50 p-3">
            <p className="text-xs font-medium text-blue-700 mb-2">🔴 Live Updates</p>
            {wsMessages
              .filter(m => m.type !== 'connected')
              .slice(-5)
              .reverse()
              .map((msg, i) => (
                <div key={i} className="rounded-md bg-white border p-2 mb-1 text-sm">
                  <div className="flex items-center gap-2">
                    {msg.priority && <Badge variant={msg.priority as any}>{msg.priority}</Badge>}
                    <span className="font-medium">{msg.title || msg.type}</span>
                  </div>
                  {msg.timestamp && (
                    <span className="text-xs text-gray-400">{formatRelativeTime(msg.timestamp)}</span>
                  )}
                </div>
              ))}
          </div>
        )}

        {/* Stored notifications */}
        <div className="flex-1 overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <span className="text-4xl mb-2">🔔</span>
              <p>No notifications</p>
            </div>
          ) : (
            <div className="divide-y">
              {notifications.map((notif: any) => (
                <div key={notif.notification_id}
                  className={`p-4 hover:bg-gray-50 transition-colors ${!notif.is_read ? 'bg-blue-50/50' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant={notif.priority as any}>{notif.priority}</Badge>
                        {!notif.is_read && <div className="h-2 w-2 rounded-full bg-blue-600" />}
                      </div>
                      <p className="text-sm font-medium">{notif.title}</p>
                      {notif.body && <p className="text-xs text-gray-600 mt-0.5">{notif.body}</p>}
                    </div>
                    <span className="text-xs text-gray-400 whitespace-nowrap">
                      {formatRelativeTime(notif.created_at)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t p-3 flex justify-between">
          <Button variant="ghost" size="sm">Mark all read</Button>
          <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}
