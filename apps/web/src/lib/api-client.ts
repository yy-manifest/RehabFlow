/**
 * API Client — Typed fetch wrapper for RehabFlow API
 *
 * Automatically includes auth token and tenant context.
 * Works with TanStack Query for caching and state management.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string;
  signal?: AbortSignal;
}

class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('rehabflow-token');
}

export function setToken(token: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('rehabflow-token', token);
}

export function clearToken(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('rehabflow-token');
}

async function apiRequest<T>(endpoint: string, options: ApiOptions = {}): Promise<T> {
  const { method = 'GET', body, token, signal } = options;
  const authToken = token || getToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

  const response = await fetch(`${API_URL}/api/v1${endpoint}`, {
    method, headers,
    body: body ? JSON.stringify(body) : undefined,
    signal, credentials: 'include',
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({ error: 'Unknown error' }));
    if (response.status === 401) {
      clearToken();
      if (typeof window !== 'undefined') window.location.href = '/login';
    }
    throw new ApiError(errorBody.message || errorBody.error || 'Request failed', response.status, errorBody.error || 'UNKNOWN');
  }
  return response.json();
}

// ============================================================
// Typed API methods
// ============================================================

export const api = {
  // Auth
  auth: {
    login: (email: string, password: string) =>
      apiRequest<{ requiresMfa?: boolean; preMfaToken?: string; requiresMfaSetup?: boolean; userId?: string }>(
        '/auth/login', { method: 'POST', body: { email, password } }),
    mfaSetup: (userId: string) =>
      apiRequest<{ qrCode: string; secret: string }>('/auth/mfa/setup', { method: 'POST', body: { userId } }),
    mfaVerify: (data: { preMfaToken?: string; totpCode: string; isSetup?: boolean; userId?: string }) =>
      apiRequest<{ token: string; user: any; expiresIn: number }>('/auth/mfa/verify', { method: 'POST', body: data }),
    logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  },

  // Patients
  patients: {
    list: (params?: { search?: string; page?: number; limit?: number }) =>
      apiRequest<{ patients: any[]; total: number; page: number; limit: number }>(
        `/patients?${new URLSearchParams(params as any).toString()}`),
    get: (id: string) =>
      apiRequest<{ patient: any; clinicalProfile: any; currentAdmission: any }>(`/patients/${id}`),
    create: (data: any) =>
      apiRequest<{ patientId: string }>('/patients', { method: 'POST', body: data }),
  },

  // Admissions
  admissions: {
    create: (data: any) =>
      apiRequest<{ admissionId: string }>('/admissions', { method: 'POST', body: data }),
    configure: (id: string, data: any) =>
      apiRequest('/admissions/' + id + '/configure', { method: 'POST', body: data }),
    activate: (id: string) =>
      apiRequest('/admissions/' + id + '/activate', { method: 'POST' }),
    discharge: (id: string, reason?: string) =>
      apiRequest('/admissions/' + id + '/discharge', { method: 'POST', body: { dischargeReason: reason } }),
  },

  // Rooms
  rooms: {
    list: () => apiRequest<{ rooms: any[] }>('/rooms'),
    create: (data: any) => apiRequest<{ roomId: string }>('/rooms', { method: 'POST', body: data }),
  },

  // Clinical Logs
  logs: {
    catheterization: (data: any) =>
      apiRequest<{ logId: string; alerts?: any[] }>('/logs/catheterization', { method: 'POST', body: data }),
    bowelRoutine: (data: any) =>
      apiRequest<{ logId: string }>('/logs/bowel-routine', { method: 'POST', body: data }),
    vitalSigns: (data: any) =>
      apiRequest<{ logId: string; hasAbnormalValues?: boolean; alerts?: any[] }>('/logs/vital-signs', { method: 'POST', body: data }),
    adlCare: (data: any) =>
      apiRequest<{ logId: string }>('/logs/adl-care', { method: 'POST', body: data }),
    incontinence: (data: any) =>
      apiRequest<{ logId: string; episodeCount24h: number; alerts?: any[] }>('/logs/incontinence', { method: 'POST', body: data }),
    incontinenceHistory: (patientId: string, params?: { admissionId?: string; days?: number }) =>
      apiRequest<{ logs: any[]; count: number }>(`/logs/incontinence/patient/${patientId}?${new URLSearchParams(params as any).toString()}`),
    fluidIntake: (data: any) =>
      apiRequest<{ logId: string; total24hMl: number; alerts?: any[] }>('/logs/fluid-intake', { method: 'POST', body: data }),
    fluidSummary: (patientId: string, date?: string) =>
      apiRequest<{ totalMl: number; entries: number; oralMl: number; ivMl: number; targetMl: number; percentOfTarget: number }>(
        `/logs/fluid-intake/patient/${patientId}/summary${date ? `?date=${date}` : ''}`),
    nutrition: (data: any) =>
      apiRequest<{ logId: string; alerts?: any[] }>('/logs/nutrition', { method: 'POST', body: data }),
    nutritionDaily: (patientId: string, date?: string) =>
      apiRequest<{ meals: any[]; averageMainMealIntake: number | null; adequacy: string }>(
        `/logs/nutrition/patient/${patientId}/daily${date ? `?date=${date}` : ''}`),
  },

  // Medications
  medications: {
    due: () => apiRequest<{ dueMedications: any[] }>('/medications/due'),
    create: (data: any) => apiRequest<{ medicationId: string }>('/medications', { method: 'POST', body: data }),
    administer: (id: string, data: any) =>
      apiRequest<{ adminId: string }>(`/medications/${id}/administer`, { method: 'POST', body: data }),
  },

  // Therapy Programs
  therapy: {
    programs: (params?: { status?: string; patientId?: string }) =>
      apiRequest<{ programs: any[] }>(`/therapy/programs?${new URLSearchParams(params as any).toString()}`),
    createProgram: (data: any) =>
      apiRequest<{ programId: string }>('/therapy/programs', { method: 'POST', body: data }),
    submit: (id: string) =>
      apiRequest('/therapy/programs/' + id + '/submit', { method: 'POST' }),
    approve: (id: string, reason?: string) =>
      apiRequest('/therapy/programs/' + id + '/approve', { method: 'POST', body: { reason } }),
    reject: (id: string, reason: string) =>
      apiRequest('/therapy/programs/' + id + '/reject', { method: 'POST', body: { reason } }),
  },

  // ============================================================
  // Therapy Sessions — Scheduling & Execution
  // ============================================================
  sessions: {
    list: (params?: { date?: string; startDate?: string; endDate?: string; therapistId?: string; patientId?: string; status?: string; page?: number }) =>
      apiRequest<{ sessions: any[]; total: number }>(`/sessions?${new URLSearchParams(params as any).toString()}`),
    today: () =>
      apiRequest<{ sessions: any[]; date: string }>('/sessions/today'),
    my: (params?: { date?: string; status?: string }) =>
      apiRequest<{ sessions: any[] }>(`/sessions/my?${new URLSearchParams(params as any).toString()}`),
    therapistAvailability: (therapistId: string, date: string) =>
      apiRequest<{ scheduledSessions: any[]; availableSlots: { start: string; end: string }[] }>(
        `/sessions/therapist/${therapistId}/availability?date=${date}`),
    schedule: (data: any) =>
      apiRequest<{ sessionId: string }>('/sessions', { method: 'POST', body: data }),
    generate: (programId: string, startDate: string) =>
      apiRequest<{ created: number; conflicts: number; errors?: string[] }>(
        '/sessions/generate', { method: 'POST', body: { programId, startDate } }),
    start: (id: string) =>
      apiRequest<{ status: string; startedAt: string }>(`/sessions/${id}/start`, { method: 'POST' }),
    complete: (id: string, data?: { completionNote?: string; progressNotes?: string }) =>
      apiRequest<{ status: string }>(`/sessions/${id}/complete`, { method: 'POST', body: data }),
    cancel: (id: string, reason: string) =>
      apiRequest<{ status: string }>(`/sessions/${id}/cancel`, { method: 'POST', body: { cancellationReason: reason } }),
    missed: (id: string, reason: string) =>
      apiRequest<{ status: string; alertCreated: boolean }>(`/sessions/${id}/missed`, { method: 'POST', body: { missedReason: reason } }),
    reassign: (id: string, newTherapistId: string, reason?: string) =>
      apiRequest<{ status: string }>(`/sessions/${id}/reassign`, { method: 'POST', body: { newTherapistId, reason } }),
  },

  // Alerts & Tasks
  alerts: {
    list: (params?: { status?: string; priority?: string }) =>
      apiRequest<{ alerts: any[] }>(`/alerts?${new URLSearchParams(params as any).toString()}`),
    acknowledge: (id: string) =>
      apiRequest('/alerts/' + id + '/acknowledge', { method: 'POST' }),
    resolve: (id: string, notes?: string) =>
      apiRequest('/alerts/' + id + '/resolve', { method: 'POST', body: { resolutionNotes: notes } }),
    tasks: () => apiRequest<{ tasks: any[] }>('/alerts/tasks'),
    notifications: () => apiRequest<{ notifications: any[]; unreadCount: number }>('/alerts/notifications'),
  },

  // Reports
  // ============================================================
  // Discharge Workflow
  // ============================================================
  discharge: {
    preCheck: (admissionId: string) =>
      apiRequest<{
        admissionId: string; patientId: string; patientName: string;
        admittedAt: string; roomName: string | null;
        checks: { category: string; label: string; status: string; detail: string; count?: number }[];
        canDischarge: boolean; blockers: number; warnings: number;
      }>(`/discharge/${admissionId}/pre-check`),
    execute: (admissionId: string, data: {
      dischargeReason: string; dischargeNotes?: string;
      dischargeDestination?: string; followUpInstructions?: string;
      confirmWarnings?: boolean;
    }) =>
      apiRequest<{
        status: string; message: string;
        summary: { alertsExpired: number; tasksExpired: number; programsDiscontinued: number;
                   sessionsCancelled: number; medicationsCompleted: number; roomFreed: string | null };
      }>(`/discharge/${admissionId}/execute`, { method: 'POST', body: data }),
    summary: (admissionId: string) =>
      apiRequest<any>(`/discharge/${admissionId}/summary`),
  },

  reports: {
    patient: (id: string, params?: { type?: string; startDate?: string; endDate?: string; admissionId?: string }) =>
      apiRequest<any>(`/reports/patient/${id}?${new URLSearchParams(params as any).toString()}`),
    patientHtml: (id: string, params?: { type?: string; startDate?: string; endDate?: string }) =>
      `${API_URL}/api/v1/reports/patient/${id}/html?${new URLSearchParams(params as any).toString()}`,
    exportReport: (patientId: string, reportId?: string) =>
      apiRequest('/reports/patient/' + patientId + '/export', { method: 'POST', body: { reportId } }),
    center: (days?: number) =>
      apiRequest<any>(`/reports/center${days ? `?days=${days}` : ''}`),
  },
  // Admin
  admin: {
    users: () => apiRequest<{ users: any[] }>('/admin/users'),
    createUser: (data: any) => apiRequest<{ userId: string }>('/admin/users', { method: 'POST', body: data }),
  },
};

export { ApiError };
