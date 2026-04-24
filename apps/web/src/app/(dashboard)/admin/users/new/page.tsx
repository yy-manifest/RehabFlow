/**
 * Create User — Admin invites a new clinical staff member
 *
 * Admin assigns one of 6 immutable roles.
 * Admin is NOT a clinical superuser — they manage users and settings only.
 */
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { ClinicalRole } from '@rehabflow/shared';

export default function NewUserPage() {
  const router = useRouter();

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    role: '' as string,
  });

  const createMutation = useMutation({
    mutationFn: () => api.admin.createUser(form),
    onSuccess: () => router.push('/admin'),
  });

  const roles = [
    { value: ClinicalRole.PHYSIATRIST, label: 'Physiatrist', desc: 'Ultimate treatment authority — approves programs, discharge', icon: '👨‍⚕️' },
    { value: ClinicalRole.PHYSIOTHERAPIST, label: 'Physiotherapist', desc: 'Executes therapy programs — cannot activate without approval', icon: '🏋️' },
    { value: ClinicalRole.NURSE, label: 'Nurse', desc: 'High-frequency bedside care, medication administration', icon: '👩‍⚕️' },
    { value: ClinicalRole.NURSE_SUPERVISOR, label: 'Nurse Supervisor', desc: 'Shift oversight, escalation point, task reassignment', icon: '👩‍💼' },
    { value: ClinicalRole.RECEPTION, label: 'Reception', desc: 'Admissions, scheduling — no access to sensitive clinical logs', icon: '🏢' },
    { value: ClinicalRole.ADMIN, label: 'Admin', desc: 'System configuration only — cannot access patient clinical data', icon: '⚙️' },
  ];

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Create New User</h1>

      <Card>
        <CardContent className="pt-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">First Name *</label>
              <Input required value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Last Name *</label>
              <Input required value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Email *</label>
            <Input type="email" required value={form.email}
              placeholder="user@center.rehabflow.app"
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Initial Password *</label>
            <Input type="password" required value={form.password}
              placeholder="Minimum 12 characters"
              onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <p className="text-xs text-gray-500 mt-1">
              User will be required to set up MFA on first login.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Phone</label>
            <Input value={form.phone} placeholder="+20-xxx-xxx-xxxx"
              onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>

          {/* Role selection */}
          <div>
            <label className="block text-sm font-medium mb-2">Clinical Role *</label>
            <div className="space-y-2">
              {roles.map((role) => (
                <button
                  key={role.value}
                  onClick={() => setForm({ ...form, role: role.value })}
                  className={`w-full text-left rounded-lg border-2 p-4 transition-all ${
                    form.role === role.value
                      ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{role.icon}</span>
                    <div>
                      <p className="font-bold">{role.label}</p>
                      <p className="text-xs text-gray-500">{role.desc}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Role authority notice */}
          {form.role === ClinicalRole.ADMIN && (
            <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-4 text-sm text-yellow-700">
              <strong>Admin Role:</strong> This role provides system configuration access only.
              Admin users cannot view, create, or modify patient clinical records.
            </div>
          )}

          {form.role === ClinicalRole.RECEPTION && (
            <div className="rounded-lg bg-blue-50 border border-blue-200 p-4 text-sm text-blue-700">
              <strong>Reception Role:</strong> This role handles admissions and scheduling.
              Reception users cannot access catheterization, bowel, medication, ADL, or vital signs logs.
            </div>
          )}

          {createMutation.error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
              {(createMutation.error as any).message}
            </div>
          )}

          <div className="flex gap-3">
            <Button variant="outline" onClick={() => router.push('/admin')}>Cancel</Button>
            <Button className="flex-1"
              disabled={
                !form.firstName || !form.lastName || !form.email ||
                !form.password || !form.role || form.password.length < 12 ||
                createMutation.isPending
              }
              onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Creating...' : 'Create User'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
