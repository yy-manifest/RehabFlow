/**
 * Login Page — Email/password + MFA verification
 *
 * Flow:
 * 1. Email + password → validate
 * 2. If MFA enabled → TOTP code entry
 * 3. If MFA not set up → redirect to MFA setup
 * 4. Full session token issued after MFA
 */
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

export default function LoginPage() {
  const router = useRouter();
  const { login, verifyMfa } = useAuth();

  const [step, setStep] = useState<'credentials' | 'mfa' | 'mfa-setup'>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [preMfaToken, setPreMfaToken] = useState('');
  const [setupUserId, setSetupUserId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await login(email, password);

      if (result.step === 'mfa') {
        setPreMfaToken(result.preMfaToken);
        setStep('mfa');
      } else if (result.step === 'mfa-setup') {
        setSetupUserId(result.userId);
        router.push(`/mfa-setup?userId=${result.userId}`);
      } else {
        router.push('/');
      }
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await verifyMfa({ preMfaToken, totpCode });
      router.push('/');
    } catch (err: any) {
      setError(err.message || 'Invalid verification code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 to-brand-100 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mb-2 text-4xl">🏥</div>
          <CardTitle className="text-2xl">RehabFlow</CardTitle>
          <p className="text-sm text-gray-500">SCI Rehabilitation Platform</p>
        </CardHeader>

        <CardContent>
          {step === 'credentials' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nurse@center.rehabflow.app"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                />
              </div>

              {error && (
                <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign In'}
              </Button>

              <p className="text-center text-xs text-gray-400">
                MFA is required for all clinical roles
              </p>
            </form>
          )}

          {step === 'mfa' && (
            <form onSubmit={handleMfaVerify} className="space-y-4">
              <div className="text-center mb-4">
                <div className="text-3xl mb-2">🔐</div>
                <p className="text-sm text-gray-600">
                  Enter the 6-digit code from your authenticator app
                </p>
              </div>

              <div>
                <Input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  required
                  autoFocus
                  className="text-center text-2xl tracking-[0.5em] font-mono"
                />
              </div>

              {error && (
                <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={loading || totpCode.length !== 6}>
                {loading ? 'Verifying...' : 'Verify Code'}
              </Button>

              <button
                type="button"
                onClick={() => { setStep('credentials'); setError(''); }}
                className="w-full text-sm text-gray-500 hover:text-gray-700"
              >
                ← Back to sign in
              </button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
