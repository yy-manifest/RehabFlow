/**
 * MFA Setup Page — TOTP authenticator enrollment
 *
 * All clinical roles MUST complete MFA setup before accessing the platform.
 * Shows QR code for Google Authenticator / Authy / etc.
 */
'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

export default function MfaSetupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { verifyMfa } = useAuth();

  const userId = searchParams.get('userId') || '';
  const [qrCode, setQrCode] = useState('');
  const [secret, setSecret] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<'qr' | 'verify'>('qr');

  useEffect(() => {
    if (!userId) {
      router.push('/login');
      return;
    }

    // Request MFA setup
    api.auth.mfaSetup(userId).then((result) => {
      setQrCode(result.qrCode);
      setSecret(result.secret);
    }).catch((err) => {
      setError(err.message || 'Failed to initialize MFA setup');
    });
  }, [userId, router]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await verifyMfa({
        totpCode,
        isSetup: true,
        userId,
      });
      router.push('/');
    } catch (err: any) {
      setError(err.message || 'Invalid code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 to-brand-100 p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <div className="mb-2 text-4xl">🔐</div>
          <CardTitle className="text-2xl">Set Up Two-Factor Authentication</CardTitle>
          <p className="text-sm text-gray-500 mt-2">
            MFA is required for all clinical roles to protect patient data
          </p>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Step 1: Scan QR code */}
          <div className="space-y-4">
            <div className="rounded-lg bg-blue-50 border border-blue-200 p-4">
              <h3 className="font-medium text-blue-800 mb-2">Step 1: Install an authenticator app</h3>
              <p className="text-sm text-blue-700">
                Download <strong>Google Authenticator</strong>, <strong>Authy</strong>, or <strong>Microsoft Authenticator</strong> on your phone.
              </p>
            </div>

            <div className="rounded-lg bg-blue-50 border border-blue-200 p-4">
              <h3 className="font-medium text-blue-800 mb-2">Step 2: Scan this QR code</h3>
              {qrCode ? (
                <div className="flex flex-col items-center gap-4">
                  <img
                    src={qrCode}
                    alt="MFA QR Code"
                    className="w-48 h-48 rounded-lg border-2 border-white shadow-md"
                  />
                  <details className="w-full">
                    <summary className="cursor-pointer text-xs text-blue-600">
                      Can't scan? Enter code manually
                    </summary>
                    <div className="mt-2 rounded-md bg-white p-3 text-center">
                      <code className="text-sm font-mono break-all select-all">{secret}</code>
                    </div>
                  </details>
                </div>
              ) : (
                <div className="flex items-center justify-center h-48">
                  <p className="text-gray-500">Loading QR code...</p>
                </div>
              )}
            </div>

            <div className="rounded-lg bg-blue-50 border border-blue-200 p-4">
              <h3 className="font-medium text-blue-800 mb-2">Step 3: Enter the 6-digit code</h3>
              <form onSubmit={handleVerify} className="space-y-3">
                <Input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  required
                  className="text-center text-2xl tracking-[0.5em] font-mono"
                />

                {error && (
                  <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  disabled={loading || totpCode.length !== 6}
                >
                  {loading ? 'Verifying...' : 'Verify & Complete Setup'}
                </Button>
              </form>
            </div>
          </div>

          <div className="text-center">
            <button
              onClick={() => router.push('/login')}
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              ← Back to sign in
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
