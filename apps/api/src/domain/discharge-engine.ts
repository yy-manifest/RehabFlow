/**
 * Discharge Engine — Domain Logic
 *
 * Orchestrates the full patient discharge workflow:
 * 1. Pre-discharge validation (open items, unresolved alerts)
 * 2. Discharge execution (status change, room release, cascade)
 * 3. Discharge summary assembly
 *
 * CRITICAL RULES:
 * - Only Physiatrist can authorize discharge
 * - Discharged patients become read-only for new clinical documentation
 * - Active alerts/tasks are expired on discharge
 * - Active therapy programs are discontinued
 * - Pending sessions are cancelled
 * - Room is freed
 * - Full audit trail
 */
import { PoolClient } from 'pg';

// ============================================================
// Pre-discharge validation
// ============================================================

export interface PreDischargeCheck {
  category: string;
  label: string;
  status: 'pass' | 'warn' | 'block';
  detail: string;
  count?: number;
}

export interface PreDischargeReport {
  admissionId: string;
  patientId: string;
  patientName: string;
  admittedAt: string;
  roomName: string | null;
  checks: PreDischargeCheck[];
  canDischarge: boolean;
  blockers: number;
  warnings: number;
}

/**
 * Run all pre-discharge validation checks.
 * Returns a report of open items, blockers, and warnings.
 */
export async function runPreDischargeChecks(
  client: PoolClient,
  admissionId: string
): Promise<PreDischargeReport> {
  // Get admission context
  const { rows: admissions } = await client.query(
    `SELECT a.admission_id, a.patient_id, a.status, a.admitted_at, a.room_id,
            p.first_name, p.last_name, r.room_name
     FROM admissions a
     JOIN patients p ON a.patient_id = p.patient_id
     LEFT JOIN rooms r ON a.room_id = r.room_id
     WHERE a.admission_id = $1`,
    [admissionId]
  );

  if (admissions.length === 0) {
    throw new Error('Admission not found');
  }

  const admission = admissions[0];
  const checks: PreDischargeCheck[] = [];

  // 1. Admission status check
  if (admission.status === 'discharged') {
    checks.push({
      category: 'admission', label: 'Already discharged',
      status: 'block', detail: 'This admission has already been discharged',
    });
  } else if (admission.status !== 'active_care') {
    checks.push({
      category: 'admission', label: 'Not in active care',
      status: 'warn', detail: `Admission is in '${admission.status}' status`,
    });
  } else {
    checks.push({
      category: 'admission', label: 'Admission status',
      status: 'pass', detail: 'Active care — ready for discharge',
    });
  }

  // 2. Unresolved critical alerts
  const { rows: criticalAlerts } = await client.query(
    `SELECT COUNT(*) as count FROM alerts
     WHERE admission_id = $1 AND status = 'active' AND priority = 'critical'`,
    [admissionId]
  );
  const criticalCount = parseInt(criticalAlerts[0].count);
  checks.push({
    category: 'alerts', label: 'Critical alerts',
    status: criticalCount > 0 ? 'warn' : 'pass',
    detail: criticalCount > 0
      ? `${criticalCount} unresolved critical alert(s) — will be expired on discharge`
      : 'No unresolved critical alerts',
    count: criticalCount,
  });

  // 3. All active alerts count
  const { rows: allAlerts } = await client.query(
    `SELECT COUNT(*) as count FROM alerts
     WHERE admission_id = $1 AND status IN ('active', 'acknowledged')`,
    [admissionId]
  );
  const alertCount = parseInt(allAlerts[0].count);
  checks.push({
    category: 'alerts', label: 'Active alerts',
    status: alertCount > 0 ? 'warn' : 'pass',
    detail: alertCount > 0
      ? `${alertCount} active alert(s) will be expired on discharge`
      : 'No active alerts',
    count: alertCount,
  });

  // 4. Pending tasks
  const { rows: pendingTasks } = await client.query(
    `SELECT COUNT(*) as count FROM tasks
     WHERE admission_id = $1 AND status IN ('pending', 'in_progress')`,
    [admissionId]
  );
  const taskCount = parseInt(pendingTasks[0].count);
  checks.push({
    category: 'tasks', label: 'Pending tasks',
    status: taskCount > 0 ? 'warn' : 'pass',
    detail: taskCount > 0
      ? `${taskCount} pending task(s) will be expired on discharge`
      : 'No pending tasks',
    count: taskCount,
  });

  // 5. Active therapy programs
  const { rows: activePrograms } = await client.query(
    `SELECT COUNT(*) as count FROM physiotherapy_programs
     WHERE admission_id = $1 AND status = 'approved'`,
    [admissionId]
  );
  const programCount = parseInt(activePrograms[0].count);
  checks.push({
    category: 'therapy', label: 'Active therapy programs',
    status: programCount > 0 ? 'warn' : 'pass',
    detail: programCount > 0
      ? `${programCount} active program(s) will be discontinued on discharge`
      : 'No active therapy programs',
    count: programCount,
  });

  // 6. Pending approval programs
  const { rows: pendingPrograms } = await client.query(
    `SELECT COUNT(*) as count FROM physiotherapy_programs
     WHERE admission_id = $1 AND status = 'pending_approval'`,
    [admissionId]
  );
  const pendingProgramCount = parseInt(pendingPrograms[0].count);
  if (pendingProgramCount > 0) {
    checks.push({
      category: 'therapy', label: 'Pending program approvals',
      status: 'warn',
      detail: `${pendingProgramCount} program(s) pending approval will be expired`,
      count: pendingProgramCount,
    });
  }

  // 7. Scheduled sessions
  const { rows: upcomingSessions } = await client.query(
    `SELECT COUNT(*) as count FROM program_sessions
     WHERE admission_id = $1 AND status = 'scheduled' AND scheduled_start > NOW()`,
    [admissionId]
  );
  const sessionCount = parseInt(upcomingSessions[0].count);
  checks.push({
    category: 'sessions', label: 'Upcoming sessions',
    status: sessionCount > 0 ? 'warn' : 'pass',
    detail: sessionCount > 0
      ? `${sessionCount} scheduled session(s) will be cancelled on discharge`
      : 'No upcoming sessions',
    count: sessionCount,
  });

  // 8. Active medications
  const { rows: activeMeds } = await client.query(
    `SELECT COUNT(*) as count FROM medications
     WHERE admission_id = $1 AND is_active = true`,
    [admissionId]
  );
  const medCount = parseInt(activeMeds[0].count);
  checks.push({
    category: 'medications', label: 'Active medications',
    status: medCount > 0 ? 'warn' : 'pass',
    detail: medCount > 0
      ? `${medCount} active medication(s) will be completed/discontinued`
      : 'No active medications',
    count: medCount,
  });

  // 9. Overdue medication administrations
  const { rows: overdueMeds } = await client.query(
    `SELECT COUNT(*) as count FROM medication_due_instances
     WHERE patient_id = $1 AND status IN ('pending', 'overdue')`,
    [admission.patient_id]
  );
  const overdueCount = parseInt(overdueMeds[0].count);
  if (overdueCount > 0) {
    checks.push({
      category: 'medications', label: 'Overdue medication doses',
      status: 'warn',
      detail: `${overdueCount} pending/overdue dose(s) — document disposition before discharge`,
      count: overdueCount,
    });
  }

  // 10. Length of stay
  if (admission.admitted_at) {
    const los = Math.ceil(
      (Date.now() - new Date(admission.admitted_at).getTime()) / (1000 * 60 * 60 * 24)
    );
    checks.push({
      category: 'stay', label: 'Length of stay',
      status: 'pass',
      detail: `${los} day(s) since admission`,
      count: los,
    });
  }

  // 11. Discharge assessment (FIM)
  const { rows: dischargeAssessments } = await client.query(
    `SELECT COUNT(*) as count FROM clinical_assessments
     WHERE admission_id = $1 AND purpose = 'discharge' AND NOT is_voided`,
    [admissionId]
  );
  const hasDischargeAssessment = parseInt(dischargeAssessments[0].count) > 0;
  checks.push({
    category: 'assessments', label: 'Discharge assessment',
    status: hasDischargeAssessment ? 'pass' : 'warn',
    detail: hasDischargeAssessment
      ? 'Discharge assessment completed'
      : 'No discharge assessment recorded — recommended before discharge',
  });

  const blockers = checks.filter((c) => c.status === 'block').length;
  const warnings = checks.filter((c) => c.status === 'warn').length;

  return {
    admissionId,
    patientId: admission.patient_id,
    patientName: `${admission.first_name} ${admission.last_name}`,
    admittedAt: admission.admitted_at,
    roomName: admission.room_name,
    checks,
    canDischarge: blockers === 0 && admission.status !== 'discharged',
    blockers,
    warnings,
  };
}

// ============================================================
// Discharge execution
// ============================================================

export interface DischargeInput {
  admissionId: string;
  dischargeReason: string;
  dischargeNotes?: string;
  dischargeDestination?: string;
  followUpInstructions?: string;
  dischargedBy: string;
  tenantId: string;
}

export interface DischargeResult {
  success: boolean;
  error?: string;
  summary?: {
    alertsExpired: number;
    tasksExpired: number;
    programsDiscontinued: number;
    sessionsCancelled: number;
    medicationsCompleted: number;
    roomFreed: string | null;
  };
}

/**
 * Execute the full discharge cascade.
 * This is the atomic discharge operation — everything in one transaction.
 */
export async function executeDischarge(
  client: PoolClient,
  input: DischargeInput
): Promise<DischargeResult> {
  // 1. Lock and validate admission
  const { rows: admissions } = await client.query(
    `SELECT admission_id, patient_id, status, room_id
     FROM admissions WHERE admission_id = $1 FOR UPDATE`,
    [input.admissionId]
  );

  if (admissions.length === 0) {
    return { success: false, error: 'Admission not found' };
  }

  const admission = admissions[0];
  if (admission.status === 'discharged') {
    return { success: false, error: 'Admission is already discharged' };
  }

  if (!['intake', 'admitted', 'active_care'].includes(admission.status)) {
    return { success: false, error: `Cannot discharge from '${admission.status}' status` };
  }

  // 2. Update admission status
  await client.query(
    `UPDATE admissions SET
      status = 'discharged',
      discharged_at = NOW(),
      discharged_by = $1,
      discharge_reason = $2,
      updated_at = NOW()
     WHERE admission_id = $3`,
    [input.dischargedBy, input.dischargeReason, input.admissionId]
  );

  // 3. Free the room
  let roomFreed: string | null = null;
  if (admission.room_id) {
    const { rows: rooms } = await client.query(
      `UPDATE rooms SET status = 'available', updated_at = NOW()
       WHERE room_id = $1 RETURNING room_name`,
      [admission.room_id]
    );
    roomFreed = rooms[0]?.room_name || null;
  }

  // 4. Expire all active alerts
  const { rowCount: alertsExpired } = await client.query(
    `UPDATE alerts SET
      status = 'expired', updated_at = NOW()
     WHERE admission_id = $1 AND status IN ('active', 'acknowledged')`,
    [input.admissionId]
  );

  // 5. Expire all pending tasks
  const { rowCount: tasksExpired } = await client.query(
    `UPDATE tasks SET
      status = 'expired', updated_at = NOW()
     WHERE admission_id = $1 AND status IN ('pending', 'in_progress')`,
    [input.admissionId]
  );

  // 6. Discontinue active therapy programs
  const { rowCount: programsDiscontinued } = await client.query(
    `UPDATE physiotherapy_programs SET
      status = 'discontinued',
      discontinued_at = NOW(),
      updated_at = NOW()
     WHERE admission_id = $1 AND status IN ('approved', 'draft', 'pending_approval')`,
    [input.admissionId]
  );

  // Record program transitions
  await client.query(
    `INSERT INTO program_state_transitions (tenant_id, program_id, from_status, to_status, transitioned_by, reason)
     SELECT pp.tenant_id, pp.program_id, pp.status, 'discontinued', $1, 'Patient discharged'
     FROM physiotherapy_programs pp
     WHERE pp.admission_id = $2 AND pp.discontinued_at >= NOW() - INTERVAL '1 minute'`,
    [input.dischargedBy, input.admissionId]
  );

  // 7. Cancel all future scheduled sessions
  const { rowCount: sessionsCancelled } = await client.query(
    `UPDATE program_sessions SET
      status = 'cancelled',
      cancellation_reason = 'Patient discharged',
      last_updated_by = $1,
      updated_at = NOW()
     WHERE admission_id = $2 AND status = 'scheduled'`,
    [input.dischargedBy, input.admissionId]
  );

  // 8. Complete/discontinue active medications
  const { rowCount: medicationsCompleted } = await client.query(
    `UPDATE medications SET
      is_active = false,
      end_date = CURRENT_DATE,
      discontinued_at = NOW(),
      discontinued_by = $1,
      discontinue_reason = 'Patient discharged',
      updated_at = NOW()
     WHERE admission_id = $2 AND is_active = true`,
    [input.dischargedBy, input.admissionId]
  );

  // 9. Expire pending medication due instances
  await client.query(
    `UPDATE medication_due_instances SET
      status = 'missed'
     WHERE patient_id = $1 AND status IN ('pending', 'overdue')`,
    [admission.patient_id]
  );

  // 10. Audit trail
  await client.query(
    `INSERT INTO audit_logs (tenant_id, user_id, action, resource_type, resource_id, patient_id, details)
     VALUES ($1, $2, 'ADMISSION_DISCHARGED', 'admission', $3, $4, $5)`,
    [
      input.tenantId,
      input.dischargedBy,
      input.admissionId,
      admission.patient_id,
      JSON.stringify({
        reason: input.dischargeReason,
        notes: input.dischargeNotes || null,
        destination: input.dischargeDestination || null,
        followUp: input.followUpInstructions || null,
        cascade: {
          alertsExpired: alertsExpired || 0,
          tasksExpired: tasksExpired || 0,
          programsDiscontinued: programsDiscontinued || 0,
          sessionsCancelled: sessionsCancelled || 0,
          medicationsCompleted: medicationsCompleted || 0,
          roomFreed,
        },
      }),
    ]
  );

  return {
    success: true,
    summary: {
      alertsExpired: alertsExpired || 0,
      tasksExpired: tasksExpired || 0,
      programsDiscontinued: programsDiscontinued || 0,
      sessionsCancelled: sessionsCancelled || 0,
      medicationsCompleted: medicationsCompleted || 0,
      roomFreed,
    },
  };
}

// ============================================================
// Discharge summary assembly
// ============================================================

export interface DischargeSummary {
  patient: {
    name: string;
    mrn: string | null;
    dateOfBirth: string;
    gender: string;
  };
  admission: {
    admittedAt: string;
    dischargedAt: string;
    lengthOfStayDays: number;
    roomName: string | null;
    dischargeReason: string;
  };
  sciProfile: {
    injuryLevel: string;
    asiaGrade: string;
    completeness: string;
  } | null;
  logSummary: {
    catheterizations: number;
    bowelRoutines: number;
    vitalSigns: number;
    adlCareEntries: number;
    medicationAdministrations: number;
  };
  therapySummary: {
    programsCompleted: number;
    sessionsCompleted: number;
    sessionsMissed: number;
  };
  assessments: {
    admissionFim: number | null;
    dischargeFim: number | null;
    fimChange: number | null;
  };
  alertSummary: {
    totalAlerts: number;
    criticalAlerts: number;
    resolvedAlerts: number;
  };
}

/**
 * Assemble a discharge summary from source systems.
 * This is a read-only report — does not modify data.
 */
export async function assembleDischargeSummary(
  client: PoolClient,
  admissionId: string
): Promise<DischargeSummary> {
  // Patient + admission
  const { rows } = await client.query(
    `SELECT a.*, p.first_name, p.last_name, p.mrn, p.date_of_birth, p.gender,
            r.room_name,
            pcp.injury_level, pcp.asia_grade, pcp.injury_completeness,
            pcp.fim_admission_score
     FROM admissions a
     JOIN patients p ON a.patient_id = p.patient_id
     LEFT JOIN rooms r ON a.room_id = r.room_id
     LEFT JOIN patient_clinical_profiles pcp ON p.patient_id = pcp.patient_id
     WHERE a.admission_id = $1`,
    [admissionId]
  );

  if (rows.length === 0) throw new Error('Admission not found');
  const r = rows[0];

  const admittedAt = new Date(r.admitted_at || r.created_at);
  const dischargedAt = r.discharged_at ? new Date(r.discharged_at) : new Date();
  const los = Math.ceil((dischargedAt.getTime() - admittedAt.getTime()) / (1000 * 60 * 60 * 24));

  // Log counts
  const logCounts = await Promise.all([
    client.query(`SELECT COUNT(*) FROM catheterization_logs WHERE admission_id = $1 AND NOT is_voided`, [admissionId]),
    client.query(`SELECT COUNT(*) FROM bowel_routine_logs WHERE admission_id = $1 AND NOT is_voided`, [admissionId]),
    client.query(`SELECT COUNT(*) FROM vital_signs_logs WHERE admission_id = $1 AND NOT is_voided`, [admissionId]),
    client.query(`SELECT COUNT(*) FROM adl_care_logs WHERE admission_id = $1 AND NOT is_voided`, [admissionId]),
    client.query(`SELECT COUNT(*) FROM medication_administrations WHERE admission_id = $1 AND NOT is_voided`, [admissionId]),
  ]);

  // Therapy summary
  const { rows: therapyStats } = await client.query(
    `SELECT
       COUNT(*) FILTER (WHERE status IN ('approved','discontinued')) as programs,
       0 as dummy
     FROM physiotherapy_programs WHERE admission_id = $1`,
    [admissionId]
  );
  const { rows: sessionStats } = await client.query(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'completed') as completed,
       COUNT(*) FILTER (WHERE status = 'missed') as missed
     FROM program_sessions WHERE admission_id = $1`,
    [admissionId]
  );

  // Discharge FIM
  const { rows: dischargeFimRows } = await client.query(
    `SELECT total_score FROM clinical_assessments
     WHERE admission_id = $1 AND assessment_type = 'FIM' AND purpose = 'discharge' AND NOT is_voided
     ORDER BY created_at DESC LIMIT 1`,
    [admissionId]
  );
  const dischargeFim = dischargeFimRows[0]?.total_score
    ? parseFloat(dischargeFimRows[0].total_score)
    : null;

  // Alert summary
  const { rows: alertStats } = await client.query(
    `SELECT
       COUNT(*) as total,
       COUNT(*) FILTER (WHERE priority = 'critical') as critical,
       COUNT(*) FILTER (WHERE status = 'resolved') as resolved
     FROM alerts WHERE admission_id = $1`,
    [admissionId]
  );

  return {
    patient: {
      name: `${r.first_name} ${r.last_name}`,
      mrn: r.mrn,
      dateOfBirth: r.date_of_birth,
      gender: r.gender,
    },
    admission: {
      admittedAt: admittedAt.toISOString(),
      dischargedAt: dischargedAt.toISOString(),
      lengthOfStayDays: los,
      roomName: r.room_name,
      dischargeReason: r.discharge_reason || '',
    },
    sciProfile: r.injury_level
      ? { injuryLevel: r.injury_level, asiaGrade: r.asia_grade, completeness: r.injury_completeness }
      : null,
    logSummary: {
      catheterizations: parseInt(logCounts[0].rows[0].count),
      bowelRoutines: parseInt(logCounts[1].rows[0].count),
      vitalSigns: parseInt(logCounts[2].rows[0].count),
      adlCareEntries: parseInt(logCounts[3].rows[0].count),
      medicationAdministrations: parseInt(logCounts[4].rows[0].count),
    },
    therapySummary: {
      programsCompleted: parseInt(therapyStats[0]?.programs || '0'),
      sessionsCompleted: parseInt(sessionStats[0]?.completed || '0'),
      sessionsMissed: parseInt(sessionStats[0]?.missed || '0'),
    },
    assessments: {
      admissionFim: r.fim_admission_score || null,
      dischargeFim,
      fimChange: (r.fim_admission_score && dischargeFim)
        ? dischargeFim - r.fim_admission_score
        : null,
    },
    alertSummary: {
      totalAlerts: parseInt(alertStats[0]?.total || '0'),
      criticalAlerts: parseInt(alertStats[0]?.critical || '0'),
      resolvedAlerts: parseInt(alertStats[0]?.resolved || '0'),
    },
  };
}
