/**
 * New Therapy Program — Physiotherapist creates a draft
 *
 * CRITICAL: This only creates a DRAFT. It does NOT activate the program.
 * The Physiotherapist submits for review → Physiatrist must approve.
 */
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

export default function NewTherapyProgramPage() {
  const router = useRouter();

  const [form, setForm] = useState({
    patientId: '',
    admissionId: '',
    programName: '',
    description: '',
    goals: [''],
    precautions: '',
    frequencyPerWeek: 3,
    durationWeeks: 4,
    sessionDurationMinutes: 60,
  });

  const createMutation = useMutation({
    mutationFn: () => api.therapy.createProgram({
      ...form,
      goals: form.goals.filter(g => g.trim()),
    }),
    onSuccess: (result) => {
      router.push('/therapy');
    },
  });

  const addGoal = () => setForm({ ...form, goals: [...form.goals, ''] });
  const removeGoal = (i: number) => setForm({ ...form, goals: form.goals.filter((_, idx) => idx !== i) });
  const updateGoal = (i: number, value: string) => {
    const newGoals = [...form.goals];
    newGoals[i] = value;
    setForm({ ...form, goals: newGoals });
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">New Therapy Program</h1>
        <p className="text-sm text-gray-500">
          Create a draft program. You'll submit it for Physiatrist approval before it becomes active.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6 space-y-5">
          {/* Patient selection - TODO: replace with patient search */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Patient ID *</label>
              <Input value={form.patientId} placeholder="Patient UUID"
                onChange={(e) => setForm({ ...form, patientId: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Admission ID *</label>
              <Input value={form.admissionId} placeholder="Admission UUID"
                onChange={(e) => setForm({ ...form, admissionId: e.target.value })} />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Program Name *</label>
            <Input value={form.programName}
              placeholder="e.g. Progressive Weight-Bearing & Transfer Training"
              onChange={(e) => setForm({ ...form, programName: e.target.value })} />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Description</label>
            <textarea
              className="flex w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm min-h-[80px]"
              value={form.description}
              placeholder="Describe the program objectives and approach..."
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          {/* Goals */}
          <div>
            <label className="block text-sm font-medium mb-2">Program Goals</label>
            {form.goals.map((goal, i) => (
              <div key={i} className="flex gap-2 mb-2">
                <Input value={goal}
                  placeholder={`Goal ${i + 1}`}
                  onChange={(e) => updateGoal(i, e.target.value)} />
                {form.goals.length > 1 && (
                  <Button variant="ghost" size="icon" onClick={() => removeGoal(i)}>✕</Button>
                )}
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addGoal}>+ Add Goal</Button>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Precautions & Contraindications</label>
            <textarea
              className="flex w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm min-h-[60px]"
              value={form.precautions}
              placeholder="e.g. Bone density concerns, AD risk, skin integrity..."
              onChange={(e) => setForm({ ...form, precautions: e.target.value })}
            />
          </div>

          {/* Schedule */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Frequency</label>
              <div className="flex items-center gap-2">
                <Input type="number" min={1} max={7} value={form.frequencyPerWeek}
                  onChange={(e) => setForm({ ...form, frequencyPerWeek: parseInt(e.target.value) || 3 })}
                  className="w-20" />
                <span className="text-sm text-gray-500">x/week</span>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Duration</label>
              <div className="flex items-center gap-2">
                <Input type="number" min={1} max={52} value={form.durationWeeks}
                  onChange={(e) => setForm({ ...form, durationWeeks: parseInt(e.target.value) || 4 })}
                  className="w-20" />
                <span className="text-sm text-gray-500">weeks</span>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Session Length</label>
              <div className="flex items-center gap-2">
                <Input type="number" min={15} max={180} step={15} value={form.sessionDurationMinutes}
                  onChange={(e) => setForm({ ...form, sessionDurationMinutes: parseInt(e.target.value) || 60 })}
                  className="w-20" />
                <span className="text-sm text-gray-500">min</span>
              </div>
            </div>
          </div>

          {createMutation.error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
              {(createMutation.error as any).message}
            </div>
          )}

          <div className="rounded-lg bg-blue-50 border border-blue-200 p-4 text-sm text-blue-700">
            <strong>Note:</strong> This creates a draft program. You'll need to submit it for Physiatrist approval before any sessions can be scheduled.
          </div>

          <div className="flex gap-3">
            <Button variant="outline" onClick={() => router.push('/therapy')}>Cancel</Button>
            <Button className="flex-1"
              disabled={!form.patientId || !form.admissionId || !form.programName || createMutation.isPending}
              onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Creating...' : 'Create Draft Program'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
