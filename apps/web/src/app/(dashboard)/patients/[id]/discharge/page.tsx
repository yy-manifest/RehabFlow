/**
 * Patient Discharge Flow — Multi-step discharge wizard
 *
 * Step 1: Pre-discharge checklist (automated validation)
 * Step 2: Discharge details (reason, destination, follow-up)
 * Step 3: Confirmation (review cascade impact)
 * Step 4: Summary (post-discharge report)
 *
 * CRITICAL: Only Physiatrist can execute discharge.
 * All other clinical roles can view the pre-check.
 */
'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PatientNav } from '@/components/clinical/patient-nav';
import { ClinicalRole } from '@rehabflow/shared';

type Step = 'precheck' | 'details' | 'confirm' | 'complete';

export default function DischargePage() {
  const params = useParams();
  const router = useRouter();
  const patientId = params.id as string;
  const { user, hasRole } = useAuth();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>('precheck');

  // Form state
  const [dischargeReason, setDischargeReason] = useState('');
  const [dischargeNotes, setDischargeNotes] = useState('');
  const [dischargeDestination, setDischargeDestination] = useState('');
  const [followUpInstructions, setFollowUpInstructions] = useState('');
  const [warningsAcknowledged, setWarningsAcknowledged] = useState(false);

  // Get patient + admission
  const { data: patientData } = useQuery({
    queryKey: ['patient', patientId],
    queryFn: () => api.patients.get(patientId),
  });

  const admission = patientData?.currentAdmission;
  const admissionId = admission?.admission_id;

  // Pre-discharge checks
  const { data: preCheckData, isLoading: preCheckLoading, refetch: rerunPreCheck } = useQuery({
    queryKey: ['discharge', 'precheck', admissionId],
    queryFn: () => api.discharge.preCheck(admissionId!),
    enabled: !!admissionId,
  });

  // Execute discharge
  const dischargeMutation = useMutation({
    mutationFn: () => api.discharge.execute(admissionId!, {
      dischargeReason,
      dischargeNotes: dischargeNotes || undefined,
      dischargeDestination: dischargeDestination || undefined,
      followUpInstructions: followUpInstructions || undefined,
      confirmWarnings: warningsAcknowledged,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['patient', patientId] });
      setStep('complete');
    },
  });

  // Discharge summary
  const { data: summaryData } = useQuery({
    queryKey: ['discharge', 'summary', admissionId],
    queryFn: () => api.discharge.summary(admissionId!),
    enabled: step === 'complete' && !!admissionId,
  });

  const isPhysiatrist = hasRole(ClinicalRole.PHYSIATRIST);

  if (!admission) {
    return (
      <div className="space-y-4">
        <PatientNav />
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            <p className="text-4xl mb-3">ℹ️</p>
            <p className="text-lg">No active admission for this patient</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (admission.status === 'discharged') {
    return (
      <div className="space-y-4">
        <PatientNav />
        <Card className="border-gray-300">
          <CardContent className="py-8 text-center">
            <p className="text-4xl mb-3">✅</p>
            <h2 className="text-xl font-bold text-gray-700">Patient Discharged</h2>
            <p className="text-sm text-gray-500 mt-2">
              Discharged on {new Date(admission.discharged_at).toLocaleDateString()}
            </p>
            <Button variant="outline" className="mt-4"
              onClick={() => router.push(`/patients/${patientId}`)}>
              View Patient Profile
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Patient header */}
      <div className="rounded-lg bg-brand-50 border border-brand-200 p-3 flex items-center justify-between">
        <div>
          <p className="font-bold text-brand-800">
            {patientData?.patient?.last_name}, {patientData?.patient?.first_name}
          </p>
          <p className="text-xs text-brand-600">
            Room {admission.room_name || 'N/A'} •
            Admitted: {new Date(admission.admitted_at || admission.created_at).toLocaleDateString()}
          </p>
        </div>
        <Badge className="bg-orange-100 text-orange-800">Discharge in Progress</Badge>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2">
        {[
          { key: 'precheck', label: 'Pre-Check', num: 1 },
          { key: 'details', label: 'Details', num: 2 },
          { key: 'confirm', label: 'Confirm', num: 3 },
          { key: 'complete', label: 'Complete', num: 4 },
        ].map((s, i, arr) => {
          const currentIdx = arr.findIndex((x) => x.key === step);
          const isDone = i < currentIdx;
          const isCurrent = i === currentIdx;

          return (
            <div key={s.key} className="flex items-center gap-2">
              <div className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                isDone ? 'bg-green-500 text-white' :
                isCurrent ? 'bg-brand-600 text-white' :
                'bg-gray-200 text-gray-500'
              }`}>
                {isDone ? '✓' : s.num}
              </div>
              <span className={`text-sm hidden md:inline ${isCurrent ? 'font-medium' : 'text-gray-500'}`}>
                {s.label}
              </span>
              {i < arr.length - 1 && <div className="h-px w-6 bg-gray-300" />}
            </div>
          );
        })}
      </div>

      {/* ============================================================ */}
      {/* Step 1: Pre-Discharge Checklist */}
      {/* ============================================================ */}
      {step === 'precheck' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              📋 Pre-Discharge Checklist
              {preCheckData && (
                <span className="text-sm font-normal text-gray-500">
                  {preCheckData.checks.filter((c) => c.status === 'pass').length}/{preCheckData.checks.length} passed
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {preCheckLoading ? (
              <p className="text-gray-500">Running pre-discharge validation...</p>
            ) : preCheckData ? (
              <>
                {preCheckData.checks.map((check, i) => (
                  <div key={i} className={`flex items-start gap-3 rounded-lg border p-3 ${
                    check.status === 'pass' ? 'border-green-200 bg-green-50/50' :
                    check.status === 'warn' ? 'border-yellow-200 bg-yellow-50/50' :
                    'border-red-200 bg-red-50/50'
                  }`}>
                    <span className="text-lg mt-0.5">
                      {check.status === 'pass' ? '✅' : check.status === 'warn' ? '⚠️' : '🚫'}
                    </span>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm">{check.label}</p>
                        <Badge variant="outline" className="text-xs">{check.category}</Badge>
                        {check.count !== undefined && check.count > 0 && (
                          <Badge variant={check.status === 'pass' ? 'success' : 'medium'}>
                            {check.count}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-gray-600 mt-0.5">{check.detail}</p>
                    </div>
                  </div>
                ))}

                {/* Summary */}
                <div className="rounded-lg bg-gray-50 p-4 flex items-center justify-between">
                  <div>
                    <p className="font-medium">
                      {preCheckData.canDischarge ? '✅ Discharge is possible' : '🚫 Discharge is blocked'}
                    </p>
                    <p className="text-xs text-gray-500">
                      {preCheckData.blockers} blocker(s), {preCheckData.warnings} warning(s)
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => rerunPreCheck()}>
                    🔄 Re-run checks
                  </Button>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <Button variant="outline" onClick={() => router.push(`/patients/${patientId}`)}>
                    ← Back to Profile
                  </Button>
                  {isPhysiatrist ? (
                    <Button className="flex-1"
                      disabled={!preCheckData.canDischarge}
                      onClick={() => setStep('details')}>
                      Continue to Discharge Details →
                    </Button>
                  ) : (
                    <div className="flex-1 rounded-lg bg-yellow-50 border border-yellow-200 p-3 text-sm text-yellow-700 text-center">
                      Only a <strong>Physiatrist</strong> can authorize patient discharge
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="text-red-500">Failed to run pre-discharge checks</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* ============================================================ */}
      {/* Step 2: Discharge Details */}
      {/* ============================================================ */}
      {step === 'details' && (
        <Card>
          <CardHeader>
            <CardTitle>📝 Discharge Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Discharge Reason *</label>
              <select
                className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                value={dischargeReason}
                onChange={(e) => setDischargeReason(e.target.value)}
              >
                <option value="">— Select reason —</option>
                <option value="Goals met - functional improvement achieved">Goals met — functional improvement achieved</option>
                <option value="Medically stable for discharge">Medically stable for discharge</option>
                <option value="Maximum rehabilitation potential reached">Maximum rehabilitation potential reached</option>
                <option value="Patient/family request">Patient/family request</option>
                <option value="Transfer to acute care">Transfer to acute care</option>
                <option value="Transfer to another facility">Transfer to another facility</option>
                <option value="Insurance/payer change">Insurance/payer change</option>
                <option value="Other">Other (specify in notes)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Discharge Destination</label>
              <select
                className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                value={dischargeDestination}
                onChange={(e) => setDischargeDestination(e.target.value)}
              >
                <option value="">— Select destination —</option>
                <option value="Home - independent">Home — independent</option>
                <option value="Home - with caregiver support">Home — with caregiver support</option>
                <option value="Home - with home health services">Home — with home health services</option>
                <option value="Skilled nursing facility">Skilled nursing facility</option>
                <option value="Long-term care facility">Long-term care facility</option>
                <option value="Acute care hospital">Acute care hospital (transfer)</option>
                <option value="Another rehabilitation center">Another rehabilitation center</option>
                <option value="Assisted living">Assisted living</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Discharge Notes</label>
              <textarea
                className="flex w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm min-h-[100px]"
                value={dischargeNotes}
                placeholder="Clinical notes, observations, recommendations..."
                onChange={(e) => setDischargeNotes(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Follow-Up Instructions</label>
              <textarea
                className="flex w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm min-h-[80px]"
                value={followUpInstructions}
                placeholder="Follow-up appointments, medication instructions, activity restrictions, warning signs..."
                onChange={(e) => setFollowUpInstructions(e.target.value)}
              />
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setStep('precheck')}>← Back</Button>
              <Button className="flex-1"
                disabled={!dischargeReason}
                onClick={() => setStep('confirm')}>
                Review & Confirm →
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ============================================================ */}
      {/* Step 3: Confirmation */}
      {/* ============================================================ */}
      {step === 'confirm' && (
        <Card className="border-red-200">
          <CardHeader>
            <CardTitle className="text-red-800">⚠️ Confirm Discharge</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Summary */}
            <div className="rounded-lg bg-gray-50 p-4 space-y-2 text-sm">
              <p><strong>Patient:</strong> {patientData?.patient?.first_name} {patientData?.patient?.last_name}</p>
              <p><strong>Reason:</strong> {dischargeReason}</p>
              {dischargeDestination && <p><strong>Destination:</strong> {dischargeDestination}</p>}
              {dischargeNotes && <p><strong>Notes:</strong> {dischargeNotes}</p>}
              {followUpInstructions && <p><strong>Follow-up:</strong> {followUpInstructions}</p>}
            </div>

            {/* Cascade impact */}
            <div className="rounded-lg bg-red-50 border border-red-200 p-4">
              <h4 className="font-bold text-red-800 mb-2">Discharge will automatically:</h4>
              <ul className="text-sm text-red-700 space-y-1">
                <li>• Free Room {admission.room_name || 'N/A'}</li>
                <li>• Expire all active alerts and pending tasks</li>
                <li>• Discontinue all active therapy programs</li>
                <li>• Cancel all scheduled future sessions</li>
                <li>• Complete/discontinue active medications</li>
                <li>• Make patient records <strong>read-only</strong> for new clinical documentation</li>
              </ul>
            </div>

            {/* Warning acknowledgment */}
            {preCheckData && preCheckData.warnings > 0 && (
              <label className="flex items-start gap-3 rounded-lg border border-yellow-300 bg-yellow-50 p-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={warningsAcknowledged}
                  onChange={(e) => setWarningsAcknowledged(e.target.checked)}
                  className="h-5 w-5 mt-0.5 rounded border-gray-300 text-brand-600"
                />
                <div>
                  <p className="font-medium text-yellow-800">
                    I acknowledge {preCheckData.warnings} warning(s)
                  </p>
                  <p className="text-xs text-yellow-700 mt-1">
                    I have reviewed the pre-discharge checklist and accept the open items.
                  </p>
                </div>
              </label>
            )}

            {dischargeMutation.error && (
              <div className="rounded-md bg-red-50 border border-red-300 p-3 text-sm text-red-700">
                {(dischargeMutation.error as any).message}
              </div>
            )}

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setStep('details')}>← Back</Button>
              <Button
                variant="destructive"
                size="lg"
                className="flex-1"
                disabled={
                  dischargeMutation.isPending ||
                  (preCheckData && preCheckData.warnings > 0 && !warningsAcknowledged)
                }
                onClick={() => dischargeMutation.mutate()}
              >
                {dischargeMutation.isPending ? 'Discharging...' : '🔴 Discharge Patient'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ============================================================ */}
      {/* Step 4: Discharge Complete + Summary */}
      {/* ============================================================ */}
      {step === 'complete' && (
        <div className="space-y-6">
          {/* Success banner */}
          <Card className="border-green-300 bg-green-50/50">
            <CardContent className="py-8 text-center">
              <p className="text-5xl mb-3">✅</p>
              <h2 className="text-2xl font-bold text-green-800">Patient Discharged Successfully</h2>
              <p className="text-sm text-green-700 mt-2">
                {patientData?.patient?.first_name} {patientData?.patient?.last_name} has been discharged
              </p>

              {/* Cascade summary */}
              {dischargeMutation.data?.summary && (
                <div className="mt-4 inline-flex flex-wrap gap-3 justify-center">
                  <Badge variant="outline">{dischargeMutation.data.summary.alertsExpired} alerts expired</Badge>
                  <Badge variant="outline">{dischargeMutation.data.summary.tasksExpired} tasks expired</Badge>
                  <Badge variant="outline">{dischargeMutation.data.summary.programsDiscontinued} programs discontinued</Badge>
                  <Badge variant="outline">{dischargeMutation.data.summary.sessionsCancelled} sessions cancelled</Badge>
                  <Badge variant="outline">{dischargeMutation.data.summary.medicationsCompleted} meds completed</Badge>
                  {dischargeMutation.data.summary.roomFreed && (
                    <Badge variant="success">Room {dischargeMutation.data.summary.roomFreed} freed</Badge>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Discharge Summary */}
          {summaryData && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>📋 Discharge Summary</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => window.print()}>
                    🖨️ Print
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-6 text-sm">
                {/* Patient info */}
                <section>
                  <h3 className="font-bold border-b pb-1 mb-2">Patient Information</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <p><strong>Name:</strong> {summaryData.patient.name}</p>
                    <p><strong>MRN:</strong> {summaryData.patient.mrn || '—'}</p>
                    <p><strong>DOB:</strong> {new Date(summaryData.patient.dateOfBirth).toLocaleDateString()}</p>
                    <p><strong>Gender:</strong> {summaryData.patient.gender}</p>
                  </div>
                </section>

                {/* Admission */}
                <section>
                  <h3 className="font-bold border-b pb-1 mb-2">Admission Details</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <p><strong>Admitted:</strong> {new Date(summaryData.admission.admittedAt).toLocaleDateString()}</p>
                    <p><strong>Discharged:</strong> {new Date(summaryData.admission.dischargedAt).toLocaleDateString()}</p>
                    <p><strong>Length of Stay:</strong> {summaryData.admission.lengthOfStayDays} days</p>
                    <p><strong>Room:</strong> {summaryData.admission.roomName || '—'}</p>
                    <p className="col-span-2"><strong>Reason:</strong> {summaryData.admission.dischargeReason}</p>
                  </div>
                </section>

                {/* SCI Profile */}
                {summaryData.sciProfile && (
                  <section>
                    <h3 className="font-bold border-b pb-1 mb-2">SCI Classification</h3>
                    <p>
                      <strong>{summaryData.sciProfile.injuryLevel}</strong> {summaryData.sciProfile.completeness} —
                      ASIA Grade <strong>{summaryData.sciProfile.asiaGrade}</strong>
                    </p>
                  </section>
                )}

                {/* Care summary */}
                <section>
                  <h3 className="font-bold border-b pb-1 mb-2">Care Documentation Summary</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <p>Catheterizations: <strong>{summaryData.logSummary.catheterizations}</strong></p>
                    <p>Bowel routines: <strong>{summaryData.logSummary.bowelRoutines}</strong></p>
                    <p>Vital signs: <strong>{summaryData.logSummary.vitalSigns}</strong></p>
                    <p>ADL entries: <strong>{summaryData.logSummary.adlCareEntries}</strong></p>
                    <p>Medication administrations: <strong>{summaryData.logSummary.medicationAdministrations}</strong></p>
                  </div>
                </section>

                {/* Therapy */}
                <section>
                  <h3 className="font-bold border-b pb-1 mb-2">Therapy Summary</h3>
                  <div className="grid grid-cols-3 gap-2">
                    <p>Programs: <strong>{summaryData.therapySummary.programsCompleted}</strong></p>
                    <p>Sessions completed: <strong>{summaryData.therapySummary.sessionsCompleted}</strong></p>
                    <p>Sessions missed: <strong>{summaryData.therapySummary.sessionsMissed}</strong></p>
                  </div>
                </section>

                {/* Functional outcomes */}
                {(summaryData.assessments.admissionFim || summaryData.assessments.dischargeFim) && (
                  <section>
                    <h3 className="font-bold border-b pb-1 mb-2">Functional Outcomes (FIM)</h3>
                    <div className="grid grid-cols-3 gap-4 text-center">
                      <div className="rounded-lg bg-gray-50 p-3">
                        <p className="text-2xl font-bold">{summaryData.assessments.admissionFim ?? '—'}</p>
                        <p className="text-xs text-gray-500">Admission</p>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3">
                        <p className="text-2xl font-bold">{summaryData.assessments.dischargeFim ?? '—'}</p>
                        <p className="text-xs text-gray-500">Discharge</p>
                      </div>
                      <div className={`rounded-lg p-3 ${
                        summaryData.assessments.fimChange && summaryData.assessments.fimChange > 0
                          ? 'bg-green-50'
                          : 'bg-gray-50'
                      }`}>
                        <p className={`text-2xl font-bold ${
                          summaryData.assessments.fimChange && summaryData.assessments.fimChange > 0
                            ? 'text-green-700'
                            : ''
                        }`}>
                          {summaryData.assessments.fimChange !== null
                            ? `${summaryData.assessments.fimChange > 0 ? '+' : ''}${summaryData.assessments.fimChange}`
                            : '—'}
                        </p>
                        <p className="text-xs text-gray-500">Change</p>
                      </div>
                    </div>
                  </section>
                )}

                {/* Alerts */}
                <section>
                  <h3 className="font-bold border-b pb-1 mb-2">Alert Summary</h3>
                  <div className="grid grid-cols-3 gap-2">
                    <p>Total alerts: <strong>{summaryData.alertSummary.totalAlerts}</strong></p>
                    <p>Critical: <strong>{summaryData.alertSummary.criticalAlerts}</strong></p>
                    <p>Resolved: <strong>{summaryData.alertSummary.resolvedAlerts}</strong></p>
                  </div>
                </section>
              </CardContent>
            </Card>
          )}

          {/* Actions */}
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => router.push(`/patients/${patientId}`)}>
              View Patient Profile
            </Button>
            <Button variant="outline" onClick={() => router.push('/patients')}>
              Patient List
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
