'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function MedicationsPage() {
  const { data } = useQuery({
    queryKey: ['medications', 'due'],
    queryFn: () => api.medications.due(),
    refetchInterval: 30000,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Medication Administration</h1>
        <p className="text-sm text-gray-500">Schedule-centric view — what is due NOW</p>
      </div>

      {!data?.dueMedications?.length ? (
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            ✅ No medications currently due
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {data.dueMedications.map((med: any) => (
            <Card key={med.instance_id}>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-semibold">{med.medication_name} — {med.dose}</p>
                  <p className="text-sm text-gray-600">
                    {med.first_name} {med.last_name} • Room {med.room_name} • {med.route}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="clinical">✅ Given</Button>
                  <Button size="sm" variant="outline">⏸ Held</Button>
                  <Button size="sm" variant="outline">❌ Refused</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
