/**
 * Patient Profile — Clinical profile, timeline, admission details
 *
 * Role-aware: Admin/Reception see limited info.
 * Clinical roles see full SCI profile + timeline.
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api-client';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDate, getAdmissionStatusColor, getPriorityColor } from '@/lib/utils';
import { ClinicalRole } from '@rehabflow/shared';

export default function PatientProfilePage() {
  const params = useParams();
  const patientId = params.id as string;
  const { hasRole } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['patient', patientId],
    queryFn: () => api.patients.get(patientId),
  });

  const { data: timelineData } = useQuery({
    queryKey: ['timeline', patientId],
    queryFn: () => api.logs.timeline(patientId, { page: 1 }),
    enabled: hasRole(ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST, ClinicalRole.PHYSIOTHERAPIST),
  });

  if (isLoading) return <p className="text-gray-500">Loading patient...</p>;
  if (!data?.patient) return <p className="text-red-500">Patient not found</p>;

  const { patient, clinicalProfile, currentAdmission } = data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            {patient.last_name}, {patient.first_name}
          </h1>
          <p className="text-gray-500">
            {patient.mrn ? `MRN: ${patient.mrn}` : ''} •
            DOB: {new Date(patient.date_of_birth).toLocaleDateString()} •
            {patient.gender}
          </p>
        </div>
        {currentAdmission && (
          <Badge className={getAdmissionStatusColor(currentAdmission.status)}>
            {currentAdmission.status.replace('_', ' ')}
            {currentAdmission.room_name && ` • Room ${currentAdmission.room_name}`}
          </Badge>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left column — Patient info */}
        <div className="space-y-6 lg:col-span-1">
          {/* Demographics */}
          <Card>
            <CardHeader><CardTitle>Demographics</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <InfoRow label="Blood Type" value={patient.blood_type} />
              <InfoRow label="Language" value={patient.primary_language} />
              <InfoRow label="Emergency Contact" value={patient.emergency_contact_name} />
              <InfoRow label="Contact Phone" value={patient.emergency_contact_phone} />
              <InfoRow label="Insurance" value={patient.insurance_provider} />
              {patient.allergies?.length > 0 && (
                <div>
                  <span className="font-medium text-gray-500">Allergies: </span>
                  <span className="text-red-600 font-medium">{patient.allergies.join(', ')}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* SCI Clinical Profile — hidden from Admin/Reception */}
          {clinicalProfile && (
            <Card className="border-brand-200">
              <CardHeader><CardTitle>SCI Profile</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <InfoRow label="Injury Level" value={clinicalProfile.injury_level} />
                <InfoRow label="ASIA Grade" value={clinicalProfile.asia_grade} />
                <InfoRow label="Completeness" value={clinicalProfile.injury_completeness} />
                <InfoRow label="Bladder Mgmt" value={clinicalProfile.bladder_management?.replace(/_/g, ' ')} />
                <InfoRow label="Bowel Mgmt" value={clinicalProfile.bowel_management?.replace(/_/g, ' ')} />
                {clinicalProfile.autonomic_dysreflexia_risk && (
                  <div className="rounded-md bg-red-50 p-2 text-red-700 font-medium">
                    ⚠️ Autonomic Dysreflexia Risk
                  </div>
                )}
                {clinicalProfile.pressure_injury_risk && (
                  <div className="rounded-md bg-orange-50 p-2 text-orange-700 font-medium">
                    ⚠️ Pressure Injury Risk
                  </div>
                )}
                <InfoRow label="FIM Score" value={clinicalProfile.fim_admission_score?.toString()} />
                <InfoRow label="MAS Baseline" value={clinicalProfile.mas_baseline?.toString()} />
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right column — Timeline */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Patient Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              {!timelineData?.timeline?.length ? (
                <p className="text-sm text-gray-500">No clinical events yet</p>
              ) : (
                <div className="space-y-3">
                  {timelineData.timeline.map((event: any, i: number) => (
                    <div key={i} className="flex gap-3 border-l-2 border-gray-200 pl-4 py-2">
                      <div className="text-lg">{getEventIcon(event.event_type)}</div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium capitalize">
                            {event.event_type.replace(/_/g, ' ')}
                          </p>
                          <span className="text-xs text-gray-400">
                            {formatDate(event.occurred_at)}
                          </span>
                        </div>
                        {event.data && (
                          <p className="text-xs text-gray-600 mt-0.5">
                            {formatEventData(event.event_type, event.data)}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div>
      <span className="font-medium text-gray-500">{label}: </span>
      <span>{value}</span>
    </div>
  );
}

function getEventIcon(type: string): string {
  const icons: Record<string, string> = {
    catheterization: '🚿',
    bowel_routine: '🫀',
    vital_signs: '❤️',
    adl_care: '🛁',
    medication: '💊',
    alert: '🔔',
  };
  return icons[type] || '📋';
}

function formatEventData(type: string, data: any): string {
  try {
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    switch (type) {
      case 'catheterization': return `Volume: ${d.volume_ml}mL — ${d.catheter_type}`;
      case 'bowel_routine': return `Bristol: ${d.bristol_scale} — ${d.result}`;
      case 'vital_signs': return `BP: ${d.bp_systolic}/${d.bp_diastolic} HR: ${d.heart_rate} SpO2: ${d.spo2}%`;
      case 'adl_care': return `${d.care_subtype} — ${d.assistance}`;
      case 'medication': return `Status: ${d.status}`;
      case 'alert': return `${d.title} (${d.priority})`;
      default: return JSON.stringify(d);
    }
  } catch { return ''; }
}
