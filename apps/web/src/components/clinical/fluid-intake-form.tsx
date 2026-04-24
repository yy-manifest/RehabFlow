/**
 * Fluid Intake Log Form — Hydration tracking
 *
 * Quick-pick: fluid type + volume
 * Running total: shows 24h intake with target bar
 * SCI relevance: UTI prevention, bowel management, dehydration risk
 */
'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface Props {
  patientId: string;
  admissionId: string;
  onSuccess?: (result: any) => void;
}

export function FluidIntakeForm({ patientId, admissionId, onSuccess }: Props) {
  const queryClient = useQueryClient();
  const [fluidType, setFluidType] = useState('');
  const [volume, setVolume] = useState('');
  const [route, setRoute] = useState('oral');
  const [notes, setNotes] = useState('');

  // Get current daily summary
  const { data: summaryData } = useQuery({
    queryKey: ['fluid-summary', patientId],
    queryFn: () => api.logs.fluidSummary(patientId),
    refetchInterval: 60000,
  });

  const mutation = useMutation({
    mutationFn: (data: any) => api.logs.fluidIntake(data),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['fluid-summary', patientId] });
      queryClient.invalidateQueries({ queryKey: ['timeline', patientId] });
      onSuccess?.(r);
      setFluidType('');
      setVolume('');
      setNotes('');
    },
  });

  const fluidTypes = [
    { value: 'water', icon: '💧', label: 'Water' },
    { value: 'juice', icon: '🧃', label: 'Juice' },
    { value: 'tea', icon: '🍵', label: 'Tea/Coffee' },
    { value: 'milk', icon: '🥛', label: 'Milk' },
    { value: 'soup', icon: '🍲', label: 'Soup/Broth' },
    { value: 'oral_supplement', icon: '🧪', label: 'Oral Supplement' },
    { value: 'iv_fluid', icon: '💉', label: 'IV Fluid' },
    { value: 'tube_feeding', icon: '🔧', label: 'Tube Feeding' },
  ];

  const quickVolumes: Record<string, number[]> = {
    water: [100, 150, 200, 250, 300, 500],
    juice: [100, 150, 200, 250],
    tea: [150, 200, 250],
    milk: [100, 150, 200, 250],
    soup: [150, 200, 250, 300],
    oral_supplement: [125, 200, 250],
    iv_fluid: [250, 500, 1000],
    tube_feeding: [200, 250, 300, 500],
  };

  const currentVolumes = fluidType ? (quickVolumes[fluidType] || [100, 200, 300]) : [];

  // Daily target progress
  const totalMl = summaryData?.totalMl || 0;
  const targetMl = summaryData?.targetMl || 2000;
  const progressPercent = Math.min(100, Math.round((totalMl / targetMl) * 100));
  const progressColor = progressPercent >= 75 ? 'bg-green-500' : progressPercent >= 50 ? 'bg-yellow-500' : 'bg-red-500';

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>💧 Fluid Intake</span>
          {summaryData && (
            <Badge variant={progressPercent >= 75 ? 'success' : progressPercent >= 50 ? 'medium' : 'high'}>
              {totalMl}mL / {targetMl}mL ({progressPercent}%)
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Progress bar */}
        {summaryData && (
          <div>
            <div className="h-3 w-full rounded-full bg-gray-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${progressColor}`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-xs text-gray-500">{summaryData.entries} entries today</span>
              <span className="text-xs text-gray-500">
                Oral: {summaryData.oralMl}mL | IV: {summaryData.ivMl}mL
              </span>
            </div>
          </div>
        )}

        {/* Fluid type — Tap 1 */}
        <div>
          <label className="text-sm font-medium mb-2 block">Fluid Type</label>
          <div className="grid grid-cols-4 gap-2">
            {fluidTypes.map((ft) => (
              <button key={ft.value}
                onClick={() => {
                  setFluidType(ft.value);
                  setRoute(ft.value === 'iv_fluid' ? 'iv' : ft.value === 'tube_feeding' ? 'tube' : 'oral');
                }}
                className={`tap-target flex flex-col items-center gap-0.5 rounded-lg border-2 p-2 transition-all ${
                  fluidType === ft.value
                    ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                    : 'border-gray-200 hover:border-gray-300'
                }`}>
                <span className="text-xl">{ft.icon}</span>
                <span className="text-[10px] font-medium text-center leading-tight">{ft.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Volume — Tap 2 */}
        {fluidType && (
          <div>
            <label className="text-sm font-medium mb-2 block">Volume (mL)</label>
            <div className="flex flex-wrap gap-2">
              {currentVolumes.map((v) => (
                <button key={v}
                  onClick={() => setVolume(v.toString())}
                  className={`tap-target rounded-lg border-2 px-4 py-3 text-lg font-bold transition-colors ${
                    volume === v.toString()
                      ? 'border-brand-500 bg-brand-50 text-brand-700'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}>
                  {v}
                </button>
              ))}
              <Input
                type="number"
                placeholder="Other"
                value={currentVolumes.includes(parseInt(volume)) ? '' : volume}
                onChange={(e) => setVolume(e.target.value)}
                className="w-24"
              />
            </div>
          </div>
        )}

        {/* Route (auto-set but editable) */}
        {fluidType && (
          <div>
            <label className="text-sm font-medium mb-2 block">Route</label>
            <div className="flex gap-2">
              {['oral', 'iv', 'tube'].map((r) => (
                <button key={r}
                  onClick={() => setRoute(r)}
                  className={`rounded-lg border px-3 py-2 text-sm capitalize ${
                    route === r ? 'border-brand-500 bg-brand-50' : 'border-gray-200'
                  }`}>
                  {r === 'iv' ? 'IV' : r === 'tube' ? 'Tube' : 'Oral'}
                </button>
              ))}
            </div>
          </div>
        )}

        {mutation.error && (
          <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
            {(mutation.error as any).message}
          </div>
        )}

        {/* Submit — Tap 3 */}
        <Button size="lg" variant="clinical" className="w-full"
          disabled={!fluidType || !volume || mutation.isPending}
          onClick={() => mutation.mutate({
            patientId, admissionId,
            fluidType, volumeMl: parseInt(volume),
            route, notes: notes || undefined,
          })}>
          {mutation.isPending
            ? 'Logging...'
            : `Log ${volume || '—'}mL ${fluidType ? fluidTypes.find(f => f.value === fluidType)?.label : '—'}`}
        </Button>

        {mutation.data && (
          <div className="rounded-lg bg-green-50 border border-green-200 p-3 text-center text-green-700 text-sm">
            ✅ Logged — Daily total: <strong>{mutation.data.total24hMl}mL</strong>
            {mutation.data.alerts?.length ? ` (⚠️ ${mutation.data.alerts.length} alert)` : ''}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
