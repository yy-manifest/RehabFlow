'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function RoomsPage() {
  const { data } = useQuery({ queryKey: ['rooms'], queryFn: () => api.rooms.list() });

  const statusColors: Record<string, string> = {
    available: 'bg-green-100 text-green-800',
    occupied: 'bg-blue-100 text-blue-800',
    maintenance: 'bg-yellow-100 text-yellow-800',
    inactive: 'bg-gray-100 text-gray-500',
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Room Management</h1>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {data?.rooms?.map((room: any) => (
          <Card key={room.room_id} className={room.status === 'occupied' ? 'border-blue-200' : ''}>
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold mb-1">🛏️ {room.room_name}</p>
              <Badge className={statusColors[room.status] || ''}>
                {room.status}
              </Badge>
              {room.patient_name && (
                <p className="text-sm text-gray-600 mt-2">{room.patient_name}</p>
              )}
              {room.floor && <p className="text-xs text-gray-400">Floor {room.floor} • {room.ward}</p>}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
