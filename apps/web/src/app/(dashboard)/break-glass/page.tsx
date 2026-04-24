/**
 * Break-Glass Emergency Access Page
 *
 * Provides time-bounded emergency elevated access when
 * normal RBAC blocks clinically necessary, time-critical actions.
 *
 * Initiators: Nurse Supervisor, On-call Physiatrist
 * Duration: 60 minutes max with auto-expiration
 * Fully audited. Never silent.
 *
 * Example: AD crisis at 2am, primary physiatrist unreachable.
 */
'use client';

import { useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ClinicalRole } from '@rehabflow/shared';

export default function BreakGlassPage() {
  const { user, hasRole } = useAuth();
  const [step, setStep] = useState<'info' | 'justify' | 'confirm' | 'active'>('info');
  const [justification, setJustification] = useState('');
  const [patientId, setPatientId] = useState('');
  const [error, setError] = useState('');

  // Only Nurse Supervisor and Physiatrist can initiate
  const canInitiate = hasRole(ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST);

  if (!canInitiate) {
    return (
      <div className="max-w-lg mx-auto mt-12">
        <Card>
          <CardContent className="py-12 text-center">
            <div className="text-4xl mb-4">🔒</div>
            <h2 className="text-xl font-bold text-gray-800 mb-2">Access Restricted</h2>
            <p className="text-gray-600">
              Break-glass emergency access can only be initiated by a <strong>Nurse Supervisor</strong> or <strong>Physiatrist</strong>.
            </p>
            <p className="text-sm text-gray-500 mt-4">
              If this is a clinical emergency, contact your Nurse Supervisor immediately.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <span className="text-3xl">🚨</span>
        <div>
          <h1 className="text-2xl font-bold text-red-800">Emergency Break-Glass Access</h1>
          <p className="text-sm text-gray-600">
            Time-bounded elevated access for clinical emergencies
          </p>
        </div>
      </div>

      {/* Warning banner */}
      <div className="rounded-lg bg-red-50 border-2 border-red-300 p-4">
        <h3 className="font-bold text-red-800 mb-2">⚠️ This action is fully audited</h3>
        <ul className="text-sm text-red-700 space-y-1">
          <li>• Medical Director, Privacy Officer, and Security Officer will be notified</li>
          <li>• All actions during break-glass are logged with elevated audit detail</li>
          <li>• Access expires automatically after <strong>60 minutes</strong></li>
          <li>• Mandatory post-incident review within 72 hours</li>
          <li>• Misuse will be classified as a security incident</li>
        </ul>
      </div>

      {step === 'info' && (
        <Card>
          <CardHeader>
            <CardTitle>When to Use Break-Glass Access</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-yellow-50 border border-yellow-200 p-4 text-sm">
              <p className="font-medium text-yellow-800 mb-2">Appropriate scenarios:</p>
              <ul className="text-yellow-700 space-y-1">
                <li>• Autonomic Dysreflexia crisis — need immediate access to locked medication protocols</li>
                <li>• Primary Physiatrist unreachable and urgent care plan modification needed</li>
                <li>• Critical patient deterioration requiring immediate treatment authority</li>
              </ul>
            </div>

            <div className="rounded-lg bg-gray-50 border border-gray-200 p-4 text-sm">
              <p className="font-medium text-gray-800 mb-2">NOT appropriate for:</p>
              <ul className="text-gray-600 space-y-1">
                <li>• Convenience or workflow shortcuts</li>
                <li>• Bypassing normal approval processes when not time-critical</li>
                <li>• Accessing records outside your care scope</li>
              </ul>
            </div>

            <Button size="lg" variant="destructive" className="w-full" onClick={() => setStep('justify')}>
              I understand — proceed to justification
            </Button>
          </CardContent>
        </Card>
      )}

      {step === 'justify' && (
        <Card>
          <CardHeader>
            <CardTitle>Clinical Justification Required</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Patient (scope of access) *</label>
              <Input value={patientId} placeholder="Patient name or ID"
                onChange={(e) => setPatientId(e.target.value)} />
              <p className="text-xs text-gray-500 mt-1">Break-glass is scoped to a specific patient</p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Clinical Justification *</label>
              <textarea
                className="flex w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm min-h-[120px]"
                value={justification}
                placeholder="Describe the clinical emergency requiring elevated access. Be specific about:&#10;• What is happening to the patient&#10;• Why normal RBAC blocks the needed action&#10;• What actions you need to perform"
                onChange={(e) => setJustification(e.target.value)}
              />
              <p className="text-xs text-gray-500 mt-1">
                Minimum 20 characters. This becomes part of the immutable audit record.
              </p>
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setStep('info')}>← Back</Button>
              <Button variant="destructive" className="flex-1"
                disabled={!patientId || justification.length < 20}
                onClick={() => setStep('confirm')}>
                Submit Justification
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'confirm' && (
        <Card className="border-red-300">
          <CardHeader>
            <CardTitle className="text-red-800">⚠️ Confirm Break-Glass Activation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-gray-50 p-4 text-sm space-y-2">
              <p><strong>Initiator:</strong> {user?.firstName} {user?.lastName} ({user?.role})</p>
              <p><strong>Patient scope:</strong> {patientId}</p>
              <p><strong>Justification:</strong> {justification}</p>
              <p><strong>Duration:</strong> 60 minutes (auto-expires)</p>
            </div>

            <div className="rounded-lg bg-red-100 border-2 border-red-400 p-4 text-center">
              <p className="text-red-800 font-bold text-lg mb-2">
                Step-Up Authentication Required
              </p>
              <p className="text-sm text-red-700">
                You will be asked to re-enter your MFA code to confirm this action
              </p>
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setStep('justify')}>← Back</Button>
              <Button variant="destructive" size="lg" className="flex-1"
                onClick={() => {
                  // TODO: Step-up MFA + API call to activate break-glass
                  setStep('active');
                }}>
                🚨 ACTIVATE BREAK-GLASS ACCESS
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 'active' && (
        <Card className="border-red-400 bg-red-50">
          <CardContent className="py-8 text-center space-y-4">
            <div className="text-5xl">🟡</div>
            <h2 className="text-2xl font-bold text-red-800">Break-Glass Access Active</h2>
            <Badge variant="critical" className="text-lg px-4 py-2">
              Expires in 60:00
            </Badge>
            <p className="text-sm text-red-700">
              You have temporary elevated access for the specified patient.
              All actions are being logged with enhanced audit detail.
            </p>
            <div className="pt-4">
              <Button variant="outline" onClick={() => {
                // TODO: API call to revoke
                setStep('info');
              }}>
                Revoke Access Early
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
