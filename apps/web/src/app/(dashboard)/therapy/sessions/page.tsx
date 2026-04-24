/**
 * Therapy Session Schedule — Day/Week view with execution controls
 *
 * Physiotherapist: See my sessions, start/complete them
 * Reception: See all sessions, schedule new ones
 * Supervisor/Physiatrist: Full oversight, reassign, mark missed
 */
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatDate, cn } from '@/lib/utils';
import { ClinicalRole } from '@rehabflow/shared';

type ViewMode = 'today' | 'my' | 'all';

export default function SessionSchedulePage() {
  const { user, hasRole } = useAuth();
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<ViewMode>(
    hasRole(ClinicalRole.PHYSIOTHERAPIST) ? 'my' : 'today'
  );
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split('T')[0]
  );

  // Queries
  const { data: todayData } = useQuery({
    queryKey: ['sessions', 'today'],
    queryFn: () => api.sessions.today(),
    enabled: viewMode === 'today',
    refetchInterval: 30000,
  });

  const { data: myData } = useQuery({
    queryKey: ['sessions', 'my', selectedDate],
    queryFn: () => api.sessions.my({ date: selectedDate }),
    enabled: viewMode === 'my',
    refetchInterval: 30000,
  });

  const { data: allData } = useQuery({
    queryKey: ['sessions', 'all', selectedDate],
    queryFn: () => api.sessions.list({ date: selectedDate }),
    enabled: viewMode === 'all',
    refetchInterval: 30000,
  });

  const sessions =
    viewMode === 'today' ? todayData?.sessions :
    viewMode === 'my' ? myData?.sessions :
    allData?.sessions;

  // Mutations
  const startMutation = useMutation({
    mutationFn: (id: string) => api.sessions.start(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });

  const completeMutation = useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      api.sessions.complete(id, { completionNote: note }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.sessions.cancel(id, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });

  const missedMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.sessions.missed(id, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });

  // Session status colors & icons
  const statusConfig: Record<string, { color: string; icon: string; label: string }> = {
    scheduled: { color: 'bg-blue-100 text-blue-800', icon: '📅', label: 'Scheduled' },
    in_progress: { color: 'bg-green-100 text-green-800', icon: '▶️', label: 'In Progress' },
    completed: { color: 'bg-gray-100 text-gray-600', icon: '✅', label: 'Completed' },
    cancelled: { color: 'bg-yellow-100 text-yellow-700', icon: '❌', label: 'Cancelled' },
    missed: { color: 'bg-red-100 text-red-800', icon: '⚠️', label: 'Missed' },
    no_show: { color: 'bg-red-100 text-red-700', icon: '👻', label: 'No Show' },
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Therapy Sessions</h1>
        <div className="flex gap-2">
          <Link href="/therapy/sessions/new">
            <Button>+ Schedule Session</Button>
          </Link>
        </div>
      </div>

      {/* View mode tabs */}
      <div className="flex items-center gap-4 border-b">
        <div className="flex gap-1">
          {hasRole(ClinicalRole.PHYSIOTHERAPIST) && (
            <button onClick={() => setViewMode('my')}
              className={cn('px-4 py-2 text-sm font-medium border-b-2 transition-colors',
                viewMode === 'my' ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500')}>
              My Sessions
            </button>
          )}
          <button onClick={() => setViewMode('today')}
            className={cn('px-4 py-2 text-sm font-medium border-b-2 transition-colors',
              viewMode === 'today' ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500')}>
            Today
          </button>
          <button onClick={() => setViewMode('all')}
            className={cn('px-4 py-2 text-sm font-medium border-b-2 transition-colors',
              viewMode === 'all' ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500')}>
            All Sessions
          </button>
        </div>

        {/* Date picker for all/my views */}
        {viewMode !== 'today' && (
          <Input type="date" value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-40 ml-auto" />
        )}
      </div>

      {/* Session summary stats */}
      {sessions && (
        <div className="flex gap-4">
          <div className="rounded-lg bg-blue-50 px-4 py-2 text-center">
            <p className="text-2xl font-bold text-blue-700">{sessions.filter((s: any) => s.status === 'scheduled').length}</p>
            <p className="text-xs text-blue-600">Scheduled</p>
          </div>
          <div className="rounded-lg bg-green-50 px-4 py-2 text-center">
            <p className="text-2xl font-bold text-green-700">{sessions.filter((s: any) => s.status === 'in_progress').length}</p>
            <p className="text-xs text-green-600">In Progress</p>
          </div>
          <div className="rounded-lg bg-gray-50 px-4 py-2 text-center">
            <p className="text-2xl font-bold text-gray-700">{sessions.filter((s: any) => s.status === 'completed').length}</p>
            <p className="text-xs text-gray-600">Completed</p>
          </div>
          <div className="rounded-lg bg-red-50 px-4 py-2 text-center">
            <p className="text-2xl font-bold text-red-700">{sessions.filter((s: any) => ['missed', 'cancelled'].includes(s.status)).length}</p>
            <p className="text-xs text-red-600">Missed/Cancelled</p>
          </div>
        </div>
      )}

      {/* Session timeline */}
      {!sessions?.length ? (
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            <p className="text-4xl mb-3">📅</p>
            <p className="text-lg">No sessions {viewMode === 'today' ? 'scheduled for today' : 'found'}</p>
            <Link href="/therapy/sessions/new">
              <Button variant="outline" className="mt-4">Schedule a Session</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {sessions.map((session: any) => {
            const config = statusConfig[session.status] || statusConfig.scheduled;
            const startTime = new Date(session.scheduled_start);
            const endTime = new Date(session.scheduled_end);
            const isNow = session.status === 'scheduled' &&
              startTime <= new Date() && endTime >= new Date();

            return (
              <Card key={session.session_id} className={cn(
                'transition-all',
                isNow && 'border-green-400 ring-2 ring-green-200',
                session.status === 'in_progress' && 'border-green-500 bg-green-50/30',
                session.status === 'missed' && 'border-red-300',
              )}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    {/* Time column */}
                    <div className="w-24 flex-shrink-0 text-center">
                      <p className="text-lg font-bold font-mono">
                        {startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                      <p className="text-xs text-gray-400">
                        {endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        {Math.round((endTime.getTime() - startTime.getTime()) / 60000)} min
                      </p>
                    </div>

                    {/* Session info */}
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span>{config.icon}</span>
                        <Badge className={config.color}>{config.label}</Badge>
                        {isNow && <Badge variant="success" className="animate-pulse">NOW</Badge>}
                        <span className="text-xs text-gray-400 capitalize">{session.session_type}</span>
                      </div>

                      <p className="font-medium">
                        {session.patient_first} {session.patient_last}
                        {session.room_name && <span className="text-gray-500 text-sm ml-2">Room {session.room_name}</span>}
                      </p>

                      <p className="text-sm text-gray-600">
                        Therapist: {session.therapist_first} {session.therapist_last}
                        {session.program_name && <span className="ml-2">• {session.program_name}</span>}
                      </p>

                      {session.completion_note && (
                        <p className="text-xs text-gray-500 mt-1 italic">"{session.completion_note}"</p>
                      )}
                      {session.cancellation_reason && (
                        <p className="text-xs text-red-600 mt-1">Cancelled: {session.cancellation_reason}</p>
                      )}
                      {session.missed_reason && (
                        <p className="text-xs text-red-600 mt-1">Missed: {session.missed_reason}</p>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div className="flex flex-col gap-2">
                      {/* Start session — Physiotherapist */}
                      {session.status === 'scheduled' && hasRole(ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST) && (
                        <Button size="sm" variant="clinical"
                          disabled={startMutation.isPending}
                          onClick={() => startMutation.mutate(session.session_id)}>
                          ▶️ Start
                        </Button>
                      )}

                      {/* Complete session */}
                      {session.status === 'in_progress' && hasRole(ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST) && (
                        <Button size="sm" variant="clinical"
                          disabled={completeMutation.isPending}
                          onClick={() => {
                            const note = prompt('Session completion notes (optional):');
                            completeMutation.mutate({ id: session.session_id, note: note || undefined });
                          }}>
                          ✅ Complete
                        </Button>
                      )}

                      {/* Cancel session */}
                      {['scheduled', 'in_progress'].includes(session.status) && (
                        <Button size="sm" variant="outline"
                          onClick={() => {
                            const reason = prompt('Cancellation reason (required):');
                            if (reason) cancelMutation.mutate({ id: session.session_id, reason });
                          }}>
                          Cancel
                        </Button>
                      )}

                      {/* Mark missed — Supervisor/Physiatrist */}
                      {session.status === 'scheduled' &&
                        new Date(session.scheduled_end) < new Date() &&
                        hasRole(ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST) && (
                        <Button size="sm" variant="destructive"
                          onClick={() => {
                            const reason = prompt('Missed session reason (required):');
                            if (reason) missedMutation.mutate({ id: session.session_id, reason });
                          }}>
                          ⚠️ Missed
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
