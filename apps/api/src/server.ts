/**
 * RehabFlow API Server
 */
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import http from 'http';
import dotenv from 'dotenv';

dotenv.config({ path: '../../.env.local' });
dotenv.config({ path: '../../.env' });

import { tenantMiddleware } from './middleware/tenant';
import { authMiddleware } from './middleware/auth';
import { rlsMiddleware } from './middleware/rls';
import { setupWebSocket } from './websocket';

import { authRoutes } from './routes/auth.routes';
import { patientRoutes } from './routes/patients.routes';
import { admissionRoutes } from './routes/admissions.routes';
import { roomRoutes } from './routes/rooms.routes';
import { logRoutes } from './routes/logs.routes';
import { medicationRoutes } from './routes/medications.routes';
import { therapyRoutes } from './routes/therapy.routes';
import { sessionRoutes } from './routes/sessions.routes';
import { dischargeRoutes } from './routes/discharge.routes';
import { alertRoutes } from './routes/alerts.routes';
import { reportRoutes } from './routes/reports.routes';
import { adminRoutes } from './routes/admin.routes';

const app = express();
const PORT = parseInt(process.env.API_PORT || '4000');

// Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"] },
  },
  hsts: { maxAge: 31536000, includeSubDomains: true },
}));

// CORS
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || origin.includes('rehabflow.app') || origin.includes('localhost')) callback(null, true);
    else callback(new Error('CORS: Origin not allowed'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(compression());
app.use(morgan(':method :url :status :response-time ms'));

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'healthy', service: 'rehabflow-api', timestamp: new Date().toISOString() });
});

// Auth routes (tenant required but no full auth)
app.use('/api/v1/auth', tenantMiddleware({ required: true }), authRoutes);

// Tenant-scoped routes (full middleware chain)
const tenantRouter = express.Router();
tenantRouter.use(tenantMiddleware({ required: true }));
tenantRouter.use(authMiddleware);
tenantRouter.use(rlsMiddleware());

tenantRouter.use('/patients', patientRoutes);
tenantRouter.use('/admissions', admissionRoutes);
tenantRouter.use('/rooms', roomRoutes);
tenantRouter.use('/logs', logRoutes);
tenantRouter.use('/medications', medicationRoutes);
tenantRouter.use('/therapy', therapyRoutes);
tenantRouter.use('/sessions', sessionRoutes);
tenantRouter.use('/discharge', dischargeRoutes);
tenantRouter.use('/alerts', alertRoutes);
tenantRouter.use('/reports', reportRoutes);
tenantRouter.use('/admin', adminRoutes);

app.use('/api/v1', tenantRouter);

// Error handling
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[API] Unhandled error:', err.message);
  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
});

app.use((_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: 'The requested resource does not exist' });
});

const server = http.createServer(app);
setupWebSocket(server);

server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════╗
║  RehabFlow API Server                            ║
║  Port: ${PORT}                                      ║
║  Environment: ${process.env.NODE_ENV || 'development'}                    ║
║  Routes: 12 domain modules mounted               ║
║  HIPAA-Ready: Encryption, RLS, Audit Active      ║
╚══════════════════════════════════════════════════╝
  `);
});

export { app, server };
