'use client';

import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function AdmissionsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Admissions</h1>
        <Button>+ New Admission</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Admission Workflow</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-yellow-100 flex items-center justify-center text-yellow-700 font-bold">1</div>
              <span>Intake (Reception)</span>
            </div>
            <span className="text-gray-300">→</span>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold">2</div>
              <span>Clinical Config (Nurse)</span>
            </div>
            <span className="text-gray-300">→</span>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-green-100 flex items-center justify-center text-green-700 font-bold">3</div>
              <span>Activate Care (Physiatrist)</span>
            </div>
          </div>

          <p className="text-sm text-gray-500">
            Select a patient to begin the admission process. The care engine activates only when a Physiatrist approves the configuration.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
