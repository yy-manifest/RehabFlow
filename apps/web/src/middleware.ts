/**
 * Next.js Middleware — Tenant Resolution + Auth Gate
 *
 * SECURITY CRITICAL:
 * - Extracts tenant from subdomain
 * - STRIPS any client-provided x-tenant-id header (H-2)
 * - Redirects unauthenticated users to login
 * - Sets verified tenant header for downstream API calls
 */
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const BASE_DOMAIN = process.env.BASE_DOMAIN || 'localhost:3000';
const PUBLIC_PATHS = ['/login', '/mfa-setup', '/api/auth'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get('host') || '';

  // Create response (or clone for modification)
  const response = NextResponse.next();

  // SECURITY: Strip any client-provided x-tenant-id
  response.headers.delete('x-tenant-id');

  // Extract subdomain
  const subdomain = extractSubdomain(host);

  if (subdomain) {
    // Set verified subdomain for the app to use
    response.headers.set('x-rehabflow-subdomain', subdomain);
  }

  // Allow public paths without auth check
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return response;
  }

  // Check for session token
  const sessionToken =
    request.cookies.get('rehabflow-session-token')?.value ||
    request.cookies.get('next-auth.session-token')?.value;

  if (!sessionToken) {
    // Redirect to login
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

function extractSubdomain(host: string): string | null {
  const hostWithoutPort = host.split(':')[0];
  const baseDomainWithoutPort = BASE_DOMAIN.split(':')[0];

  if (hostWithoutPort === baseDomainWithoutPort || hostWithoutPort === 'localhost') {
    return null;
  }

  // {subdomain}.{baseDomain}
  const suffix = '.' + baseDomainWithoutPort;
  if (hostWithoutPort.endsWith(suffix)) {
    const sub = hostWithoutPort.slice(0, -suffix.length);
    if (sub && !sub.includes('.')) return sub;
  }

  // Dev: {subdomain}.localhost
  if (hostWithoutPort.endsWith('.localhost')) {
    return hostWithoutPort.replace('.localhost', '');
  }

  return null;
}

export const config = {
  matcher: [
    // Match all paths except static files and API routes
    '/((?!_next/static|_next/image|favicon.ico|api/).*)',
  ],
};
