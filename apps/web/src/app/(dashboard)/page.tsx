/**
 * Dashboard — Role-aware worklist view
 *
 * Nurse: Due care, active alerts, my tasks
 * Physiatrist: Pending approvals, critical alerts, patient overview
 * Admin: User stats, center occupancy (no clinical data)
 * Reception: Today's admissions, room availability
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/lib/api-client';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ClinicalRole } from '@rehabflow/shared';

export default function DashboardPage() {
  const { user, hasRole } = useAuth();

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Good {getGreeting()}, {user?.firstName}
        </h1>
        <p className="text-gray-500">
          {getRoleDescription(user?.role as ClinicalRole)}
        </p>
      </div>

      {/* Role-specific panels */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Critical Alerts — all clinical roles */}
        {hasRole(ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST) && (
          <CriticalAlertsCard />
        )}

        {/* My Tasks — all clinical roles */}
        {hasRole(ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST, ClinicalRole.PHYSIOTHERAPIST) && (
          <MyTasksCard />
        )}

        {/* Pending Approvals — Physiatrist */}
        {hasRole(ClinicalRole.PHYSIATRIST) && (
          <PendingApprovalsCard />
        )}

        {/* Due Medications — Nurse */}
        {hasRole(ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR) && (
          <DueMedicationsCard />
        )}

        {/* Center Overview — Admin, Nurse Supervisor, Physiatrist */}
        {hasRole(ClinicalRole.ADMIN, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST) && (
          <CenterOverviewCard />
        )}

        {/* Room Availability — Reception, Admin */}
        {hasRole(ClinicalRole.RECEPTION, ClinicalRole.ADMIN) && (
          <RoomAvailabilityCard />
        )}
      </div>
    </div>
  );
}

function CriticalAlertsCard() {
  const { data } = useQuery({
    queryKey: ['alerts', 'critical'],
    queryFn: () => api.alerts.list({ status: 'active', priority: 'critical' }),
    refetchInterval: 30000, // Refresh every 30s
  });

  return (
    <Card className="border-red-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="text-red-500">⚠️</span>
          Critical Alerts
          {data?.alerts?.length ? (
            <Badge variant="critical">{data.alerts.length}</Badge>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!data?.alerts?.length ? (
          <p className="text-sm text-gray-500">No critical alerts — all clear ✅</p>
        ) : (
          <ul className="space-y-2">
            {data.alerts.slice(0, 5).map((alert: any) => (
              <li key={alert.alert_id} className="rounded-lg border border-red-100 bg-red-50 p-3">
                <p className="text-sm font-medium text-red-800">{alert.title}</p>
                <p className="text-xs text-red-600">
                  {alert.first_name} {alert.last_name} — Room {alert.room_name || 'N/A'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function MyTasksCard() {
  const { data } = useQuery({
    queryKey: ['tasks', 'mine'],
    queryFn: () => api.alerts.tasks(),
    refetchInterval: 30000,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          📋 My Tasks
          {data?.tasks?.length ? (
            <Badge variant="medium">{data.tasks.length}</Badge>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!data?.tasks?.length ? (
          <p className="text-sm text-gray-500">No pending tasks</p>
        ) : (
          <ul className="space-y-2">
            {data.tasks.slice(0, 5).map((task: any) => (
              <li key={task.task_id} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">{task.title}</p>
                  <p className="text-xs text-gray-500">{task.first_name} {task.last_name}</p>
                </div>
                <Badge variant={task.priority as any}>{task.priority}</Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function PendingApprovalsCard() {
  const { data } = useQuery({
    queryKey: ['therapy', 'pending'],
    queryFn: () => api.therapy.programs({ status: 'pending_approval' }),
  });

  return (
    <Card className="border-yellow-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          ⏳ Pending Approvals
          {data?.programs?.length ? (
            <Badge variant="medium">{data.programs.length}</Badge>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!data?.programs?.length ? (
          <p className="text-sm text-gray-500">No programs awaiting approval</p>
        ) : (
          <ul className="space-y-2">
            {data.programs.slice(0, 5).map((prog: any) => (
              <li key={prog.program_id} className="rounded-lg border border-yellow-100 bg-yellow-50 p-3">
                <p className="text-sm font-medium">{prog.program_name}</p>
                <p className="text-xs text-gray-600">
                  {prog.first_name} {prog.last_name} — by {prog.created_by_name}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function DueMedicationsCard() {
  const { data } = useQuery({
    queryKey: ['medications', 'due'],
    queryFn: () => api.medications.due(),
    refetchInterval: 60000,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          💊 Due Medications
          {data?.dueMedications?.length ? (
            <Badge variant="high">{data.dueMedications.length}</Badge>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!data?.dueMedications?.length ? (
          <p className="text-sm text-gray-500">No medications due now</p>
        ) : (
          <ul className="space-y-2">
            {data.dueMedications.slice(0, 5).map((med: any) => (
              <li key={med.instance_id} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">{med.medication_name} {med.dose}</p>
                  <p className="text-xs text-gray-500">{med.first_name} {med.last_name} — Room {med.room_name}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function CenterOverviewCard() {
  const { data } = useQuery({
    queryKey: ['reports', 'center'],
    queryFn: () => api.reports.center(),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>📊 Center Overview</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-4">
          <div className="text-center">
            <p className="text-3xl font-bold text-brand-700">{data?.activePatients || 0}</p>
            <p className="text-xs text-gray-500">Active Patients</p>
          </div>
          <div className="text-center">
            <p className="text-3xl font-bold text-orange-600">
              {data?.activeAlerts?.reduce((sum: number, a: any) => sum + parseInt(a.count), 0) || 0}
            </p>
            <p className="text-xs text-gray-500">Active Alerts</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function RoomAvailabilityCard() {
  const { data } = useQuery({
    queryKey: ['rooms'],
    queryFn: () => api.rooms.list(),
  });

  const available = data?.rooms?.filter((r: any) => r.status === 'available').length || 0;
  const total = data?.rooms?.length || 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>🛏️ Room Availability</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-center">
          <p className="text-3xl font-bold text-green-600">{available}</p>
          <p className="text-xs text-gray-500">of {total} rooms available</p>
        </div>
      </CardContent>
    </Card>
  );
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

function getRoleDescription(role?: ClinicalRole): string {
  switch (role) {
    case ClinicalRole.NURSE: return 'Your patients are counting on you. Check your due care and tasks.';
    case ClinicalRole.NURSE_SUPERVISOR: return 'Shift oversight dashboard. Monitor escalations and task completion.';
    case ClinicalRole.PHYSIATRIST: return 'Review pending approvals and critical patient alerts.';
    case ClinicalRole.PHYSIOTHERAPIST: return 'Check your scheduled sessions and program submissions.';
    case ClinicalRole.ADMIN: return 'Center administration — user management and operational metrics.';
    case ClinicalRole.RECEPTION: return 'Today\'s admissions and room availability.';
    default: return 'Welcome to RehabFlow.';
  }
}
