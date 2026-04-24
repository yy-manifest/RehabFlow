/**
 * New Admission Flow — Multi-step wizard
 *
 * Step 1: Patient demographics (Reception)
 * Step 2: Room assignment (Reception)
 * Step 3: SCI clinical profile (Nurse)
 * Step 4: Care interval configuration (Nurse)
 * Step 5: Physiatrist activation (Physiatrist only)
 *
 * Steps 1-2 accessible to Reception.
 * Steps 3-4 accessible to clinical roles.
 * Step 5 restricted to Physiatrist.
 */
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ClinicalRole } from '@rehabflow/shared';

type Step = 'demographics' | 'room' | 'sci-profile' | 'care-config' | 'review';

export default function NewAdmissionPage() {
  const router = useRouter();
  const { user, hasRole } = useAuth();
  const [step, setStep] = useState<Step>('demographics');
  const [patientId, setPatientId] = useState('');
  const [admissionId, setAdmissionId] = useState('');

  // Form state
  const [demographics, setDemographics] = useState({
    firstName: '', lastName: '', dateOfBirth: '', gender: 'Male',
    mrn: '', bloodType: '', emergencyContactName: '', emergencyContactPhone: '',
    insuranceProvider: '',
  });

  const [roomId, setRoomId] = useState('');
  const [transferFrom, setTransferFrom] = useState('');

  const [sciProfile, setSciProfile] = useState({
    injuryLevel: 'C5', injuryRegion: 'cervical', injuryCompleteness: 'incomplete',
    asiaGrade: 'C', bladderManagement: 'intermittent_catheterization',
    bowelManagement: 'digital_stimulation', autonomicDysreflexiaRisk: false,
    pressureInjuryRisk: true,
  });

  const [careConfig, setCareConfig] = useState({
    catheterizationIntervalMin: 240, bowelRoutineIntervalMin: 1440,
    vitalSignsIntervalMin: 480, positioningIntervalMin: 120,
    bpSystolicCritical: 150,
  });

  // Rooms query
  const { data: roomsData } = useQuery({
    queryKey: ['rooms'],
    queryFn: () => api.rooms.list(),
  });

  // Mutations
  const createPatient = useMutation({
    mutationFn: (data: any) => api.patients.create(data),
    onSuccess: (result) => {
      setPatientId(result.patientId);
      setStep('room');
    },
  });

  const createAdmission = useMutation({
    mutationFn: (data: any) => api.admissions.create(data),
    onSuccess: (result) => {
      setAdmissionId(result.admissionId);
      setStep('sci-profile');
    },
  });

  const configureAdmission = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.admissions.configure(id, data),
    onSuccess: () => setStep('review'),
  });

  const activateAdmission = useMutation({
    mutationFn: (id: string) => api.admissions.activate(id),
    onSuccess: () => router.push('/patients/' + patientId),
  });

  const steps: { key: Step; label: string; number: number }[] = [
    { key: 'demographics', label: 'Patient Info', number: 1 },
    { key: 'room', label: 'Room', number: 2 },
    { key: 'sci-profile', label: 'SCI Profile', number: 3 },
    { key: 'care-config', label: 'Care Config', number: 4 },
    { key: 'review', label: 'Activate', number: 5 },
  ];

  const currentStepIndex = steps.findIndex((s) => s.key === step);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">New Patient Admission</h1>

      {/* Step indicator */}
      <div className="flex items-center gap-2">
        {steps.map((s, i) => (
          <div key={s.key} className="flex items-center gap-2">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
              i < currentStepIndex ? 'bg-green-500 text-white' :
              i === currentStepIndex ? 'bg-brand-600 text-white' :
              'bg-gray-200 text-gray-500'
            }`}>
              {i < currentStepIndex ? '✓' : s.number}
            </div>
            <span className={`text-sm ${i === currentStepIndex ? 'font-medium' : 'text-gray-500'} hidden md:inline`}>
              {s.label}
            </span>
            {i < steps.length - 1 && <div className="h-px w-8 bg-gray-300" />}
          </div>
        ))}
      </div>

      {/* Step 1: Demographics */}
      {step === 'demographics' && (
        <Card>
          <CardHeader><CardTitle>Patient Demographics</CardTitle></CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                createPatient.mutate({
                  firstName: demographics.firstName,
                  lastName: demographics.lastName,
                  dateOfBirth: demographics.dateOfBirth,
                  gender: demographics.gender,
                  mrn: demographics.mrn || undefined,
                  bloodType: demographics.bloodType || undefined,
                  emergencyContactName: demographics.emergencyContactName || undefined,
                  emergencyContactPhone: demographics.emergencyContactPhone || undefined,
                  insuranceProvider: demographics.insuranceProvider || undefined,
                });
              }}
            >
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">First Name *</label>
                  <Input required value={demographics.firstName}
                    onChange={(e) => setDemographics({ ...demographics, firstName: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Last Name *</label>
                  <Input required value={demographics.lastName}
                    onChange={(e) => setDemographics({ ...demographics, lastName: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Date of Birth *</label>
                  <Input type="date" required value={demographics.dateOfBirth}
                    onChange={(e) => setDemographics({ ...demographics, dateOfBirth: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Gender *</label>
                  <select className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                    value={demographics.gender}
                    onChange={(e) => setDemographics({ ...demographics, gender: e.target.value })}>
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">MRN</label>
                  <Input value={demographics.mrn} placeholder="Optional"
                    onChange={(e) => setDemographics({ ...demographics, mrn: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Blood Type</label>
                  <select className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                    value={demographics.bloodType}
                    onChange={(e) => setDemographics({ ...demographics, bloodType: e.target.value })}>
                    <option value="">—</option>
                    {['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(t => <option key={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Emergency Contact</label>
                  <Input value={demographics.emergencyContactName} placeholder="Name"
                    onChange={(e) => setDemographics({ ...demographics, emergencyContactName: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Emergency Phone</label>
                  <Input value={demographics.emergencyContactPhone} placeholder="+20-xxx"
                    onChange={(e) => setDemographics({ ...demographics, emergencyContactPhone: e.target.value })} />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium mb-1">Insurance Provider</label>
                  <Input value={demographics.insuranceProvider} placeholder="Optional"
                    onChange={(e) => setDemographics({ ...demographics, insuranceProvider: e.target.value })} />
                </div>
              </div>

              {createPatient.error && (
                <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{(createPatient.error as any).message}</div>
              )}

              <Button type="submit" className="w-full" disabled={createPatient.isPending}>
                {createPatient.isPending ? 'Creating...' : 'Continue → Room Assignment'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Room Assignment */}
      {step === 'room' && (
        <Card>
          <CardHeader><CardTitle>Room Assignment</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Transfer From</label>
              <Input value={transferFrom} placeholder="e.g. ICU, Acute Care Hospital"
                onChange={(e) => setTransferFrom(e.target.value)} />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Select Room</label>
              <div className="grid grid-cols-3 gap-3">
                {roomsData?.rooms?.filter((r: any) => r.status === 'available').map((room: any) => (
                  <button
                    key={room.room_id}
                    onClick={() => setRoomId(room.room_id)}
                    className={`rounded-lg border-2 p-4 text-center transition-all ${
                      roomId === room.room_id
                        ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500 ring-offset-1'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <p className="text-lg font-bold">🛏️ {room.room_name}</p>
                    <p className="text-xs text-gray-500">
                      {room.floor ? `Floor ${room.floor}` : ''} {room.ward || ''}
                    </p>
                  </button>
                ))}
                {roomsData?.rooms?.filter((r: any) => r.status === 'available').length === 0 && (
                  <p className="col-span-3 text-center text-gray-500 py-4">No rooms available</p>
                )}
              </div>
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setStep('demographics')}>← Back</Button>
              <Button className="flex-1"
                disabled={!roomId || createAdmission.isPending}
                onClick={() => {
                  createAdmission.mutate({
                    patientId,
                    roomId,
                    transferFrom: transferFrom || undefined,
                  });
                }}>
                {createAdmission.isPending ? 'Creating...' : 'Continue → Clinical Profile'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: SCI Clinical Profile */}
      {step === 'sci-profile' && (
        <Card>
          <CardHeader>
            <CardTitle>SCI Clinical Classification</CardTitle>
            <p className="text-sm text-gray-500">Configure the spinal cord injury profile</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Injury Level *</label>
                <select className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                  value={sciProfile.injuryLevel}
                  onChange={(e) => setSciProfile({ ...sciProfile, injuryLevel: e.target.value })}>
                  {['C1','C2','C3','C4','C5','C6','C7','C8','T1','T2','T3','T4','T5','T6','T7','T8','T9','T10','T11','T12','L1','L2','L3','L4','L5','S1','S2','S3','S4','S5'].map(l => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">ASIA Grade *</label>
                <div className="flex gap-2">
                  {['A', 'B', 'C', 'D', 'E'].map((g) => (
                    <button key={g}
                      onClick={() => setSciProfile({ ...sciProfile, asiaGrade: g })}
                      className={`flex-1 rounded-lg border-2 py-2 text-center font-bold transition-colors ${
                        sciProfile.asiaGrade === g
                          ? 'border-brand-500 bg-brand-50 text-brand-700'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}>
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Completeness *</label>
                <div className="flex gap-2">
                  {['complete', 'incomplete'].map((c) => (
                    <button key={c}
                      onClick={() => setSciProfile({ ...sciProfile, injuryCompleteness: c })}
                      className={`flex-1 rounded-lg border-2 py-2 text-center text-sm capitalize transition-colors ${
                        sciProfile.injuryCompleteness === c
                          ? 'border-brand-500 bg-brand-50' : 'border-gray-200'
                      }`}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Bladder Management</label>
                <select className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                  value={sciProfile.bladderManagement}
                  onChange={(e) => setSciProfile({ ...sciProfile, bladderManagement: e.target.value })}>
                  <option value="intermittent_catheterization">Intermittent Catheterization</option>
                  <option value="indwelling_catheter">Indwelling Catheter</option>
                  <option value="suprapubic_catheter">Suprapubic Catheter</option>
                  <option value="condom_catheter">Condom Catheter</option>
                  <option value="spontaneous_voiding">Spontaneous Voiding</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Bowel Management</label>
                <select className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                  value={sciProfile.bowelManagement}
                  onChange={(e) => setSciProfile({ ...sciProfile, bowelManagement: e.target.value })}>
                  <option value="digital_stimulation">Digital Stimulation</option>
                  <option value="suppository">Suppository</option>
                  <option value="mini_enema">Mini Enema</option>
                  <option value="manual_evacuation">Manual Evacuation</option>
                  <option value="spontaneous">Spontaneous</option>
                </select>
              </div>
            </div>

            {/* Risk flags */}
            <div className="space-y-3">
              <h4 className="font-medium text-sm">Risk Flags</h4>
              <label className="flex items-center gap-3 rounded-lg border p-3 cursor-pointer hover:bg-gray-50">
                <input type="checkbox" checked={sciProfile.autonomicDysreflexiaRisk}
                  onChange={(e) => setSciProfile({ ...sciProfile, autonomicDysreflexiaRisk: e.target.checked })}
                  className="h-5 w-5 rounded border-gray-300 text-red-600" />
                <div>
                  <p className="font-medium text-red-700">⚠️ Autonomic Dysreflexia Risk</p>
                  <p className="text-xs text-gray-500">Injury at or above T6 — triggers critical BP monitoring</p>
                </div>
              </label>
              <label className="flex items-center gap-3 rounded-lg border p-3 cursor-pointer hover:bg-gray-50">
                <input type="checkbox" checked={sciProfile.pressureInjuryRisk}
                  onChange={(e) => setSciProfile({ ...sciProfile, pressureInjuryRisk: e.target.checked })}
                  className="h-5 w-5 rounded border-gray-300 text-orange-600" />
                <div>
                  <p className="font-medium text-orange-700">⚠️ Pressure Injury Risk</p>
                  <p className="text-xs text-gray-500">Requires strict positioning interval enforcement</p>
                </div>
              </label>
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setStep('room')}>← Back</Button>
              <Button className="flex-1" onClick={() => setStep('care-config')}>
                Continue → Care Configuration
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 4: Care Interval Configuration */}
      {step === 'care-config' && (
        <Card>
          <CardHeader>
            <CardTitle>Care Interval Configuration</CardTitle>
            <p className="text-sm text-gray-500">
              These intervals drive the care engine timers and escalation alerts.
              Configuration is provisional until a Physiatrist activates.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <IntervalSelector
                label="Catheterization Interval"
                value={careConfig.catheterizationIntervalMin}
                onChange={(v) => setCareConfig({ ...careConfig, catheterizationIntervalMin: v })}
                options={[180, 210, 240, 270, 300, 330, 360]}
                unit="hours"
                description="3-6 hours (target ~4h)"
              />
              <IntervalSelector
                label="Bowel Routine Interval"
                value={careConfig.bowelRoutineIntervalMin}
                onChange={(v) => setCareConfig({ ...careConfig, bowelRoutineIntervalMin: v })}
                options={[1440, 1920, 2400, 2880]}
                unit="hours"
                description="24-48 hours"
              />
              <IntervalSelector
                label="Vital Signs Interval"
                value={careConfig.vitalSignsIntervalMin}
                onChange={(v) => setCareConfig({ ...careConfig, vitalSignsIntervalMin: v })}
                options={[240, 300, 360, 420, 480]}
                unit="hours"
                description="4-8 hours"
              />
              <IntervalSelector
                label="Positioning Interval"
                value={careConfig.positioningIntervalMin}
                onChange={(v) => setCareConfig({ ...careConfig, positioningIntervalMin: v })}
                options={[120, 150, 180, 210, 240]}
                unit="hours"
                description="2-4 hours"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">BP Systolic Critical (AD Threshold)</label>
              <div className="flex items-center gap-2">
                <Input type="number" value={careConfig.bpSystolicCritical}
                  onChange={(e) => setCareConfig({ ...careConfig, bpSystolicCritical: parseInt(e.target.value) || 150 })}
                  className="w-24" />
                <span className="text-sm text-gray-500">mmHg (default 150)</span>
              </div>
            </div>

            {configureAdmission.error && (
              <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
                {(configureAdmission.error as any).message}
              </div>
            )}

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setStep('sci-profile')}>← Back</Button>
              <Button className="flex-1"
                disabled={configureAdmission.isPending}
                onClick={() => {
                  configureAdmission.mutate({
                    id: admissionId,
                    data: careConfig,
                  });
                }}>
                {configureAdmission.isPending ? 'Saving...' : 'Continue → Review & Activate'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 5: Review & Activate */}
      {step === 'review' && (
        <Card>
          <CardHeader>
            <CardTitle>Review & Activate</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Summary */}
            <div className="rounded-lg bg-gray-50 p-4 space-y-2 text-sm">
              <p><strong>Patient:</strong> {demographics.firstName} {demographics.lastName}</p>
              <p><strong>Injury:</strong> {sciProfile.injuryLevel} {sciProfile.injuryCompleteness} — ASIA {sciProfile.asiaGrade}</p>
              <p><strong>Catheterization:</strong> every {careConfig.catheterizationIntervalMin / 60}h</p>
              <p><strong>Bowel Routine:</strong> every {careConfig.bowelRoutineIntervalMin / 60}h</p>
              <p><strong>Vital Signs:</strong> every {careConfig.vitalSignsIntervalMin / 60}h</p>
              <p><strong>Positioning:</strong> every {careConfig.positioningIntervalMin / 60}h</p>
              {sciProfile.autonomicDysreflexiaRisk && (
                <Badge variant="critical">⚠️ AD Risk — BP threshold: {careConfig.bpSystolicCritical} mmHg</Badge>
              )}
            </div>

            {hasRole(ClinicalRole.PHYSIATRIST) ? (
              <div className="space-y-3">
                <div className="rounded-lg bg-green-50 border border-green-200 p-4">
                  <p className="text-green-800 font-medium">
                    As Physiatrist, you can activate the care engine now.
                  </p>
                  <p className="text-sm text-green-700 mt-1">
                    This will start interval monitoring, generate due alerts, and enable bedside logging for this patient.
                  </p>
                </div>

                <Button size="lg" variant="clinical" className="w-full"
                  disabled={activateAdmission.isPending}
                  onClick={() => activateAdmission.mutate(admissionId)}>
                  {activateAdmission.isPending ? 'Activating...' : '🟢 Activate Care Engine'}
                </Button>
              </div>
            ) : (
              <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-4">
                <p className="text-yellow-800 font-medium">
                  ⏳ Awaiting Physiatrist Activation
                </p>
                <p className="text-sm text-yellow-700 mt-1">
                  The care configuration is saved as provisional. A Physiatrist must review and activate before the care engine starts.
                </p>
              </div>
            )}

            <Button variant="outline" onClick={() => router.push('/patients/' + patientId)}>
              View Patient Profile →
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** Interval selector component for care configuration */
function IntervalSelector({ label, value, onChange, options, unit, description }: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  options: number[];
  unit: string;
  description: string;
}) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1">{label}</label>
      <p className="text-xs text-gray-500 mb-2">{description}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => (
          <button
            key={opt}
            onClick={() => onChange(opt)}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
              value === opt
                ? 'border-brand-500 bg-brand-50 font-medium text-brand-700'
                : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            {opt >= 60 ? `${opt / 60}h` : `${opt}m`}
          </button>
        ))}
      </div>
    </div>
  );
}
