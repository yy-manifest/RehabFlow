/**
 * Auth Routes — Login, MFA, Password Management
 * All inputs validated via Zod schemas.
 */
import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';
import { platformQuery } from '../db/pool';
import { validate } from '../middleware/validate';
import { AuditAction, SESSION_CONFIG, loginSchema, mfaSetupSchema, mfaVerifySchema } from '@rehabflow/shared';

export const authRoutes = Router();

let privateKey: string;
try {
  privateKey = fs.readFileSync(path.resolve(process.env.JWT_PRIVATE_KEY_PATH || './keys/private.pem'), 'utf8');
} catch { privateKey = process.env.AUTH_SECRET || 'dev-secret-change-me'; }

/**
 * POST /api/v1/auth/login
 */
authRoutes.post('/login', validate(loginSchema), async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    const tenantId = req.tenant?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required' });

    const { rows } = await platformQuery(
      `SELECT u.user_id, u.email, u.password_hash, u.first_name, u.last_name,
              u.is_active, u.mfa_enabled, u.mfa_secret, u.failed_login_count,
              u.locked_until, ur.role
       FROM users u
       JOIN user_roles ur ON u.user_id = ur.user_id AND u.tenant_id = ur.tenant_id
       WHERE u.email = $1 AND u.tenant_id = $2`,
      [email, tenantId]
    );

    if (rows.length === 0) return res.status(401).json({ error: 'Invalid credentials' });
    const user = rows[0];

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      return res.status(423).json({ error: 'ACCOUNT_LOCKED', lockedUntil: user.locked_until });
    }
    if (!user.is_active) return res.status(403).json({ error: 'Account is deactivated' });

    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) {
      await platformQuery(
        `UPDATE users SET failed_login_count = failed_login_count + 1,
          locked_until = CASE WHEN failed_login_count >= 4 THEN NOW() + INTERVAL '15 minutes' ELSE NULL END
         WHERE user_id = $1`, [user.user_id]
      );
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    await platformQuery(
      `UPDATE users SET failed_login_count = 0, locked_until = NULL, last_login_at = NOW() WHERE user_id = $1`,
      [user.user_id]
    );

    if (user.mfa_enabled) {
      const preMfaToken = jwt.sign(
        { sub: user.user_id, tenantId, email: user.email, role: user.role, mfaVerified: false, type: 'pre_mfa' },
        privateKey, { algorithm: 'RS256', expiresIn: '5m', issuer: 'rehabflow' }
      );
      return res.json({ requiresMfa: true, preMfaToken });
    }

    return res.json({ requiresMfaSetup: true, userId: user.user_id, message: 'MFA setup required' });
  } catch (error) {
    console.error('[AUTH] Login error:', error);
    return res.status(500).json({ error: 'Authentication failed' });
  }
});

/**
 * POST /api/v1/auth/mfa/setup
 */
authRoutes.post('/mfa/setup', validate(mfaSetupSchema), async (req: Request, res: Response) => {
  try {
    const { userId } = req.body;
    const tenantId = req.tenant?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required' });

    const secret = authenticator.generateSecret();
    const otpauth = authenticator.keyuri(userId, `RehabFlow:${req.tenant?.name || 'Center'}`, secret);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauth);

    await platformQuery(
      `UPDATE users SET mfa_secret = $1 WHERE user_id = $2 AND tenant_id = $3`,
      [secret, userId, tenantId]
    );

    return res.json({ qrCode: qrCodeDataUrl, secret });
  } catch (error) {
    console.error('[AUTH] MFA setup error:', error);
    return res.status(500).json({ error: 'MFA setup failed' });
  }
});

/**
 * POST /api/v1/auth/mfa/verify
 */
authRoutes.post('/mfa/verify', validate(mfaVerifySchema), async (req: Request, res: Response) => {
  try {
    const { preMfaToken, totpCode, isSetup, userId: setupUserId } = req.body;
    const tenantId = req.tenant?.tenantId;

    let userId: string, email: string, role: string;

    if (isSetup && setupUserId) {
      userId = setupUserId;
      const { rows } = await platformQuery(
        `SELECT u.email, ur.role FROM users u
         JOIN user_roles ur ON u.user_id = ur.user_id AND u.tenant_id = ur.tenant_id
         WHERE u.user_id = $1 AND u.tenant_id = $2`, [userId, tenantId]
      );
      if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
      email = rows[0].email; role = rows[0].role;
    } else if (preMfaToken) {
      const decoded = jwt.verify(preMfaToken, privateKey, { algorithms: ['RS256'], issuer: 'rehabflow' }) as jwt.JwtPayload;
      if (decoded.type !== 'pre_mfa') return res.status(400).json({ error: 'Invalid token type' });
      userId = decoded.sub!; email = decoded.email; role = decoded.role;
    } else {
      return res.status(400).json({ error: 'preMfaToken or setup context required' });
    }

    const { rows: users } = await platformQuery(
      `SELECT mfa_secret, first_name, last_name FROM users WHERE user_id = $1 AND tenant_id = $2`,
      [userId, tenantId]
    );
    if (users.length === 0 || !users[0].mfa_secret) return res.status(400).json({ error: 'MFA not configured' });

    const isValid = authenticator.verify({ token: totpCode, secret: users[0].mfa_secret });
    if (!isValid) return res.status(401).json({ error: 'Invalid verification code' });

    if (isSetup) {
      await platformQuery(`UPDATE users SET mfa_enabled = true WHERE user_id = $1 AND tenant_id = $2`, [userId, tenantId]);
    }

    const sessionId = require('crypto').randomUUID();
    const token = jwt.sign(
      { sub: userId, tenantId, email, role, firstName: users[0].first_name, lastName: users[0].last_name, mfaVerified: true, sessionId },
      privateKey, { algorithm: 'RS256', expiresIn: `${SESSION_CONFIG.IDLE_TIMEOUT_MINUTES}m`, issuer: 'rehabflow' }
    );

    return res.json({
      token,
      user: { userId, email, role, firstName: users[0].first_name, lastName: users[0].last_name, tenantId },
      expiresIn: SESSION_CONFIG.IDLE_TIMEOUT_MINUTES * 60,
    });
  } catch (error) {
    console.error('[AUTH] MFA verify error:', error);
    return res.status(500).json({ error: 'Verification failed' });
  }
});

authRoutes.post('/refresh', async (_req: Request, res: Response) => {
  return res.status(501).json({ message: 'Session refresh — pending' });
});

authRoutes.post('/logout', async (_req: Request, res: Response) => {
  return res.json({ message: 'Logged out successfully' });
});
