/**
 * Therapy Programs — Creation, approval queue, sessions
 *
 * Physiotherapist: Create drafts, submit for approval
 * Physiatrist: Approve/reject/request modifications
 */
'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ClinicalRole } from '@rehabflow/shared';
import { formatDate } from '@/lib/utils';

export default function TherapyPage() {
  const { hasRole } = useAuth();
  const [statusFilter, setStatusFilter] = useState('');
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['therapy', 'programs', statusFilter],
    queryFn: () => api.therapy.programs({ status: statusFilter || undefined }),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => api.therapy.approve(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['therapy'] }),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.therapy.reject(id, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['therapy'] }),
  });

  const submitMutation = useMutation({
    mutationFn: (id: string) => api.therapy.submit(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['therapy'] }),
  });

  const statusColors: Record<string, string> = {
    draft: 'bg-gray-100 text-gray-700',
    pending_approval: 'bg-yellow-100 text-yellow-800',
    approved: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
    modification_requested: 'bg-orange-100 text-orange-800',
    expired: 'bg-gray-100 text-gray-500',
    discontinued: 'bg-gray-100 text-gray-500',
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Therapy Programs</h1>
        {hasRole(ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST) && (
          <Button>+ New Program</Button>
        )}
      </div>

      {/* Status filter */}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={!statusFilter ? 'default' : 'outline'} onClick={() => setStatusFilter('')}>All</Button>
        {hasRole(ClinicalRole.PHYSIATRIST) && (
          <Button size="sm" variant={statusFilter === 'pending_approval' ? 'default' : 'outline'}
            onClick={() => setStatusFilter('pending_approval')}>
            ⏳ Pending Approval
          </Button>
        )}
        <Button size="sm" variant={statusFilter === 'approved' ? 'default' : 'outline'} onClick={() => setStatusFilter('approved')}>
          ✅ Active
        </Button>
        <Button size="sm" variant={statusFilter === 'draft' ? 'default' : 'outline'} onClick={() => setStatusFilter('draft')}>
          📝 Drafts
        </Button>
      </div>

      {/* Programs list */}
      <div className="space-y-3">
        {!data?.programs?.length ? (
          <Card>
            <CardContent className="py-12 text-center text-gray-500">
              No programs found
            </CardContent>
          </Card>
        ) : (
          data.programs.map((prog: any) => (
            <Card key={prog.program_id} className={
              prog.status === 'pending_approval' ? 'border-yellow-200' :
              prog.status === 'approved' ? 'border-green-200' : ''
            }>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold">{prog.program_name}</h3>
                      <Badge className={statusColors[prog.status] || ''}>
                        {prog.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="text-sm text-gray-600">
                      Patient: {prog.first_name} {prog.last_name} •
                      Created by: {prog.created_by_name}
                      {prog.physiatrist_name ? ` • Approved by: Dr. ${prog.physiatrist_name}` : ''}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      {prog.frequency_per_week}x/week • {prog.duration_weeks} weeks •
                      {prog.session_duration_minutes} min sessions
                    </p>
                    {prog.description && (
                      <p className="text-sm text-gray-700 mt-2">{prog.description}</p>
                    )}
                    {prog.rejection_reason && (
                      <div className="mt-2 rounded-md bg-red-50 p-2 text-sm text-red-700">
                        <strong>Rejection reason:</strong> {prog.rejection_reason}
                      </div>
                    )}
                    {prog.modification_notes && (
                      <div className="mt-2 rounded-md bg-orange-50 p-2 text-sm text-orange-700">
                        <strong>Modification requested:</strong> {prog.modification_notes}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 ml-4">
                    {/* Submit for approval — Physiotherapist with draft */}
                    {prog.status === 'draft' && hasRole(ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST) && (
                      <Button size="sm" onClick={() => submitMutation.mutate(prog.program_id)}>
                        Submit for Approval
                      </Button>
                    )}

                    {/* Approve — Physiatrist ONLY */}
                    {prog.status === 'pending_approval' && hasRole(ClinicalRole.PHYSIATRIST) && (
                      <>
                        <Button size="sm" variant="clinical" onClick={() => approveMutation.mutate(prog.program_id)}>
                          ✅ Approve
                        </Button>
                        <Button size="sm" variant="destructive"
                          onClick={() => {
                            const reason = prompt('Rejection reason (required):');
                            if (reason) rejectMutation.mutate({ id: prog.program_id, reason });
                          }}>
                          ✕ Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Authority notice for Physiotherapists */}
      {hasRole(ClinicalRole.PHYSIOTHERAPIST) && (
        <div className="rounded-lg bg-blue-50 border border-blue-200 p-4 text-sm text-blue-700">
          <strong>Note:</strong> Programs must be approved by a Physiatrist before they become active and sessions can be scheduled. You can create drafts and submit for review.
        </div>
      )}
    </div>
  );
}
