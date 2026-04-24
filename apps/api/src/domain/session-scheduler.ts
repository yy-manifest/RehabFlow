/**
 * Session Scheduler — Domain Logic
 *
 * Generates therapy sessions from approved programs.
 * Enforces conflict prevention, admission context, and authority rules.
 *
 * CRITICAL RULES:
 * - Only APPROVED programs can generate sessions
 * - Sessions require an ACTIVE admission
 * - No overlapping sessions for the same patient (DB EXCLUDE constraint)
 * - No overlapping sessions for the same therapist
 * - Reception coordinates booking; clinical execution belongs to clinical roles
 * - Missed sessions require documented reason + supervisor visibility
 */
import { PoolClient } from 'pg';

export interface ScheduleSessionInput {
  programId: string;
  patientId: string;
  admissionId: string;
  assignedPhysiotherapist: string;
  scheduledStart: string; // ISO 8601
  scheduledEnd: string;   // ISO 8601
  sessionType?: string;
  createdBy: string;
  tenantId: string;
}

export interface ScheduleResult {
  success: boolean;
  sessionId?: string;
  error?: string;
  conflicts?: ConflictInfo[];
}

export interface ConflictInfo {
  type: 'patient_overlap' | 'therapist_overlap';
  existingSessionId: string;
  scheduledStart: string;
  scheduledEnd: string;
  patientName?: string;
}

/**
 * Schedule a single therapy session with full conflict checking.
 */
export async function scheduleSession(
  client: PoolClient,
  input: ScheduleSessionInput
): Promise<ScheduleResult> {
  // 1. Validate program is APPROVED
  const { rows: programs } = await client.query(
    `SELECT program_id, status, patient_id, admission_id
     FROM physiotherapy_programs WHERE program_id = $1`,
    [input.programId]
  );

  if (programs.length === 0) {
    return { success: false, error: 'Program not found' };
  }

  if (programs[0].status !== 'approved') {
    return {
      success: false,
      error: `Cannot schedule sessions for a program in '${programs[0].status}' status. Only approved programs can have sessions scheduled.`,
    };
  }

  // 2. Validate admission is active
  const { rows: admissions } = await client.query(
    `SELECT admission_id, status FROM admissions WHERE admission_id = $1`,
    [input.admissionId]
  );

  if (admissions.length === 0) {
    return { success: false, error: 'Admission not found' };
  }

  if (admissions[0].status !== 'active_care') {
    return {
      success: false,
      error: `Cannot schedule sessions — admission is '${admissions[0].status}', must be 'active_care'`,
    };
  }

  // 3. Validate scheduled times
  const start = new Date(input.scheduledStart);
  const end = new Date(input.scheduledEnd);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return { success: false, error: 'Invalid date/time format' };
  }

  if (end <= start) {
    return { success: false, error: 'End time must be after start time' };
  }

  const durationMin = (end.getTime() - start.getTime()) / (60 * 1000);
  if (durationMin < 15 || durationMin > 180) {
    return { success: false, error: 'Session duration must be between 15 and 180 minutes' };
  }

  // 4. Check for patient overlaps (application-level — DB also enforces via EXCLUDE)
  const conflicts: ConflictInfo[] = [];

  const { rows: patientConflicts } = await client.query(
    `SELECT session_id, scheduled_start, scheduled_end
     FROM program_sessions
     WHERE patient_id = $1
       AND status NOT IN ('cancelled', 'missed')
       AND tstzrange(scheduled_start, scheduled_end) && tstzrange($2::timestamptz, $3::timestamptz)`,
    [input.patientId, input.scheduledStart, input.scheduledEnd]
  );

  for (const c of patientConflicts) {
    conflicts.push({
      type: 'patient_overlap',
      existingSessionId: c.session_id,
      scheduledStart: c.scheduled_start,
      scheduledEnd: c.scheduled_end,
    });
  }

  // 5. Check for therapist overlaps
  const { rows: therapistConflicts } = await client.query(
    `SELECT ps.session_id, ps.scheduled_start, ps.scheduled_end,
            p.first_name, p.last_name
     FROM program_sessions ps
     JOIN patients p ON ps.patient_id = p.patient_id
     WHERE ps.assigned_physiotherapist = $1
       AND ps.status NOT IN ('cancelled', 'missed')
       AND tstzrange(ps.scheduled_start, ps.scheduled_end) && tstzrange($2::timestamptz, $3::timestamptz)`,
    [input.assignedPhysiotherapist, input.scheduledStart, input.scheduledEnd]
  );

  for (const c of therapistConflicts) {
    conflicts.push({
      type: 'therapist_overlap',
      existingSessionId: c.session_id,
      scheduledStart: c.scheduled_start,
      scheduledEnd: c.scheduled_end,
      patientName: `${c.first_name} ${c.last_name}`,
    });
  }

  if (conflicts.length > 0) {
    return { success: false, error: 'Schedule conflict detected', conflicts };
  }

  // 6. Insert the session
  try {
    const { rows } = await client.query(
      `INSERT INTO program_sessions (
        tenant_id, patient_id, admission_id, program_id,
        assigned_physiotherapist, scheduled_start, scheduled_end,
        session_type, status, created_by, last_updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'scheduled', $9, $9)
      RETURNING session_id`,
      [
        input.tenantId,
        input.patientId,
        input.admissionId,
        input.programId,
        input.assignedPhysiotherapist,
        input.scheduledStart,
        input.scheduledEnd,
        input.sessionType || 'physiotherapy',
        input.createdBy,
      ]
    );

    return { success: true, sessionId: rows[0].session_id };
  } catch (err: any) {
    // DB EXCLUDE constraint will catch any race conditions
    if (err.constraint === 'no_overlapping_patient_sessions') {
      return { success: false, error: 'Schedule conflict: patient already has a session at this time' };
    }
    throw err;
  }
}

/**
 * Bulk-generate sessions for an approved program based on its schedule.
 * Creates recurring sessions for the program duration.
 */
export async function generateProgramSessions(
  client: PoolClient,
  programId: string,
  startDate: string,
  tenantId: string,
  createdBy: string
): Promise<{ created: number; conflicts: number; errors: string[] }> {
  // Get program details
  const { rows: programs } = await client.query(
    `SELECT pp.*, a.admission_id, a.status as admission_status
     FROM physiotherapy_programs pp
     JOIN admissions a ON pp.admission_id = a.admission_id
     WHERE pp.program_id = $1 AND pp.status = 'approved'`,
    [programId]
  );

  if (programs.length === 0) {
    return { created: 0, conflicts: 0, errors: ['Program not found or not approved'] };
  }

  const program = programs[0];
  if (program.admission_status !== 'active_care') {
    return { created: 0, conflicts: 0, errors: ['Admission is not in active_care status'] };
  }

  // Get available physiotherapists for this tenant
  const { rows: therapists } = await client.query(
    `SELECT u.user_id FROM users u
     JOIN user_roles ur ON u.user_id = ur.user_id AND u.tenant_id = ur.tenant_id
     WHERE ur.role = 'Physiotherapist' AND u.is_active = true
     LIMIT 1`
  );

  if (therapists.length === 0) {
    return { created: 0, conflicts: 0, errors: ['No active physiotherapists available'] };
  }

  // Generate sessions
  const start = new Date(startDate);
  const durationWeeks = program.duration_weeks;
  const frequencyPerWeek = program.frequency_per_week;
  const sessionDurationMin = program.session_duration_minutes;
  const therapistId = program.created_by; // Default to program creator

  let created = 0;
  let conflicts = 0;
  const errors: string[] = [];

  // Generate for each week
  for (let week = 0; week < durationWeeks; week++) {
    // Distribute sessions across weekdays (Mon-Fri)
    const weekdays = [1, 2, 3, 4, 5]; // Mon=1 ... Fri=5
    const selectedDays = weekdays.slice(0, frequencyPerWeek);

    for (const dayOfWeek of selectedDays) {
      const sessionDate = new Date(start);
      sessionDate.setDate(start.getDate() + (week * 7) + dayOfWeek - start.getDay());

      // Skip if in the past
      if (sessionDate < new Date()) continue;

      // Default to 9:00 AM start
      sessionDate.setHours(9, 0, 0, 0);
      const sessionEnd = new Date(sessionDate.getTime() + sessionDurationMin * 60 * 1000);

      const result = await scheduleSession(client, {
        programId,
        patientId: program.patient_id,
        admissionId: program.admission_id,
        assignedPhysiotherapist: therapistId,
        scheduledStart: sessionDate.toISOString(),
        scheduledEnd: sessionEnd.toISOString(),
        sessionType: 'physiotherapy',
        createdBy,
        tenantId,
      });

      if (result.success) {
        created++;
      } else if (result.conflicts?.length) {
        conflicts++;
      } else {
        errors.push(result.error || 'Unknown error');
      }
    }
  }

  return { created, conflicts, errors };
}

/**
 * Get therapist availability for a given date range.
 * Returns time slots where the therapist has no scheduled sessions.
 */
export async function getTherapistAvailability(
  client: PoolClient,
  therapistId: string,
  date: string // YYYY-MM-DD
): Promise<{ scheduledSessions: any[]; availableSlots: { start: string; end: string }[] }> {
  // Get all sessions for this therapist on the given date
  const { rows: sessions } = await client.query(
    `SELECT ps.session_id, ps.scheduled_start, ps.scheduled_end,
            ps.status, p.first_name, p.last_name, ps.session_type
     FROM program_sessions ps
     JOIN patients p ON ps.patient_id = p.patient_id
     WHERE ps.assigned_physiotherapist = $1
       AND ps.scheduled_start::date = $2::date
       AND ps.status NOT IN ('cancelled', 'missed')
     ORDER BY ps.scheduled_start`,
    [therapistId, date]
  );

  // Calculate available slots (working hours: 8:00-17:00)
  const workStart = new Date(`${date}T08:00:00`);
  const workEnd = new Date(`${date}T17:00:00`);
  const availableSlots: { start: string; end: string }[] = [];

  let currentStart = workStart;

  for (const session of sessions) {
    const sessionStart = new Date(session.scheduled_start);
    const sessionEnd = new Date(session.scheduled_end);

    if (currentStart < sessionStart) {
      availableSlots.push({
        start: currentStart.toISOString(),
        end: sessionStart.toISOString(),
      });
    }

    currentStart = sessionEnd > currentStart ? sessionEnd : currentStart;
  }

  if (currentStart < workEnd) {
    availableSlots.push({
      start: currentStart.toISOString(),
      end: workEnd.toISOString(),
    });
  }

  return { scheduledSessions: sessions, availableSlots };
}
