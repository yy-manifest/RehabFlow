/**
 * Clinical Assessments — ASIA, MAS, PSFS, FIM
 *
 * Tier 2: Structured capture + score storage.
 * Deterministic scoring only — no AI/predictive output.
 */
'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type AssessmentType = 'ASIA' | 'MAS' | 'PSFS' | 'FIM';

export default function PatientAssessmentsPage() {
  const params = useParams();
  const patientId = params.id as string;
  const [activeType, setActiveType] = useState<AssessmentType | null>(null);

  const { data: patientData } = useQuery({
    queryKey: ['patient', patientId],
    queryFn: () => api.patients.get(patientId),
  });

  const assessmentTypes: { type: AssessmentType; icon: string; label: string; description: string }[] = [
    { type: 'ASIA', icon: '🧠', label: 'ASIA Impairment Scale', description: 'Neurological classification of SCI severity (A-E)' },
    { type: 'MAS', icon: '💪', label: 'Modified Ashworth Scale', description: 'Muscle tone/spasticity grading (0, 1, 1+, 2, 3, 4)' },
    { type: 'PSFS', icon: '⚡', label: 'Penn Spasm Frequency', description: 'Spasm frequency measurement (0-4)' },
    { type: 'FIM', icon: '📊', label: 'Functional Independence Measure', description: 'ADL independence scoring (18-126)' },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-lg bg-brand-50 border border-brand-200 p-3">
        <p className="font-bold text-brand-800">
          {patientData?.patient?.last_name}, {patientData?.patient?.first_name} — Clinical Assessments
        </p>
      </div>

      {!activeType ? (
        <>
          <h2 className="text-xl font-bold">Select Assessment Type</h2>
          <div className="grid grid-cols-2 gap-4">
            {assessmentTypes.map((a) => (
              <button
                key={a.type}
                onClick={() => setActiveType(a.type)}
                className="tap-target text-left rounded-xl border-2 border-gray-200 p-6 hover:border-brand-300 hover:bg-brand-50 transition-all"
              >
                <span className="text-3xl">{a.icon}</span>
                <h3 className="font-bold mt-2">{a.label}</h3>
                <p className="text-xs text-gray-500 mt-1">{a.description}</p>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">
              {assessmentTypes.find(a => a.type === activeType)?.icon}{' '}
              {assessmentTypes.find(a => a.type === activeType)?.label}
            </h2>
            <Button variant="outline" onClick={() => setActiveType(null)}>← Back</Button>
          </div>

          {activeType === 'ASIA' && <AsiaAssessmentForm />}
          {activeType === 'MAS' && <MasAssessmentForm />}
          {activeType === 'PSFS' && <PsfsAssessmentForm />}
          {activeType === 'FIM' && <FimAssessmentForm />}
        </div>
      )}
    </div>
  );
}

function AsiaAssessmentForm() {
  const [grade, setGrade] = useState('');
  const [sensoryLevel, setSensoryLevel] = useState('');
  const [motorLevel, setMotorLevel] = useState('');
  const [notes, setNotes] = useState('');

  const grades = [
    { value: 'A', label: 'A — Complete', desc: 'No motor or sensory function in S4-S5' },
    { value: 'B', label: 'B — Sensory incomplete', desc: 'Sensory but no motor below level' },
    { value: 'C', label: 'C — Motor incomplete (<3/5)', desc: 'Motor function below level, <3/5 grade' },
    { value: 'D', label: 'D — Motor incomplete (≥3/5)', desc: 'Motor function below level, ≥3/5 grade' },
    { value: 'E', label: 'E — Normal', desc: 'Normal motor and sensory function' },
  ];

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <div>
          <label className="text-sm font-medium mb-2 block">ASIA Impairment Grade</label>
          <div className="space-y-2">
            {grades.map((g) => (
              <button key={g.value} onClick={() => setGrade(g.value)}
                className={`w-full text-left rounded-lg border-2 p-3 transition-colors ${
                  grade === g.value ? 'border-brand-500 bg-brand-50' : 'border-gray-200 hover:border-gray-300'
                }`}>
                <p className="font-bold">{g.label}</p>
                <p className="text-xs text-gray-500">{g.desc}</p>
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-1 block">Sensory Level (right/left)</label>
            <Input placeholder="e.g. C5/C5" value={sensoryLevel}
              onChange={(e) => setSensoryLevel(e.target.value)} />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Motor Level (right/left)</label>
            <Input placeholder="e.g. C5/C6" value={motorLevel}
              onChange={(e) => setMotorLevel(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="text-sm font-medium mb-1 block">Clinical Notes</label>
          <textarea className="flex w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm min-h-[60px]"
            value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder="Additional observations..." />
        </div>
        <Button size="lg" variant="clinical" className="w-full" disabled={!grade}>
          Save ASIA Assessment — Grade {grade || '—'}
        </Button>
      </CardContent>
    </Card>
  );
}

function MasAssessmentForm() {
  const [scores, setScores] = useState<Record<string, number>>({});
  const muscleGroups = [
    'Right Biceps', 'Left Biceps', 'Right Triceps', 'Left Triceps',
    'Right Wrist Flexors', 'Left Wrist Flexors', 'Right Hip Flexors', 'Left Hip Flexors',
    'Right Quadriceps', 'Left Quadriceps', 'Right Hamstrings', 'Left Hamstrings',
    'Right Ankle Dorsiflexors', 'Left Ankle Dorsiflexors',
  ];
  const masValues = [
    { value: 0, label: '0' },
    { value: 1, label: '1' },
    { value: 1.5, label: '1+' },
    { value: 2, label: '2' },
    { value: 3, label: '3' },
    { value: 4, label: '4' },
  ];

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <p className="text-sm text-gray-600">Rate muscle tone for each group (0 = no increase, 4 = rigid)</p>
        <div className="space-y-3">
          {muscleGroups.map((group) => (
            <div key={group} className="flex items-center justify-between border-b pb-2">
              <span className="text-sm font-medium">{group}</span>
              <div className="flex gap-1">
                {masValues.map((mv) => (
                  <button key={mv.value} onClick={() => setScores({ ...scores, [group]: mv.value })}
                    className={`w-10 h-10 rounded-lg border text-sm font-bold ${
                      scores[group] === mv.value ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-gray-200'
                    }`}>{mv.label}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <Button size="lg" variant="clinical" className="w-full"
          disabled={Object.keys(scores).length === 0}>
          Save MAS Assessment
        </Button>
      </CardContent>
    </Card>
  );
}

function PsfsAssessmentForm() {
  const [score, setScore] = useState<number | null>(null);

  const levels = [
    { value: 0, label: 'No spasms' },
    { value: 1, label: 'Mild spasms induced by stimulation' },
    { value: 2, label: 'Infrequent spontaneous spasms (<1/hour)' },
    { value: 3, label: 'Frequent spontaneous spasms (>1/hour)' },
    { value: 4, label: 'Nearly constant spasms' },
  ];

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <p className="text-sm text-gray-600">Penn Spasm Frequency Scale (0-4)</p>
        <div className="space-y-2">
          {levels.map((l) => (
            <button key={l.value} onClick={() => setScore(l.value)}
              className={`w-full text-left rounded-lg border-2 p-4 transition-colors ${
                score === l.value ? 'border-brand-500 bg-brand-50' : 'border-gray-200 hover:border-gray-300'
              }`}>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-bold text-brand-700 w-8">{l.value}</span>
                <span className="text-sm">{l.label}</span>
              </div>
            </button>
          ))}
        </div>
        <Button size="lg" variant="clinical" className="w-full" disabled={score === null}>
          Save PSFS — Score {score ?? '—'}
        </Button>
      </CardContent>
    </Card>
  );
}

function FimAssessmentForm() {
  const [totalScore, setTotalScore] = useState('');

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <p className="text-sm text-gray-600">
          Functional Independence Measure — 18 items rated 1-7.
          Total score range: 18 (total assistance) to 126 (fully independent).
        </p>

        <div className="rounded-lg bg-gray-50 p-4 text-sm space-y-2">
          <p><strong>1</strong> = Total Assistance — <strong>7</strong> = Complete Independence</p>
          <p>Domains: Self-care (6), Sphincter Control (2), Transfers (3), Locomotion (2), Communication (2), Social Cognition (3)</p>
        </div>

        <div>
          <label className="text-sm font-medium mb-1 block">Total FIM Score</label>
          <div className="flex items-center gap-3">
            <Input type="number" min={18} max={126} value={totalScore}
              onChange={(e) => setTotalScore(e.target.value)}
              placeholder="18-126" className="w-32 text-lg font-bold text-center" />
            <div className="text-sm text-gray-500">
              {parseInt(totalScore) >= 18 && parseInt(totalScore) <= 126 ? (
                <Badge variant={
                  parseInt(totalScore) >= 108 ? 'success' :
                  parseInt(totalScore) >= 72 ? 'medium' :
                  parseInt(totalScore) >= 36 ? 'high' : 'critical'
                }>
                  {parseInt(totalScore) >= 108 ? 'Modified Independent+' :
                   parseInt(totalScore) >= 72 ? 'Supervision/Minimal Assist' :
                   parseInt(totalScore) >= 36 ? 'Moderate Assist' : 'Total/Maximal Assist'}
                </Badge>
              ) : null}
            </div>
          </div>
        </div>

        <Button size="lg" variant="clinical" className="w-full"
          disabled={!totalScore || parseInt(totalScore) < 18 || parseInt(totalScore) > 126}>
          Save FIM Assessment — Score {totalScore || '—'}
        </Button>
      </CardContent>
    </Card>
  );
}
