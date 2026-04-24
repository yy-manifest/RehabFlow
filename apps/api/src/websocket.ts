/**
 * WebSocket Server — Real-time in-app notifications
 *
 * Authenticated, tenant-scoped WebSocket connections.
 * Used for: alert toasts, task updates, care-due reminders.
 * No PHI in WebSocket messages — IDs and metadata only.
 */
import { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';

interface AuthenticatedSocket extends WebSocket {
  userId: string;
  tenantId: string;
  role: string;
  isAlive: boolean;
}

// Connected clients indexed by tenant → userId
const clients = new Map<string, Map<string, AuthenticatedSocket>>();

let publicKey: string;
try {
  publicKey = fs.readFileSync(
    path.resolve(process.env.JWT_PUBLIC_KEY_PATH || './keys/public.pem'),
    'utf8'
  );
} catch {
  publicKey = process.env.AUTH_SECRET || 'dev-secret-change-me';
}

/**
 * Initialize WebSocket server on the HTTP server.
 */
export function setupWebSocket(server: HttpServer) {
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    verifyClient: (info, callback) => {
      // Extract token from query string
      const url = new URL(info.req.url || '', `http://${info.req.headers.host}`);
      const token = url.searchParams.get('token');

      if (!token) {
        callback(false, 401, 'Authentication required');
        return;
      }

      try {
        const decoded = jwt.verify(token, publicKey, {
          algorithms: ['RS256'],
          issuer: 'rehabflow',
        }) as jwt.JwtPayload;

        if (!decoded.sub || !decoded.tenantId || !decoded.mfaVerified) {
          callback(false, 403, 'Invalid session');
          return;
        }

        // Attach auth info to the request for use in connection handler
        (info.req as any)._wsAuth = {
          userId: decoded.sub,
          tenantId: decoded.tenantId,
          role: decoded.role,
        };

        callback(true);
      } catch {
        callback(false, 401, 'Invalid token');
      }
    },
  });

  wss.on('connection', (ws: WebSocket, req) => {
    const auth = (req as any)._wsAuth;
    const socket = ws as AuthenticatedSocket;
    socket.userId = auth.userId;
    socket.tenantId = auth.tenantId;
    socket.role = auth.role;
    socket.isAlive = true;

    // Register in tenant map
    if (!clients.has(auth.tenantId)) {
      clients.set(auth.tenantId, new Map());
    }
    clients.get(auth.tenantId)!.set(auth.userId, socket);

    console.log(`[WS] Connected: ${auth.userId} (${auth.role}) @ tenant ${auth.tenantId}`);

    // Heartbeat
    socket.on('pong', () => {
      socket.isAlive = true;
    });

    socket.on('close', () => {
      const tenantClients = clients.get(auth.tenantId);
      if (tenantClients) {
        tenantClients.delete(auth.userId);
        if (tenantClients.size === 0) {
          clients.delete(auth.tenantId);
        }
      }
      console.log(`[WS] Disconnected: ${auth.userId}`);
    });

    // Send welcome message
    socket.send(JSON.stringify({
      type: 'connected',
      timestamp: new Date().toISOString(),
    }));
  });

  // Heartbeat interval — disconnect stale connections
  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws) => {
      const socket = ws as AuthenticatedSocket;
      if (!socket.isAlive) {
        return socket.terminate();
      }
      socket.isAlive = false;
      socket.ping();
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  console.log('[WS] WebSocket server initialized on /ws');
}

/**
 * Send a notification to a specific user in a tenant.
 * No PHI in the message payload — IDs and types only.
 */
export function notifyUser(tenantId: string, userId: string, message: {
  type: string;
  alertId?: string;
  taskId?: string;
  priority?: string;
  title: string;
  timestamp: string;
}) {
  const tenantClients = clients.get(tenantId);
  if (!tenantClients) return;

  const socket = tenantClients.get(userId);
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

/**
 * Send a notification to all users with a specific role in a tenant.
 */
export function notifyRole(tenantId: string, role: string, message: {
  type: string;
  alertId?: string;
  taskId?: string;
  priority?: string;
  title: string;
  timestamp: string;
}) {
  const tenantClients = clients.get(tenantId);
  if (!tenantClients) return;

  tenantClients.forEach((socket) => {
    if (socket.role === role && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    }
  });
}

/**
 * Broadcast to all connected users in a tenant.
 */
export function notifyTenant(tenantId: string, message: {
  type: string;
  [key: string]: unknown;
}) {
  const tenantClients = clients.get(tenantId);
  if (!tenantClients) return;

  const payload = JSON.stringify(message);
  tenantClients.forEach((socket) => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(payload);
    }
  });
}
