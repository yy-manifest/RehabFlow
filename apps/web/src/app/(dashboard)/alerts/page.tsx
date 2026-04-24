/**
 * Alerts & Tasks — Active care surfacing inbox
 */
'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { formatRelativeTime, getPriorityColor } from '@/lib/utils';

export default function AlertsPage() {
  const [tab, setTab] = useState<'alerts' | 'tasks'>('alerts');
  const [filter, setFilter] = useState<'active' | 'acknowledged' | 'resolved'>('active');
  const queryClient = useQueryClient();

  const { data: alertsData } = useQuery({
    queryKey: ['alerts', filter],
    queryFn: () => api.alerts.list({ status: filter }),
    refetchInterval: 15000,
  });

  const { data: tasksData } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => api.alerts.tasks(),
    refetchInterval: 15000,
  });

  const ackMutation = useMutation({
    mutationFn: (id: string) => api.alerts.acknowledge(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });

  const resolveMutation = useMutation({
    mutationFn: (id: string) => api.alerts.resolve(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Alerts & Tasks</h1>

      {/* Tabs */}
      <div className="flex gap-2 border-b">
        <button
          onClick={() => setTab('alerts')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === 'alerts' ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Alerts {alertsData?.alerts?.length ? `(${alertsData.alerts.length})` : ''}
        </button>
        <button
          onClick={() => setTab('tasks')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === 'tasks' ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          My Tasks {tasksData?.tasks?.length ? `(${tasksData.tasks.length})` : ''}
        </button>
      </div>

      {tab === 'alerts' && (
        <div className="space-y-4">
          {/* Status filter */}
          <div className="flex gap-2">
            {(['active', 'acknowledged', 'resolved'] as const).map((f) => (
              <Button
                key={f}
                variant={filter === f ? 'default' : 'outline'}
                size="sm"
                onClick={() => setFilter(f)}
                className="capitalize"
              >
                {f}
              </Button>
            ))}
          </div>

          {/* Alert list */}
          {!alertsData?.alerts?.length ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                {filter === 'active' ? '✅ No active alerts — great work!' : `No ${filter} alerts`}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {alertsData.alerts.map((alert: any) => (
                <Card key={alert.alert_id} className={`border-l-4 ${
                  alert.priority === 'critical' ? 'border-l-red-500' :
                  alert.priority === 'high' ? 'border-l-orange-500' :
                  alert.priority === 'medium' ? 'border-l-yellow-500' : 'border-l-blue-500'
                }`}>
                  <CardContent className="flex items-center justify-between p-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant={alert.priority as any}>{alert.priority}</Badge>
                        <span className="text-xs text-gray-400">{formatRelativeTime(alert.created_at)}</span>
                      </div>
                      <p className="font-medium">{alert.title}</p>
                      <p className="text-sm text-gray-600">
                        {alert.first_name} {alert.last_name}
                        {alert.room_name ? ` — Room ${alert.room_name}` : ''}
                      </p>
                    </div>
                    {filter === 'active' && (
                      <div className="flex gap-2 ml-4">
                        <Button size="sm" variant="outline" onClick={() => ackMutation.mutate(alert.alert_id)}>
                          Acknowledge
                        </Button>
                        <Button size="sm" variant="clinical" onClick={() => resolveMutation.mutate(alert.alert_id)}>
                          Resolve
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'tasks' && (
        <div className="space-y-2">
          {!tasksData?.tasks?.length ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                No pending tasks
              </CardContent>
            </Card>
          ) : (
            tasksData.tasks.map((task: any) => (
              <Card key={task.task_id}>
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant={task.priority as any}>{task.priority}</Badge>
                      <Badge variant="outline">{task.task_type.replace(/_/g, ' ')}</Badge>
                    </div>
                    <p className="font-medium">{task.title}</p>
                    {task.first_name && (
                      <p className="text-sm text-gray-600">{task.first_name} {task.last_name}</p>
                    )}
                  </div>
                  <Button size="sm" variant="clinical">
                    Complete
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
