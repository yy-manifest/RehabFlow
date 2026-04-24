/**
 * Header Bar — Notifications bell, user info, tenant name
 */
'use client';

import { useAuth } from '@/hooks/use-auth';
import { useWebSocket } from '@/hooks/use-websocket';
import { Badge } from '@/components/ui/badge';

export function Header() {
  const { user } = useAuth();
  const { isConnected, messages } = useWebSocket();

  const unreadAlerts = messages.filter(
    (m) => m.type === 'alert' && m.priority === 'critical'
  ).length;

  return (
    <header className="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-6">
      <div className="flex items-center gap-4">
        <h2 className="text-lg font-semibold text-gray-800">
          SCI Rehabilitation Center
        </h2>
      </div>

      <div className="flex items-center gap-4">
        {/* Connection status */}
        <div className="flex items-center gap-1.5">
          <div className={`h-2 w-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
          <span className="text-xs text-gray-500">
            {isConnected ? 'Live' : 'Offline'}
          </span>
        </div>

        {/* Notifications bell */}
        <button className="relative rounded-lg p-2 hover:bg-gray-100 transition-colors">
          <span className="text-xl">🔔</span>
          {unreadAlerts > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
              {unreadAlerts}
            </span>
          )}
        </button>

        {/* User info */}
        {user && (
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-brand-700 text-sm font-bold">
              {user.firstName[0]}{user.lastName[0]}
            </div>
            <div className="hidden sm:block">
              <p className="text-sm font-medium">{user.firstName}</p>
              <Badge variant="outline">{user.role}</Badge>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
