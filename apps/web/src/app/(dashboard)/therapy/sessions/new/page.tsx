/**
 * Schedule New Session — Single session or bulk-generate from program
 *
 * Flow:
 * 1. Select approved program
 * 2. Choose scheduling mode: single or auto-generate
 * 3. For single: pick date/time, assign therapist, check conflicts
 * 4. For auto-generate: set start date, system creates recurring sessions
 */
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type Mode = 'select-program' | 'single' | 'generate';

export default function NewSessionPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('select-program');
  const [selectedProgram, setSelectedProgram] = useState<any>(null);

  // Single session form
  const [scheduledDate, setScheduledDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [therapistId, setTherapistId] = useState('');

  // Generate form
  const [generateStartDate, setGenerateStartDate] = useState(
    new Date(Date.now() + 86400000).toISOString().split('T')[0] // Tomorrow
  );

  // Get approved programs
  const { data: programsData } = useQuery({
    queryKey: ['therapy', 'programs', 'approved'],
    queryFn: () => api.therapy.programs({ status: 'approved' }),
  });

  // Get therapist availability
  const { data: availabilityData } = useQuery({
    queryKey: ['availability', therapistId, scheduledDate],
    queryFn: () => api.sessions.therapistAvailability(therapistId, scheduledDate),
    enabled: !!therapistId && !!scheduledDate,
  });

  // Get users (for therapist selection)
  const { data: usersData } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => api.admin.users(),
  });

  const therapists = usersData?.users?.filter((u: any) => u.role === 'Physiotherapist') || [];

  // Mutations
  const scheduleMutation = useMutation({
    mutationFn: () => {
      const startDateTime = `${scheduledDate}T${startTime}:00`;
      const endDateTime = `${scheduledDate}T${endTime}:00`;
      return api.sessions.schedule({
        programId: selectedProgram.program_id,
        patientId: selectedProgram.patient_id,
        admissionId: selectedProgram.admission_id,
        assignedPhysiotherapist: therapistId || selectedProgram.created_by,
        scheduledStart: startDateTime,
        scheduledEnd: endDateTime,
      });
    },
    onSuccess: () => router.push('/therapy/sessions'),
  });

  const generateMutation = useMutation({
    mutationFn: () => api.sessions.generate(selectedProgram.program_id, generateStartDate),
    onSuccess: (result) => {
      alert(`Generated ${result.created} sessions (${result.conflicts} skipped due to conflicts)`);
      router.push('/therapy/sessions');
    },
  });

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Schedule Therapy Session</h1>
        <Button variant="outline" onClick={() => router.push('/therapy/sessions')}>← Back</Button>
      </div>

      {/* Step 1: Select approved program */}
      {mode === 'select-program' && (
        <Card>
          <CardHeader>
            <CardTitle>Select Approved Program</CardTitle>
            <p className="text-sm text-gray-500">Only approved programs can have sessions scheduled</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {!programsData?.programs?.length ? (
              <p className="text-gray-500 text-center py-8">
                No approved programs. Programs must be approved by a Physiatrist first.
              </p>
            ) : (
              programsData.programs.map((prog: any) => (
                <button
                  key={prog.program_id}
                  onClick={() => {
                    setSelectedProgram(prog);
                    setTherapistId(prog.created_by);
                  }}
                  className={`w-full text-left rounded-lg border-2 p-4 transition-all ${
                    selectedProgram?.program_id === prog.program_id
                      ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold">{prog.program_name}</p>
                      <p className="text-sm text-gray-600">
                        {prog.first_name} {prog.last_name} •
                        {prog.frequency_per_week}x/week • {prog.duration_weeks} weeks
                      </p>
                    </div>
                    <Badge variant="success">Approved</Badge>
                  </div>
                </button>
              ))
            )}

            {selectedProgram && (
              <div className="pt-4 space-y-3">
                <p className="font-medium">Scheduling mode:</p>
                <div className="grid grid-cols-2 gap-3">
                  <button onClick={() => setMode('single')}
                    className="rounded-xl border-2 border-gray-200 p-6 text-center hover:border-brand-300 transition-all">
                    <span className="text-3xl">📅</span>
                    <p className="font-bold mt-2">Single Session</p>
                    <p className="text-xs text-gray-500">Pick a specific date and time</p>
                  </button>
                  <button onClick={() => setMode('generate')}
                    className="rounded-xl border-2 border-gray-200 p-6 text-center hover:border-brand-300 transition-all">
                    <span className="text-3xl">📋</span>
                    <p className="font-bold mt-2">Auto-Generate</p>
                    <p className="text-xs text-gray-500">
                      Create {selectedProgram.frequency_per_week}x/week for {selectedProgram.duration_weeks} weeks
                    </p>
                  </button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Step 2a: Single session scheduling */}
      {mode === 'single' && selectedProgram && (
        <Card>
          <CardHeader>
            <CardTitle>📅 Schedule Single Session</CardTitle>
            <p className="text-sm text-gray-500">
              {selectedProgram.program_name} — {selectedProgram.first_name} {selectedProgram.last_name}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Date */}
            <div>
              <label className="block text-sm font-medium mb-1">Date *</label>
              <Input type="date" value={scheduledDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={(e) => setScheduledDate(e.target.value)} />
            </div>

            {/* Time */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Start Time *</label>
                <Input type="time" value={startTime}
                  onChange={(e) => setStartTime(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">End Time *</label>
                <Input type="time" value={endTime}
                  onChange={(e) => setEndTime(e.target.value)} />
              </div>
            </div>

            {/* Quick duration buttons */}
            <div>
              <label className="text-xs text-gray-500">Quick duration:</label>
              <div className="flex gap-2 mt-1">
                {[30, 45, 60, 90].map((min) => (
                  <button key={min}
                    onClick={() => {
                      const [h, m] = startTime.split(':').map(Number);
                      const totalMin = h * 60 + m + min;
                      const newH = Math.floor(totalMin / 60).toString().padStart(2, '0');
                      const newM = (totalMin % 60).toString().padStart(2, '0');
                      setEndTime(`${newH}:${newM}`);
                    }}
                    className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50"
                  >
                    {min} min
                  </button>
                ))}
              </div>
            </div>

            {/* Therapist selection */}
            <div>
              <label className="block text-sm font-medium mb-1">Assigned Therapist</label>
              <select
                className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                value={therapistId}
                onChange={(e) => setTherapistId(e.target.value)}
              >
                <option value="">— Select therapist —</option>
                {therapists.map((t: any) => (
                  <option key={t.user_id} value={t.user_id}>
                    {t.first_name} {t.last_name}
                  </option>
                ))}
              </select>
            </div>

            {/* Availability display */}
            {availabilityData && (
              <div className="rounded-lg bg-gray-50 p-4">
                <p className="text-sm font-medium mb-2">Therapist's schedule for {scheduledDate}:</p>
                {availabilityData.scheduledSessions.length === 0 ? (
                  <p className="text-sm text-green-600">✅ No other sessions — fully available</p>
                ) : (
                  <div className="space-y-1">
                    {availabilityData.scheduledSessions.map((s: any) => (
                      <div key={s.session_id} className="flex items-center gap-2 text-sm">
                        <Badge variant="outline">
                          {new Date(s.scheduled_start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          –
                          {new Date(s.scheduled_end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </Badge>
                        <span className="text-gray-600">{s.first_name} {s.last_name}</span>
                        <Badge className="bg-blue-100 text-blue-700">{s.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}

                {availabilityData.availableSlots.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs text-gray-500 mb-1">Available slots:</p>
                    <div className="flex flex-wrap gap-1">
                      {availabilityData.availableSlots.map((slot, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            const s = new Date(slot.start);
                            const e = new Date(slot.end);
                            setStartTime(s.toTimeString().slice(0, 5));
                            // Set end to min(slot end, start + program duration)
                            const endMs = Math.min(
                              e.getTime(),
                              s.getTime() + (selectedProgram.session_duration_minutes || 60) * 60000
                            );
                            setEndTime(new Date(endMs).toTimeString().slice(0, 5));
                          }}
                          className="rounded border border-green-300 bg-green-50 px-2 py-1 text-xs text-green-700 hover:bg-green-100"
                        >
                          {new Date(slot.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          –
                          {new Date(slot.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Conflict errors */}
            {scheduleMutation.error && (
              <div className="rounded-md bg-red-50 border border-red-200 p-3">
                <p className="text-sm text-red-700 font-medium">{(scheduleMutation.error as any).message}</p>
              </div>
            )}

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setMode('select-program')}>← Back</Button>
              <Button className="flex-1"
                disabled={!scheduledDate || !startTime || !endTime || scheduleMutation.isPending}
                onClick={() => scheduleMutation.mutate()}>
                {scheduleMutation.isPending ? 'Scheduling...' : 'Schedule Session'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2b: Auto-generate sessions */}
      {mode === 'generate' && selectedProgram && (
        <Card>
          <CardHeader>
            <CardTitle>📋 Auto-Generate Sessions</CardTitle>
            <p className="text-sm text-gray-500">
              Creates recurring sessions based on program schedule
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-blue-50 border border-blue-200 p-4 text-sm space-y-1">
              <p><strong>Program:</strong> {selectedProgram.program_name}</p>
              <p><strong>Patient:</strong> {selectedProgram.first_name} {selectedProgram.last_name}</p>
              <p><strong>Frequency:</strong> {selectedProgram.frequency_per_week} sessions/week</p>
              <p><strong>Duration:</strong> {selectedProgram.duration_weeks} weeks</p>
              <p><strong>Session length:</strong> {selectedProgram.session_duration_minutes} minutes</p>
              <p className="font-medium text-blue-800 mt-2">
                Total sessions: ~{selectedProgram.frequency_per_week * selectedProgram.duration_weeks}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Start Date *</label>
              <Input type="date" value={generateStartDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={(e) => setGenerateStartDate(e.target.value)} />
              <p className="text-xs text-gray-500 mt-1">
                Sessions will be distributed across weekdays (Mon-Fri) starting from this date
              </p>
            </div>

            <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-3 text-sm text-yellow-700">
              <strong>Note:</strong> Sessions that conflict with existing bookings will be skipped.
              The system will report how many were created vs. skipped.
            </div>

            {generateMutation.error && (
              <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
                {(generateMutation.error as any).message}
              </div>
            )}

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setMode('select-program')}>← Back</Button>
              <Button className="flex-1"
                disabled={!generateStartDate || generateMutation.isPending}
                onClick={() => generateMutation.mutate()}>
                {generateMutation.isPending
                  ? 'Generating sessions...'
                  : `Generate ~${selectedProgram.frequency_per_week * selectedProgram.duration_weeks} Sessions`}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
