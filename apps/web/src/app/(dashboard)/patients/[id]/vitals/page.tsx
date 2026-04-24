/**
 * Patient Vitals History — Trend visualization
 *
 * Shows vital sign history in a tabular/visual format.
 * Highlights abnormal values and AD risk events.
 */
'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/utils';
import { PatientNav } from '@/components/clinical/patient-nav';

export default function PatientVitalsPage() {
  const params = useParams();
  const patientId = params.id as string;

  const { data: patientData } = useQuery({
    queryKey: ['patient', patientId],
    queryFn: () => api.patients.get(patientId),
  });

  // Get vitals from timeline
  const { data: timelineData } = useQuery({
    queryKey: ['timeline', patientId],
    queryFn: () => api.logs.timeline(patientId, { page: 1 }),
  });

  const patient = patientData?.patient;
  const vitals = timelineData?.timeline?.filter(
    (e: any) => e.event_type === 'vital_signs'
  ) || [];

  return (
    <div className="space-y-4">
      {/* Patient context */}
      <div className="rounded-lg bg-brand-50 border border-brand-200 p-3">
        <p className="font-bold text-brand-800">
          {patient?.last_name}, {patient?.first_name} — Vital Signs
        </p>
      </div>

      <PatientNav />

      {/* Vitals table */}
      <Card>
        <CardHeader>
          <CardTitle>❤️ Vital Signs History</CardTitle>
        </CardHeader>
        <CardContent>
          {vitals.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No vital signs recorded yet</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-50">
                    <th className="px-3 py-2 text-left font-medium text-gray-500">Time</th>
                    <th className="px-3 py-2 text-center font-medium text-gray-500">BP</th>
                    <th className="px-3 py-2 text-center font-medium text-gray-500">HR</th>
                    <th className="px-3 py-2 text-center font-medium text-gray-500">SpO2</th>
                    <th className="px-3 py-2 text-center font-medium text-gray-500">Temp</th>
                    <th className="px-3 py-2 text-center font-medium text-gray-500">RR</th>
                    <th className="px-3 py-2 text-center font-medium text-gray-500">Pain</th>
                    <th className="px-3 py-2 text-center font-medium text-gray-500">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {vitals.map((v: any, i: number) => {
                    const data = typeof v.data === 'string' ? JSON.parse(v.data) : v.data;
                    const isAbnormal = data.has_abnormal_values;

                    return (
                      <tr key={i} className={`border-b ${isAbnormal ? 'bg-red-50' : 'hover:bg-gray-50'}`}>
                        <td className="px-3 py-2 text-xs whitespace-nowrap">
                          {formatDate(v.occurred_at)}
                        </td>
                        <td className={`px-3 py-2 text-center font-mono ${
                          data.bp_systolic >= 150 ? 'text-red-700 font-bold' : ''
                        }`}>
                          {data.bp_systolic && data.bp_diastolic
                            ? `${data.bp_systolic}/${data.bp_diastolic}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2 text-center font-mono">
                          {data.heart_rate || '—'}
                        </td>
                        <td className={`px-3 py-2 text-center font-mono ${
                          data.spo2 && data.spo2 < 95 ? 'text-red-700 font-bold' : ''
                        }`}>
                          {data.spo2 ? `${data.spo2}%` : '—'}
                        </td>
                        <td className="px-3 py-2 text-center font-mono">
                          {data.temperature_c ? `${data.temperature_c}°` : '—'}
                        </td>
                        <td className="px-3 py-2 text-center font-mono">
                          {data.respiratory_rate || '—'}
                        </td>
                        <td className="px-3 py-2 text-center font-mono">
                          {data.pain_score !== undefined ? data.pain_score : '—'}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {isAbnormal ? (
                            <Badge variant="critical">⚠️ ABNORMAL</Badge>
                          ) : (
                            <Badge variant="success">OK</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* AD Risk indicator */}
      {patientData?.clinicalProfile?.autonomic_dysreflexia_risk && (
        <div className="rounded-lg bg-red-50 border-2 border-red-300 p-4">
          <h3 className="font-bold text-red-800">⚠️ Autonomic Dysreflexia Risk Patient</h3>
          <p className="text-sm text-red-700 mt-1">
            Injury level: {patientData.clinicalProfile.injury_level} (at or above T6).
            Critical BP threshold: systolic ≥ 150 mmHg triggers immediate critical alert.
          </p>
        </div>
      )}
    </div>
  );
}
