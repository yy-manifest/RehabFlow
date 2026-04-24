/**
 * Reports & Analytics — Center-level dashboard
 *
 * Admin: De-identified operational metrics only
 * Physiatrist/Supervisor: Full center analytics
 */
'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ClinicalRole } from '@rehabflow/shared';

export default function ReportsPage() {
  const { hasRole } = useAuth();
  const [period, setPeriod] = useState(7);

  const { data, isLoading } = useQuery({
    queryKey: ['reports', 'center', period],
    queryFn: () => api.reports.center(period),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Center Analytics</h1>
        <div className="flex gap-2">
          {[7, 14, 30].map((d) => (
            <Button key={d} size="sm"
              variant={period === d ? 'default' : 'outline'}
              onClick={() => setPeriod(d)}>
              {d} days
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <p className="text-gray-500">Loading analytics...</p>
      ) : data ? (
        <>
          {/* Top-line KPIs */}
          <div className="grid gap-4 md:grid-cols-4">
            <KpiCard title="Active Patients" value={data.activePatients} icon="🏥" />
            <KpiCard
              title="Active Alerts"
              value={data.activeAlerts?.reduce((s: number, a: any) => s + a.count, 0) || 0}
              icon="🔔"
              color={data.activeAlerts?.some((a: any) => a.priority === 'critical') ? 'text-red-600' : undefined}
            />
            <KpiCard
              title="Medication Adherence"
              value={data.medicationAdherence?.rate !== null ? `${data.medicationAdherence.rate}%` : '—'}
              icon="💊"
              color={data.medicationAdherence?.rate < 80 ? 'text-red-600' : 'text-green-600'}
            />
            <KpiCard
              title="Session Completion"
              value={data.sessions?.total > 0
                ? `${Math.round((data.sessions.completed / data.sessions.total) * 100)}%`
                : '—'}
              icon="🏋️"
            />
          </div>

          {/* Alert breakdown */}
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>🔔 Alert Summary</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {data.activeAlerts?.map((a: any) => (
                    <div key={a.priority} className="flex items-center justify-between">
                      <Badge variant={a.priority as any}>{a.priority}</Badge>
                      <span className="text-lg font-bold">{a.count}</span>
                    </div>
                  ))}
                  {(!data.activeAlerts || data.activeAlerts.length === 0) && (
                    <p className="text-gray-500 text-sm">No active alerts ✅</p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>🛏️ Room Occupancy</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {data.roomOccupancy?.map((r: any) => {
                    const total = data.roomOccupancy.reduce((s: number, x: any) => s + x.count, 0);
                    const pct = total > 0 ? Math.round((r.count / total) * 100) : 0;
                    return (
                      <div key={r.status}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="capitalize">{r.status}</span>
                          <span>{r.count} ({pct}%)</span>
                        </div>
                        <div className="h-2 rounded-full bg-gray-200">
                          <div className={`h-full rounded-full ${
                            r.status === 'occupied' ? 'bg-blue-500' :
                            r.status === 'available' ? 'bg-green-500' :
                            r.status === 'maintenance' ? 'bg-yellow-500' : 'bg-gray-400'
                          }`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Logging volume */}
          <Card>
            <CardHeader><CardTitle>📊 Documentation Volume ({period} days)</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-4 gap-4">
                {data.loggingVolume?.map((l: any) => (
                  <div key={l.type} className="text-center rounded-lg bg-gray-50 p-4">
                    <p className="text-2xl font-bold text-brand-700">{l.count}</p>
                    <p className="text-xs text-gray-500 capitalize">{l.type.replace('_', ' ')}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Sessions + Medications */}
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>🏋️ Therapy Sessions</CardTitle></CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-2xl font-bold text-green-700">{data.sessions?.completed || 0}</p>
                    <p className="text-xs text-gray-500">Completed</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-red-600">{data.sessions?.missed || 0}</p>
                    <p className="text-xs text-gray-500">Missed</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-gray-600">{data.sessions?.total || 0}</p>
                    <p className="text-xs text-gray-500">Total</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>💊 Medication Adherence</CardTitle></CardHeader>
              <CardContent>
                <div className="text-center">
                  <p className={`text-4xl font-bold ${
                    data.medicationAdherence?.rate >= 90 ? 'text-green-600' :
                    data.medicationAdherence?.rate >= 80 ? 'text-yellow-600' : 'text-red-600'
                  }`}>
                    {data.medicationAdherence?.rate !== null ? `${data.medicationAdherence.rate}%` : '—'}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {data.medicationAdherence?.given || 0} given / {data.medicationAdherence?.total || 0} total
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Alert trend */}
          {data.alertTrend?.length > 0 && (
            <Card>
              <CardHeader><CardTitle>📈 Alert Trend</CardTitle></CardHeader>
              <CardContent>
                <div className="flex items-end gap-1 h-24">
                  {data.alertTrend.map((d: any, i: number) => {
                    const max = Math.max(...data.alertTrend.map((x: any) => x.count));
                    const height = max > 0 ? Math.max(4, (d.count / max) * 100) : 4;
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1">
                        <div
                          className="w-full rounded-t bg-brand-500"
                          style={{ height: `${height}%` }}
                          title={`${d.date}: ${d.count} alerts`}
                        />
                        <span className="text-[8px] text-gray-400 -rotate-45">
                          {new Date(d.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Admin note */}
          {hasRole(ClinicalRole.ADMIN) && (
            <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-700">
              <strong>Admin view:</strong> These are de-identified operational metrics.
              Patient-specific clinical report access is restricted to clinical roles.
            </div>
          )}
        </>
      ) : (
        <p className="text-red-500">Failed to load analytics</p>
      )}
    </div>
  );
}

function KpiCard({ title, value, icon, color }: { title: string; value: string | number; icon: string; color?: string }) {
  return (
    <Card>
      <CardContent className="pt-6 text-center">
        <p className="text-2xl mb-1">{icon}</p>
        <p className={`text-3xl font-bold ${color || 'text-brand-700'}`}>{value}</p>
        <p className="text-xs text-gray-500 mt-1">{title}</p>
      </CardContent>
    </Card>
  );
}
