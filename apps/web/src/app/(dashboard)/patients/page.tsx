/**
 * Patient List — Search, filter, view patients
 */
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { getAdmissionStatusColor } from '@/lib/utils';

export default function PatientsPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['patients', search, page],
    queryFn: () => api.patients.list({ search: search || undefined, page, limit: 20 }),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Patients</h1>
        <Link href="/admissions">
          <Button>+ New Admission</Button>
        </Link>
      </div>

      {/* Search */}
      <div className="flex gap-4">
        <Input
          placeholder="Search by name or MRN..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="max-w-md"
        />
      </div>

      {/* Patient list */}
      {isLoading ? (
        <p className="text-gray-500">Loading patients...</p>
      ) : (
        <div className="space-y-2">
          {data?.patients?.map((patient: any) => (
            <Link key={patient.patient_id} href={`/patients/${patient.patient_id}`}>
              <Card className="hover:border-brand-300 transition-colors cursor-pointer">
                <CardContent className="flex items-center justify-between p-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-brand-700 font-bold">
                      {patient.first_name[0]}{patient.last_name[0]}
                    </div>
                    <div>
                      <p className="font-medium">
                        {patient.last_name}, {patient.first_name}
                      </p>
                      <p className="text-sm text-gray-500">
                        {patient.mrn ? `MRN: ${patient.mrn}` : 'No MRN'} •
                        DOB: {new Date(patient.date_of_birth).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {patient.room_name && (
                      <span className="text-sm text-gray-600">Room {patient.room_name}</span>
                    )}
                    {patient.admission_status && (
                      <Badge className={getAdmissionStatusColor(patient.admission_status)}>
                        {patient.admission_status.replace('_', ' ')}
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}

          {data?.patients?.length === 0 && (
            <div className="text-center py-12 text-gray-500">
              <p className="text-lg">No patients found</p>
              <p className="text-sm">Try a different search or create a new admission</p>
            </div>
          )}

          {/* Pagination */}
          {data && data.total > data.limit && (
            <div className="flex justify-center gap-2 pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span className="flex items-center text-sm text-gray-600">
                Page {page} of {Math.ceil(data.total / data.limit)}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page * data.limit >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
