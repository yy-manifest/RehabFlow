/**
 * Nutrition Log Form — Meal intake documentation
 *
 * Operational meal-slot model (not abstract unit-based).
 * Quick-pick: meal slot + percentage consumed + route.
 * Pattern detection: consecutive poor meals trigger alerts.
 * SCI relevance: malnutrition risk, bowel management support.
 */
'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface Props {
  patientId: string;
  admissionId: string;
  onSuccess?: (result: any) => void;
}

export function NutritionForm({ patientId, admissionId, onSuccess }: Props) {
  const queryClient = useQueryClient();
  const [mealSlot, setMealSlot] = useState('');
  const [percentage, setPercentage] = useState<number | null>(null);
  const [route, setRoute] = useState('oral');
  const [supplements, setSupplements] = useState('');
  const [dietaryNotes, setDietaryNotes] = useState('');

  // Get daily nutrition summary
  const { data: dailyData } = useQuery({
    queryKey: ['nutrition-daily', patientId],
    queryFn: () => api.logs.nutritionDaily(patientId),
    refetchInterval: 60000,
  });

  const mutation = useMutation({
    mutationFn: (data: any) => api.logs.nutrition(data),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ['nutrition-daily', patientId] });
      queryClient.invalidateQueries({ queryKey: ['timeline', patientId] });
      onSuccess?.(r);
      setMealSlot('');
      setPercentage(null);
      setSupplements('');
      setDietaryNotes('');
    },
  });

  // Auto-suggest current meal slot based on time
  const currentHour = new Date().getHours();
  const suggestedSlot =
    currentHour >= 6 && currentHour < 10 ? 'breakfast' :
    currentHour >= 11 && currentHour < 14 ? 'lunch' :
    currentHour >= 17 && currentHour < 20 ? 'dinner' : 'snack';

  const mealSlots = [
    { value: 'breakfast', icon: '🌅', label: 'Breakfast', time: '7:00–9:00' },
    { value: 'lunch', icon: '☀️', label: 'Lunch', time: '12:00–13:30' },
    { value: 'dinner', icon: '🌙', label: 'Dinner', time: '18:00–19:30' },
    { value: 'snack', icon: '🍎', label: 'Snack', time: 'Any time' },
  ];

  const percentOptions = [0, 25, 50, 75, 100];

  const getPercentLabel = (pct: number): string => {
    if (pct === 0) return 'None';
    if (pct === 25) return 'Poor (<¼)';
    if (pct === 50) return 'Fair (~½)';
    if (pct === 75) return 'Good (~¾)';
    return 'Complete (all)';
  };

  const getPercentColor = (pct: number): string => {
    if (pct === 0) return 'border-red-300 bg-red-50 text-red-700';
    if (pct === 25) return 'border-orange-300 bg-orange-50 text-orange-700';
    if (pct === 50) return 'border-yellow-300 bg-yellow-50 text-yellow-700';
    if (pct === 75) return 'border-green-300 bg-green-50 text-green-700';
    return 'border-green-400 bg-green-100 text-green-800';
  };

  // Daily summary
  const mealsLogged = dailyData?.meals || [];
  const loggedSlots = mealsLogged.map((m: any) => m.meal_slot);
  const adequacy = dailyData?.adequacy;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span>🍽️ Nutrition / Meal Intake</span>
          {adequacy && (
            <Badge variant={
              adequacy === 'adequate' ? 'success' :
              adequacy === 'fair' ? 'medium' :
              adequacy === 'poor' ? 'high' : 'default'
            }>
              Today: {adequacy}
              {dailyData?.averageMainMealIntake !== null && ` (avg ${dailyData.averageMainMealIntake}%)`}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Today's meal tracker */}
        <div className="flex gap-2">
          {mealSlots.filter(s => s.value !== 'snack').map((slot) => {
            const logged = loggedSlots.includes(slot.value);
            const loggedMeal = mealsLogged.find((m: any) => m.meal_slot === slot.value);

            return (
              <div key={slot.value} className={`flex-1 rounded-lg border p-2 text-center text-xs ${
                logged ? 'bg-green-50 border-green-200' : 'bg-gray-50 border-gray-200'
              }`}>
                <span className="text-lg">{slot.icon}</span>
                <p className="font-medium mt-0.5">{slot.label}</p>
                {logged ? (
                  <p className="text-green-700 font-bold">{loggedMeal?.percentage_consumed}%</p>
                ) : (
                  <p className="text-gray-400">Not logged</p>
                )}
              </div>
            );
          })}
        </div>

        {/* Meal slot — Tap 1 */}
        <div>
          <label className="text-sm font-medium mb-2 block">Meal</label>
          <div className="grid grid-cols-4 gap-2">
            {mealSlots.map((slot) => (
              <button key={slot.value}
                onClick={() => setMealSlot(slot.value)}
                className={`tap-target flex flex-col items-center gap-0.5 rounded-xl border-2 p-3 transition-all ${
                  mealSlot === slot.value
                    ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                    : slot.value === suggestedSlot && !mealSlot
                      ? 'border-brand-200 bg-brand-50/50'
                      : 'border-gray-200 hover:border-gray-300'
                }`}>
                <span className="text-2xl">{slot.icon}</span>
                <span className="text-sm font-medium">{slot.label}</span>
                <span className="text-[10px] text-gray-400">{slot.time}</span>
                {slot.value === suggestedSlot && !mealSlot && (
                  <Badge variant="outline" className="text-[9px] mt-0.5">suggested</Badge>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Percentage consumed — Tap 2 */}
        <div>
          <label className="text-sm font-medium mb-2 block">Amount Consumed</label>
          <div className="grid grid-cols-5 gap-2">
            {percentOptions.map((pct) => (
              <button key={pct}
                onClick={() => setPercentage(pct)}
                className={`tap-target rounded-xl border-2 p-3 text-center transition-all ${
                  percentage === pct
                    ? `ring-2 ring-brand-500 ring-offset-1 ${getPercentColor(pct)}`
                    : 'border-gray-200 hover:border-gray-300'
                }`}>
                <p className="text-xl font-bold">{pct}%</p>
                <p className="text-[10px] mt-0.5">{getPercentLabel(pct)}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Route */}
        <div>
          <label className="text-sm font-medium mb-2 block">Route</label>
          <div className="flex gap-2">
            {[
              { value: 'oral', label: '🍽️ Oral' },
              { value: 'tube', label: '🔧 Tube Feeding' },
              { value: 'tpn', label: '💉 TPN' },
            ].map((r) => (
              <button key={r.value}
                onClick={() => setRoute(r.value)}
                className={`rounded-lg border px-3 py-2 text-sm ${
                  route === r.value ? 'border-brand-500 bg-brand-50' : 'border-gray-200'
                }`}>
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Supplements */}
        <div>
          <label className="text-sm font-medium mb-1 block">Supplements (optional)</label>
          <input
            className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
            value={supplements}
            placeholder="e.g. Ensure, protein shake, vitamin D..."
            onChange={(e) => setSupplements(e.target.value)}
          />
        </div>

        {/* Dietary notes */}
        <div>
          <label className="text-sm font-medium mb-1 block">Notes (optional)</label>
          <input
            className="flex h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
            value={dietaryNotes}
            placeholder="Appetite, nausea, dietary preferences, refusal reason..."
            onChange={(e) => setDietaryNotes(e.target.value)}
          />
        </div>

        {/* Zero intake warning */}
        {percentage === 0 && ['breakfast', 'lunch', 'dinner'].includes(mealSlot) && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            ⚠️ <strong>Zero intake for {mealSlot}</strong> — this will generate a nutrition alert.
            Please document the reason in notes.
          </div>
        )}

        {mutation.error && (
          <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
            {(mutation.error as any).message}
          </div>
        )}

        {/* Submit — Tap 3 */}
        <Button size="lg" variant="clinical" className="w-full"
          disabled={!mealSlot || percentage === null || mutation.isPending}
          onClick={() => mutation.mutate({
            patientId, admissionId,
            mealSlot, percentageConsumed: percentage,
            route,
            supplements: supplements || undefined,
            dietaryNotes: dietaryNotes || undefined,
          })}>
          {mutation.isPending
            ? 'Logging...'
            : `Log ${mealSlot || '—'}: ${percentage !== null ? percentage + '%' : '—'} consumed`}
        </Button>

        {mutation.data?.alerts?.length > 0 && (
          <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-3 text-center text-sm text-yellow-700">
            ⚠️ {mutation.data.alerts.length} nutrition alert(s) triggered
          </div>
        )}
      </CardContent>
    </Card>
  );
}
