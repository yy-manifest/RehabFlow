/**
 * Patient Report Viewer — Generate and view/print clinical reports
 *
 * Types: daily, weekly, monthly, custom_range, full_stay
 * Output: Structured data view + printable HTML iframe
 * Every view/export is a PHI event — audit logged.
 */
'use client';

import { useState, useRef } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PatientNav } from '@/components/clinical/patient-nav';

type ReportType = 'daily' | 'weekly' | 'monthly' | 'custom_range' | 'full_stay';

export default function PatientReportsPage() {
  const params = useParams();
  const patientId = params.id as string;
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [reportType, setReportType] = useState<ReportType>('daily');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [showHtml, setShowHtml] = useState(false);
  const [generated, setGenerated] = useState(false);

  // Get patient info
  const { data: patientData } = useQuery({
    queryKey: ['patient', patientId],
    queryFn: () => api.patients.get(patientId),
  });

  // Compute date range
  const getDateParams = () => {
    const today = new Date().toISOString().split('T')[0];
    switch (reportType) {
      case 'daily':
        return { startDate: customStart || today, endDate: customStart || today };
      case 'weekly': {
        const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 6);
        return { startDate: weekAgo.toISOString().split('T')[0], endDate: today };
      }
      case 'monthly': {
        const monthAgo = new Date(); monthAgo.setDate(monthAgo.getDate() - 29);
        return { startDate: monthAgo.toISOString().split('T')[0], endDate: today };
      }
      case 'custom_range':
        return { startDate: customStart, endDate: customEnd };
      case 'full_stay':
        return { startDate: '2020-01-01', endDate: today };
      default:
        return { startDate: today, endDate: today };
    }
  };

  // Generate JSON report
  const { data: reportData, isLoading, refetch } = useQuery({
    queryKey: ['report', patientId, reportType, customStart, customEnd],
    queryFn: () => {
      const dp = getDateParams();
      return api.reports.patient(patientId, {
        type: reportType,
        ...dp,
        admissionId: patientData?.currentAdmission?.admission_id,
      });
    },
    enabled: generated,
  });

  // Export tracking
  const exportMutation = useMutation({
    mutationFn: () => api.reports.exportReport(patientId, reportData?.meta?.reportId),
  });

  const handleGenerate = () => {
    setGenerated(true);
    setShowHtml(false);
    refetch();
  };

  const handlePrint = () => {
    setShowHtml(true);
    exportMutation.mutate();
    // Open HTML report in new tab for printing
    const dp = getDateParams();
    const htmlUrl = api.reports.patientHtml(patientId, { type: reportType, ...dp });
    window.open(htmlUrl, '_blank');
  };

  const patient = patientData?.patient;
  const admission = patientData?.currentAdmission;

  const reportTypes: { value: ReportType; label: string; icon: string; desc: string }[] = [
    { value: 'daily', label: 'Daily', icon: '📅', desc: 'Single-day detailed view' },
    { value: 'weekly', label: 'Weekly', icon: '📊', desc: 'Last 7 days summary' },
    { value: 'monthly', label: 'Monthly', icon: '📈', desc: 'Last 30 days summary' },
    { value: 'custom_range', label: 'Custom', icon: '🔍', desc: 'Select date range' },
    { value: 'full_stay', label: 'Full Stay', icon: '🏥', desc: 'Entire admission' },
  ];

  return (
    <div className="space-y-6">
      {/* Patient context */}
      <div className="rounded-lg bg-brand-50 border border-brand-200 p-3 flex items-center justify-between">
        <div>
          <p className="font-bold text-brand-800">
            {patient?.last_name}, {patient?.first_name} — Clinical Reports
          </p>
          <p className="text-xs text-brand-600">
            {admission?.room_name ? `Room ${admission.room_name}` : ''} •
            Status: {admission?.status?.replace('_', ' ') || 'No admission'}
          </p>
        </div>
      </div>

      <PatientNav />

      {/* Report type selection */}
      <Card>
        <CardHeader><CardTitle>Select Report Type</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-5 gap-3">
            {reportTypes.map((rt) => (
              <button key={rt.value}
                onClick={() => { setReportType(rt.value); setGenerated(false); }}
                className={`rounded-xl border-2 p-4 text-center transition-all ${
                  reportType === rt.value
                    ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                    : 'border-gray-200 hover:border-gray-300'
                }`}>
                <span className="text-2xl">{rt.icon}</span>
                <p className="font-bold text-sm mt-1">{rt.label}</p>
                <p className="text-[10px] text-gray-500">{rt.desc}</p>
              </button>
            ))}
          </div>

          {/* Date picker for daily and custom */}
          {(reportType === 'daily' || reportType === 'custom_range') && (
            <div className="flex gap-4 items-end">
              <div>
                <label className="text-sm font-medium mb-1 block">
                  {reportType === 'daily' ? 'Date' : 'Start Date'}
                </label>
                <Input type="date" value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)} />
              </div>
              {reportType === 'custom_range' && (
                <div>
                  <label className="text-sm font-medium mb-1 block">End Date</label>
                  <Input type="date" value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)} />
                </div>
              )}
            </div>
          )}

          <div className="flex gap-3">
            <Button size="lg" onClick={handleGenerate}
              disabled={isLoading || (reportType === 'custom_range' && (!customStart || !customEnd))}>
              {isLoading ? 'Generating...' : '📋 Generate Report'}
            </Button>
            {reportData && (
              <Button size="lg" variant="outline" onClick={handlePrint}>
                🖨️ Print / Export HTML
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Report Data Display */}
      {reportData && (
        <div className="space-y-4">
          {/* Meta */}
          <div className="flex items-center gap-3 text-sm text-gray-500">
            <Badge variant="outline">{reportData.meta.reportType} report</Badge>
            <span>{reportData.meta.startDate} — {reportData.meta.endDate}</span>
            <span>Generated: {new Date(reportData.meta.generatedAt).toLocaleString()}</span>
          </div>

          {/* Summary cards */}
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard label="Vital Signs" value={reportData.vitalSigns.entriesInRange} icon="❤️" />
            <StatCard label="Catheterizations" value={reportData.catheterization.entriesInRange} icon="🚿" />
            <StatCard label="Med Adherence"
              value={reportData.medications.adherenceRate !== null ? `${reportData.medications.adherenceRate}%` : '—'}
              icon="💊"
              color={reportData.medications.adherenceRate !== null && reportData.medications.adherenceRate < 80 ? 'text-red-600' : 'text-green-600'} />
            <StatCard label="Alerts" value={reportData.alerts.totalAlerts} icon="🔔"
              color={reportData.alerts.criticalAlerts > 0 ? 'text-red-600' : undefined} />
          </div>

          {/* Vital Signs averages */}
          {reportData.vitalSigns.entriesInRange > 0 && (
            <Card>
              <CardHeader><CardTitle>❤️ Vital Signs Summary</CardTitle></CardHeader>
              <CardContent>
                <div className="grid grid-cols-6 gap-3 text-center">
                  <VitalStat label="BP (avg)" value={
                    reportData.vitalSigns.averages.bpSystolic
                      ? `${reportData.vitalSigns.averages.bpSystolic}/${reportData.vitalSigns.averages.bpDiastolic}`
                      : '—'
                  } />
                  <VitalStat label="HR (avg)" value={reportData.vitalSigns.averages.heartRate ? `${reportData.vitalSigns.averages.heartRate}` : '—'} />
                  <VitalStat label="SpO2 (avg)" value={reportData.vitalSigns.averages.spo2 ? `${reportData.vitalSigns.averages.spo2}%` : '—'} />
                  <VitalStat label="Temp (avg)" value={reportData.vitalSigns.averages.tempC ? `${reportData.vitalSigns.averages.tempC}°C` : '—'} />
                  <VitalStat label="RR (avg)" value={reportData.vitalSigns.averages.respiratoryRate ? `${reportData.vitalSigns.averages.respiratoryRate}` : '—'} />
                  <VitalStat label="Abnormal" value={`${reportData.vitalSigns.abnormalCount}`}
                    color={reportData.vitalSigns.abnormalCount > 0 ? 'text-red-600' : undefined} />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Care log entries */}
          <Card>
            <CardHeader><CardTitle>📝 Care Documentation</CardTitle></CardHeader>
            <CardContent>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-50">
                    <th className="px-3 py-2 text-left">Log Type</th>
                    <th className="px-3 py-2 text-center">Entries</th>
                    <th className="px-3 py-2 text-center">First</th>
                    <th className="px-3 py-2 text-center">Last</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: 'Catheterization', data: reportData.catheterization },
                    { label: 'Bowel Routine', data: reportData.bowelRoutine },
                    { label: 'ADL / Positioning', data: reportData.adlCare },
                    { label: 'Incontinence', data: reportData.incontinence },
                  ].map((row) => (
                    <tr key={row.label} className="border-b">
                      <td className="px-3 py-2">{row.label}</td>
                      <td className="px-3 py-2 text-center font-bold">{row.data.entriesInRange}</td>
                      <td className="px-3 py-2 text-center text-xs text-gray-500">
                        {row.data.firstEntry ? new Date(row.data.firstEntry).toLocaleString() : '—'}
                      </td>
                      <td className="px-3 py-2 text-center text-xs text-gray-500">
                        {row.data.lastEntry ? new Date(row.data.lastEntry).toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Fluid + Nutrition */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>💧 Fluid Intake</CardTitle></CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-lg bg-gray-50 p-3">
                    <p className="text-xl font-bold text-brand-700">{reportData.fluidIntake.totalVolumeMl} mL</p>
                    <p className="text-xs text-gray-500">Total</p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-3">
                    <p className="text-xl font-bold">{reportData.fluidIntake.dailyAvgMl} mL</p>
                    <p className="text-xs text-gray-500">Daily Avg</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>🍽️ Nutrition</CardTitle></CardHeader>
              <CardContent>
                <div className="text-center">
                  <p className={`text-3xl font-bold ${
                    (reportData.nutrition.averageMainMealIntake || 0) >= 75 ? 'text-green-600' :
                    (reportData.nutrition.averageMainMealIntake || 0) >= 50 ? 'text-yellow-600' : 'text-red-600'
                  }`}>
                    {reportData.nutrition.averageMainMealIntake !== null
                      ? `${reportData.nutrition.averageMainMealIntake}%`
                      : '—'}
                  </p>
                  <p className="text-xs text-gray-500">Avg Main Meal Intake</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Medications */}
          {reportData.medications.medicationList.length > 0 && (
            <Card>
              <CardHeader><CardTitle>💊 Medications</CardTitle></CardHeader>
              <CardContent>
                <div className="flex gap-4 mb-4 text-center">
                  <div className="flex-1 rounded-lg bg-green-50 p-2">
                    <p className="font-bold text-green-700">{reportData.medications.givenCount}</p>
                    <p className="text-xs text-gray-500">Given</p>
                  </div>
                  <div className="flex-1 rounded-lg bg-red-50 p-2">
                    <p className="font-bold text-red-700">{reportData.medications.missedCount}</p>
                    <p className="text-xs text-gray-500">Missed</p>
                  </div>
                  <div className="flex-1 rounded-lg bg-yellow-50 p-2">
                    <p className="font-bold text-yellow-700">{reportData.medications.refusedCount}</p>
                    <p className="text-xs text-gray-500">Refused</p>
                  </div>
                  <div className="flex-1 rounded-lg bg-gray-50 p-2">
                    <p className="font-bold">{reportData.medications.adherenceRate ?? '—'}%</p>
                    <p className="text-xs text-gray-500">Adherence</p>
                  </div>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-gray-50">
                      <th className="px-3 py-2 text-left">Medication</th>
                      <th className="px-3 py-2">Dose</th>
                      <th className="px-3 py-2">Route</th>
                      <th className="px-3 py-2">Admins</th>
                      <th className="px-3 py-2">Adherence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.medications.medicationList.map((m: any, i: number) => (
                      <tr key={i} className="border-b">
                        <td className="px-3 py-2 font-medium">{m.name}</td>
                        <td className="px-3 py-2 text-center">{m.dose}</td>
                        <td className="px-3 py-2 text-center capitalize">{m.route}</td>
                        <td className="px-3 py-2 text-center">{m.administrations}</td>
                        <td className="px-3 py-2 text-center">{m.adherence !== null ? `${m.adherence}%` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          {/* Therapy */}
          <Card>
            <CardHeader><CardTitle>🏋️ Therapy</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-4 gap-3 text-center mb-4">
                <div className="rounded-lg bg-gray-50 p-2">
                  <p className="font-bold">{reportData.therapy.sessionsScheduled}</p>
                  <p className="text-xs text-gray-500">Scheduled</p>
                </div>
                <div className="rounded-lg bg-green-50 p-2">
                  <p className="font-bold text-green-700">{reportData.therapy.sessionsCompleted}</p>
                  <p className="text-xs text-gray-500">Completed</p>
                </div>
                <div className="rounded-lg bg-red-50 p-2">
                  <p className="font-bold text-red-700">{reportData.therapy.sessionsMissed}</p>
                  <p className="text-xs text-gray-500">Missed</p>
                </div>
                <div className="rounded-lg bg-gray-50 p-2">
                  <p className="font-bold">{reportData.therapy.completionRate ?? '—'}%</p>
                  <p className="text-xs text-gray-500">Completion</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Alerts */}
          <Card>
            <CardHeader><CardTitle>🔔 Alerts</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-4 gap-3 text-center">
                <div className="rounded-lg bg-gray-50 p-2">
                  <p className="font-bold">{reportData.alerts.totalAlerts}</p>
                  <p className="text-xs text-gray-500">Total</p>
                </div>
                <div className="rounded-lg bg-red-50 p-2">
                  <p className="font-bold text-red-700">{reportData.alerts.criticalAlerts}</p>
                  <p className="text-xs text-gray-500">Critical</p>
                </div>
                <div className="rounded-lg bg-green-50 p-2">
                  <p className="font-bold text-green-700">{reportData.alerts.resolvedAlerts}</p>
                  <p className="text-xs text-gray-500">Resolved</p>
                </div>
                <div className="rounded-lg bg-yellow-50 p-2">
                  <p className="font-bold text-yellow-700">{reportData.alerts.unresolvedAlerts}</p>
                  <p className="text-xs text-gray-500">Unresolved</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* PHI notice */}
          <div className="rounded-lg bg-gray-100 border border-gray-200 p-3 text-xs text-gray-500 text-center">
            📋 This report was assembled from clinical source systems and audit-logged as a PHI access event.
            Report ID: {reportData.meta.reportId.slice(0, 8)} • Hash: {reportData.meta.contentHash.slice(0, 12)}...
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string | number; icon: string; color?: string }) {
  return (
    <Card>
      <CardContent className="pt-4 text-center">
        <span className="text-xl">{icon}</span>
        <p className={`text-2xl font-bold mt-1 ${color || 'text-brand-700'}`}>{value}</p>
        <p className="text-xs text-gray-500">{label}</p>
      </CardContent>
    </Card>
  );
}

function VitalStat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-lg bg-gray-50 p-2">
      <p className={`text-lg font-bold ${color || ''}`}>{value}</p>
      <p className="text-[10px] text-gray-500">{label}</p>
    </div>
  );
}
