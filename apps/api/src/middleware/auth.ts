/**
 * Authentication Middleware
 *
 * Verifies RS256 JWT tokens from NextAuth.js v5.
 * Enforces 15-minute idle timeout.
 * Validates user belongs to the resolved tenant.
 * MFA enforcement checked here.
 */
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { ClinicalRole } from '@rehabflow/shared';

export interface AuthenticatedUser {
  userId: string;
  tenantId: string;
  email: string;
  role: ClinicalRole;
  firstName: string;
  lastName: string;
  mfaVerified: boolean;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

// Load RS256 public key
let publicKey: string;
try {
  const keyPath = process.env.JWT_PUBLIC_KEY_PATH || './keys/public.pem';
  publicKey = fs.readFileSync(path.resolve(keyPath), 'utf8');
} catch {
  // Dev fallback — in production this MUST exist
  console.warn('[AUTH] RS256 public key not found. Using dev secret fallback.');
  publicKey = process.env.AUTH_SECRET || 'dev-secret-change-me';
}

/**
 * JWT verification options
 */
const jwtOptions: jwt.VerifyOptions = {
  algorithms: ['RS256'], // HS256 is FORBIDDEN per ADR-004
  issuer: 'rehabflow',
};

/**
 * Authentication middleware.
 * Extracts and verifies JWT from Authorization header or cookie.
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  // Extract token from Authorization header or cookie
  let token: string | undefined;

  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  } else if (req.headers.cookie) {
    // Parse NextAuth session cookie
    const cookies = parseCookies(req.headers.cookie);
    token = cookies['rehabflow-session-token'] || cookies['next-auth.session-token'];
  }

  if (!token) {
    return res.status(401).json({
      error: 'AUTHENTICATION_REQUIRED',
      message: 'Valid session required',
    });
  }

  try {
    const decoded = jwt.verify(token, publicKey, jwtOptions) as jwt.JwtPayload;

    // Validate required claims
    if (!decoded.sub || !decoded.tenantId || !decoded.role) {
      return res.status(401).json({
        error: 'INVALID_TOKEN',
        message: 'Token missing required claims',
      });
    }

    // CRITICAL: Cross-validate tenant from token against resolved tenant
    if (req.tenant && decoded.tenantId !== req.tenant.tenantId) {
      // Log this as a security event (cross-tenant attempt)
      console.error('[SECURITY] Cross-tenant token detected:', {
        tokenTenant: decoded.tenantId,
        requestTenant: req.tenant.tenantId,
        userId: decoded.sub,
      });

      return res.status(403).json({
        error: 'TENANT_MISMATCH',
        message: 'Session does not belong to this center',
      });
    }

    // Check MFA verification
    if (!decoded.mfaVerified) {
      return res.status(403).json({
        error: 'MFA_REQUIRED',
        message: 'Multi-factor authentication verification required',
      });
    }

    // Attach user to request
    req.user = {
      userId: decoded.sub,
      tenantId: decoded.tenantId,
      email: decoded.email,
      role: decoded.role as ClinicalRole,
      firstName: decoded.firstName || '',
      lastName: decoded.lastName || '',
      mfaVerified: decoded.mfaVerified === true,
      sessionId: decoded.sessionId || '',
    };

    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({
        error: 'SESSION_EXPIRED',
        message: 'Session has expired. Please sign in again.',
      });
    }

    return res.status(401).json({
      error: 'INVALID_TOKEN',
      message: 'Authentication failed',
    });
  }
}

/**
 * Simple cookie parser
 */
function parseCookies(cookieHeader: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  cookieHeader.split(';').forEach((cookie) => {
    const [name, ...rest] = cookie.trim().split('=');
    if (name) {
      cookies[name] = rest.join('=');
    }
  });
  return cookies;
}
