/**
 * Patient Medication Administration (eMAR view)
 *
 * Schedule-centric: What is due NOW for this patient?
 * One-tap "Given" for the common case.
 * Exception documentation required for non-given statuses.
 */
'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function PatientMedicationsPage() {
  const params = useParams();
  const patientId = params.id as string;
  const queryClient = useQueryClient();

  // Get patient info
  const { data: patientData } = useQuery({
    queryKey: ['patient', patientId],
    queryFn: () => api.patients.get(patientId),
  });

  const patient = patientData?.patient;
  const admission = patientData?.currentAdmission;

  // Due medications
  const { data: medData } = useQuery({
    queryKey: ['medications', 'due'],
    queryFn: () => api.medications.due(),
    refetchInterval: 30000,
  });

  // Filter for this patient
  const patientMeds = medData?.dueMedications?.filter(
    (m: any) => m.patient_id === patientId
  ) || [];

  const adminMutation = useMutation({
    mutationFn: ({ medId, data }: { medId: string; data: any }) =>
      api.medications.administer(medId, {
        ...data,
        patientId,
        admissionId: admission?.admission_id,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['medications'] }),
  });

  const [exceptionMedId, setExceptionMedId] = useState<string | null>(null);
  const [exceptionStatus, setExceptionStatus] = useState('');
  const [exceptionReason, setExceptionReason] = useState('');

  return (
    <div className="space-y-4">
      {/* Patient context */}
      <div className="rounded-lg bg-brand-50 border border-brand-200 p-3">
        <p className="font-bold text-brand-800">
          {patient?.last_name}, {patient?.first_name}
          {admission?.room_name && <span className="ml-2 text-sm font-normal">Room {admission.room_name}</span>}
        </p>
      </div>

      <h2 className="text-xl font-bold">💊 Medication Administration</h2>

      {patientMeds.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-gray-500">
            ✅ No medications currently due for this patient
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {patientMeds.map((med: any) => (
            <Card key={med.instance_id} className="border-l-4 border-l-orange-400">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-lg">{med.medication_name}</p>
                    <p className="text-sm text-gray-600">
                      {med.dose} • {med.route} •
                      Due: {new Date(med.due_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                    <Badge variant={med.status === 'overdue' ? 'high' : 'medium'} className="mt-1">
                      {med.status}
                    </Badge>
                  </div>

                  <div className="flex gap-2">
                    {/* One-tap Given — the common case */}
                    <Button size="lg" variant="clinical"
                      disabled={adminMutation.isPending}
                      onClick={() => adminMutation.mutate({
                        medId: med.medication_id,
                        data: { instanceId: med.instance_id, status: 'given' },
                      })}>
                      ✅ Given
                    </Button>

                    {/* Exception button */}
                    <Button size="sm" variant="outline"
                      onClick={() => {
                        setExceptionMedId(med.medication_id);
                        setExceptionStatus('');
                        setExceptionReason('');
                      }}>
                      ⚠️ Exception
                    </Button>
                  </div>
                </div>

                {/* Exception form (inline) */}
                {exceptionMedId === med.medication_id && (
                  <div className="mt-4 rounded-lg bg-gray-50 p-4 space-y-3">
                    <p className="text-sm font-medium">Record medication exception:</p>
                    <div className="flex gap-2">
                      {['refused', 'held', 'missed', 'unavailable', 'delayed'].map((s) => (
                        <button key={s} onClick={() => setExceptionStatus(s)}
                          className={`rounded-lg border px-3 py-2 text-sm capitalize ${
                            exceptionStatus === s ? 'border-red-500 bg-red-50 text-red-700' : 'border-gray-200'
                          }`}>{s}</button>
                      ))}
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-1 block">Reason (required)</label>
                      <Input value={exceptionReason} placeholder="Document the reason..."
                        onChange={(e) => setExceptionReason(e.target.value)} />
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setExceptionMedId(null)}>Cancel</Button>
                      <Button variant="destructive" size="sm"
                        disabled={!exceptionStatus || !exceptionReason || adminMutation.isPending}
                        onClick={() => {
                          adminMutation.mutate({
                            medId: med.medication_id,
                            data: {
                              instanceId: med.instance_id,
                              status: exceptionStatus,
                              exceptionReason,
                            },
                          });
                          setExceptionMedId(null);
                        }}>
                        Record Exception
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
