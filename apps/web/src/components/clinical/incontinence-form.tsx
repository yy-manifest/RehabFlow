/**
 * Incontinence Log Form — Event-driven bedside logging
 *
 * Quick-pick: type, severity, containment
 * Pattern detection: shows 24h episode count
 * SCI relevance: bladder management effectiveness tracking
 */
'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface Props {
  patientId: string;
  admissionId: string;
  onSuccess?: (result: any) => void;
}

export function IncontinenceForm({ patientId, admissionId, onSuccess }: Props) {
  const queryClient = useQueryClient();
  const [type, setType] = useState('');
  const [severity, setSeverity] = useState('');
  const [containment, setContainment] = useState('');
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<any>(null);

  const mutation = useMutation({
    mutationFn: (data: any) => api.logs.incontinence(data),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['timeline', patientId] });
      setResult(r);
      onSuccess?.(r);
      // Reset form after 3s
      setTimeout(() => {
        setType('');
        setSeverity('');
        setContainment('');
        setNotes('');
        setResult(null);
      }, 3000);
    },
  });

  const types = [
    { value: 'bladder', icon: '💧', label: 'Bladder', color: 'border-blue-200 bg-blue-50 hover:bg-blue-100' },
    { value: 'bowel', icon: '🟤', label: 'Bowel', color: 'border-amber-200 bg-amber-50 hover:bg-amber-100' },
    { value: 'both', icon: '⚠️', label: 'Both', color: 'border-red-200 bg-red-50 hover:bg-red-100' },
  ];

  const severities = [
    { value: 'small', label: 'Small', desc: 'Pad damp', color: 'border-green-200' },
    { value: 'moderate', label: 'Moderate', desc: 'Pad soaked / clothing wet', color: 'border-yellow-200' },
    { value: 'large', label: 'Large', desc: 'Bedding / full change required', color: 'border-red-200' },
  ];

  const containments = [
    { value: 'pad', label: '📋 Pad' },
    { value: 'brief', label: '🩲 Brief' },
    { value: 'external_device', label: '🔧 External Device' },
    { value: 'none', label: '❌ None (leakage)' },
  ];

  if (result) {
    return (
      <Card className="border-green-200">
        <CardContent className="py-6 text-center">
          <p className="text-3xl mb-2">✅</p>
          <p className="font-medium text-green-700">Incontinence event logged</p>
          <p className="text-sm text-gray-600 mt-1">
            Episodes in last 24h: <strong>{result.episodeCount24h}</strong>
          </p>
          {result.alerts?.length > 0 && (
            <div className="mt-3 rounded-lg bg-yellow-50 border border-yellow-200 p-2">
              <p className="text-sm text-yellow-800 font-medium">
                ⚠️ {result.alerts.length} alert(s) triggered
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader><CardTitle>📋 Incontinence Event</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {/* Type selection — Tap 1 */}
        <div>
          <label className="text-sm font-medium mb-2 block">Type</label>
          <div className="grid grid-cols-3 gap-3">
            {types.map((t) => (
              <button key={t.value}
                onClick={() => setType(t.value)}
                className={`tap-target flex flex-col items-center gap-1 rounded-xl border-2 p-4 transition-all ${
                  type === t.value
                    ? 'ring-2 ring-brand-500 ring-offset-1 ' + t.color
                    : 'border-gray-200 hover:border-gray-300'
                }`}>
                <span className="text-2xl">{t.icon}</span>
                <span className="text-sm font-medium">{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Severity — Tap 2 */}
        <div>
          <label className="text-sm font-medium mb-2 block">Severity</label>
          <div className="grid grid-cols-3 gap-3">
            {severities.map((s) => (
              <button key={s.value}
                onClick={() => setSeverity(s.value)}
                className={`tap-target rounded-xl border-2 p-3 text-center transition-all ${
                  severity === s.value
                    ? 'ring-2 ring-brand-500 ring-offset-1 bg-brand-50 border-brand-300'
                    : `${s.color} hover:border-gray-300`
                }`}>
                <p className="font-bold text-sm">{s.label}</p>
                <p className="text-xs text-gray-500 mt-0.5">{s.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Containment */}
        <div>
          <label className="text-sm font-medium mb-2 block">Containment Method</label>
          <div className="flex flex-wrap gap-2">
            {containments.map((c) => (
              <button key={c.value}
                onClick={() => setContainment(c.value)}
                className={`rounded-lg border px-3 py-2 text-sm transition-colors ${
                  containment === c.value ? 'border-brand-500 bg-brand-50' : 'border-gray-200 hover:border-gray-300'
                }`}>
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Optional notes */}
        <div>
          <label className="text-sm font-medium mb-1 block">Notes (optional)</label>
          <input
            className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
            value={notes}
            placeholder="Skin condition, triggers, positioning at time..."
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {mutation.error && (
          <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
            {(mutation.error as any).message}
          </div>
        )}

        {/* Submit — Tap 3 */}
        <Button size="lg" variant="clinical" className="w-full"
          disabled={!type || !severity || mutation.isPending}
          onClick={() => mutation.mutate({
            patientId, admissionId,
            incontinenceType: type, severity,
            containment: containment || undefined,
            notes: notes || undefined,
          })}>
          {mutation.isPending ? 'Logging...' : `Log ${type || '—'} incontinence (${severity || '—'})`}
        </Button>
      </CardContent>
    </Card>
  );
}
