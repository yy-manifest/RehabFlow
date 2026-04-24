/**
 * Report Assembler — Domain Logic
 *
 * Assembles patient reports from all source systems.
 * Reports do NOT create clinical truth — they present truth from validated sources.
 * Descriptive analytics only — no predictive scores or AI summaries.
 *
 * Report Types:
 * - daily: Single-day detailed clinical view
 * - weekly: 7-day summary with daily patterns
 * - monthly: 30-day or calendar-month summary
 * - custom_range: User-selected window
 * - full_stay: Admission-to-discharge or admission-to-current
 *
 * Every report view/export is a PHI access event — audit logged.
 */
import { PoolClient } from 'pg';
import crypto from 'crypto';

// ============================================================
// Report Data Model
// ============================================================

export interface ReportRequest {
  patientId: string;
  admissionId?: string;
  reportType: 'daily' | 'weekly' | 'monthly' | 'custom_range' | 'full_stay';
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  generatedBy: string;
  tenantId: string;
  tenantTimezone: string;
}

export interface ReportData {
  meta: ReportMeta;
  patient: PatientSection;
  admission: AdmissionSection;
  sciProfile: SciProfileSection | null;
  careConfiguration: CareConfigSection | null;
  catheterization: LogSummarySection;
  bowelRoutine: LogSummarySection;
  vitalSigns: VitalSignsSection;
  adlCare: LogSummarySection;
  incontinence: LogSummarySection;
  fluidIntake: FluidSection;
  nutrition: NutritionSection;
  medications: MedicationSection;
  therapy: TherapySection;
  assessments: AssessmentSection;
  alerts: AlertSection;
}

export interface ReportMeta {
  reportId: string;
  reportType: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  generatedBy: string;
  patientId: string;
  admissionId: string | null;
  contentHash: string;
}

export interface PatientSection {
  name: string;
  mrn: string | null;
  dateOfBirth: string;
  gender: string;
  bloodType: string | null;
  allergies: string[];
  emergencyContact: string | null;
  emergencyPhone: string | null;
  insuranceProvider: string | null;
}

export interface AdmissionSection {
  admissionId: string | null;
  status: string;
  admittedAt: string | null;
  activatedAt: string | null;
  dischargedAt: string | null;
  roomName: string | null;
  bedLabel: string | null;
  transferFrom: string | null;
  lengthOfStayDays: number | null;
}

export interface SciProfileSection {
  injuryLevel: string;
  asiaGrade: string;
  completeness: string;
  dateOfInjury: string | null;
  causeOfInjury: string | null;
  bladderManagement: string;
  bowelManagement: string;
  mobilityStatus: string | null;
  adRisk: boolean;
  pressureRisk: boolean;
  masBaseline: number | null;
  psfsBaseline: number | null;
  fimAdmission: number | null;
}

export interface CareConfigSection {
  catheterizationInterval: number;
  bowelRoutineInterval: number;
  vitalSignsInterval: number;
  positioningInterval: number;
  bpSystolicCritical: number;
}

export interface LogSummarySection {
  totalEntries: number;
  entriesInRange: number;
  firstEntry: string | null;
  lastEntry: string | null;
  dailyBreakdown: { date: string; count: number }[];
  details?: any[];
}

export interface VitalSignsSection extends LogSummarySection {
  averages: {
    bpSystolic: number | null;
    bpDiastolic: number | null;
    heartRate: number | null;
    spo2: number | null;
    tempC: number | null;
    respiratoryRate: number | null;
  };
  abnormalCount: number;
  ranges: {
    bpSystolic: { min: number; max: number } | null;
    heartRate: { min: number; max: number } | null;
    spo2: { min: number; max: number } | null;
  };
}

export interface FluidSection extends LogSummarySection {
  totalVolumeMl: number;
  dailyAvgMl: number;
  oralMl: number;
  ivMl: number;
  tubeMl: number;
}

export interface NutritionSection extends LogSummarySection {
  averageMainMealIntake: number | null;
  mealBreakdown: { slot: string; avgPercent: number; count: number }[];
}

export interface MedicationSection {
  activeMedications: number;
  totalAdministrations: number;
  givenCount: number;
  missedCount: number;
  refusedCount: number;
  heldCount: number;
  adherenceRate: number | null;
  medicationList: {
    name: string;
    dose: string;
    route: string;
    frequency: string;
    administrations: number;
    adherence: number | null;
  }[];
}

export interface TherapySection {
  programs: {
    name: string;
    status: string;
    approvedAt: string | null;
    physiatrist: string | null;
  }[];
  sessionsScheduled: number;
  sessionsCompleted: number;
  sessionsMissed: number;
  sessionsCancelled: number;
  completionRate: number | null;
}

export interface AssessmentSection {
  assessments: {
    type: string;
    totalScore: number | null;
    assessedBy: string;
    assessedAt: string;
    purpose: string | null;
  }[];
}

export interface AlertSection {
  totalAlerts: number;
  criticalAlerts: number;
  resolvedAlerts: number;
  unresolvedAlerts: number;
  byType: { type: string; count: number }[];
  byCareType: { careType: string; count: number }[];
}

// ============================================================
// Assembly Functions
// ============================================================

/**
 * Assemble a complete patient report from all source systems.
 */
export async function assembleReport(
  client: PoolClient,
  req: ReportRequest
): Promise<ReportData> {
  const { patientId, startDate, endDate } = req;
  const admissionId = req.admissionId || null;

  // Determine admission context
  let resolvedAdmissionId = admissionId;
  if (!resolvedAdmissionId) {
    const { rows } = await client.query(
      `SELECT admission_id FROM admissions
       WHERE patient_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [patientId]
    );
    resolvedAdmissionId = rows[0]?.admission_id || null;
  }

  // Parallel assembly from independent source systems
  const [
    patient,
    admission,
    sciProfile,
    careConfig,
    catheterization,
    bowelRoutine,
    vitalSigns,
    adlCare,
    incontinence,
    fluidIntake,
    nutrition,
    medications,
    therapy,
    assessments,
    alerts,
  ] = await Promise.all([
    assemblePatientSection(client, patientId),
    assembleAdmissionSection(client, resolvedAdmissionId),
    assembleSciProfile(client, patientId),
    assembleCareConfig(client, resolvedAdmissionId),
    assembleLogSummary(client, 'catheterization_logs', patientId, startDate, endDate, resolvedAdmissionId),
    assembleLogSummary(client, 'bowel_routine_logs', patientId, startDate, endDate, resolvedAdmissionId),
    assembleVitalSigns(client, patientId, startDate, endDate, resolvedAdmissionId),
    assembleLogSummary(client, 'adl_care_logs', patientId, startDate, endDate, resolvedAdmissionId),
    assembleLogSummary(client, 'incontinence_logs', patientId, startDate, endDate, resolvedAdmissionId),
    assembleFluidIntake(client, patientId, startDate, endDate, resolvedAdmissionId),
    assembleNutrition(client, patientId, startDate, endDate, resolvedAdmissionId),
    assembleMedications(client, patientId, startDate, endDate, resolvedAdmissionId),
    assembleTherapy(client, patientId, startDate, endDate, resolvedAdmissionId),
    assembleAssessments(client, patientId, startDate, endDate, resolvedAdmissionId),
    assembleAlerts(client, patientId, startDate, endDate, resolvedAdmissionId),
  ]);

  const reportData: ReportData = {
    meta: {
      reportId: crypto.randomUUID(),
      reportType: req.reportType,
      startDate, endDate,
      generatedAt: new Date().toISOString(),
      generatedBy: req.generatedBy,
      patientId,
      admissionId: resolvedAdmissionId,
      contentHash: '', // Set after assembly
    },
    patient, admission, sciProfile, careConfiguration: careConfig,
    catheterization, bowelRoutine, vitalSigns, adlCare,
    incontinence, fluidIntake, nutrition,
    medications, therapy, assessments, alerts,
  };

  // Compute content hash for integrity
  reportData.meta.contentHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(reportData))
    .digest('hex');

  // Record the report run (PHI event)
  await client.query(
    `INSERT INTO patient_report_runs (
      tenant_id, patient_id, generated_by, report_type,
      date_range_start, date_range_end, content_hash
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [req.tenantId, patientId, req.generatedBy, req.reportType, startDate, endDate, reportData.meta.contentHash]
  );

  return reportData;
}

// ============================================================
// Section Assemblers (each queries one domain)
// ============================================================

async function assemblePatientSection(client: PoolClient, patientId: string): Promise<PatientSection> {
  const { rows } = await client.query(
    `SELECT * FROM patients WHERE patient_id = $1`, [patientId]
  );
  const p = rows[0];
  return {
    name: `${p.first_name} ${p.last_name}`,
    mrn: p.mrn,
    dateOfBirth: p.date_of_birth,
    gender: p.gender,
    bloodType: p.blood_type,
    allergies: p.allergies || [],
    emergencyContact: p.emergency_contact_name,
    emergencyPhone: p.emergency_contact_phone,
    insuranceProvider: p.insurance_provider,
  };
}

async function assembleAdmissionSection(client: PoolClient, admissionId: string | null): Promise<AdmissionSection> {
  if (!admissionId) return {
    admissionId: null, status: 'none', admittedAt: null, activatedAt: null,
    dischargedAt: null, roomName: null, bedLabel: null, transferFrom: null, lengthOfStayDays: null,
  };

  const { rows } = await client.query(
    `SELECT a.*, r.room_name FROM admissions a
     LEFT JOIN rooms r ON a.room_id = r.room_id
     WHERE a.admission_id = $1`, [admissionId]
  );
  const a = rows[0];
  if (!a) return { admissionId, status: 'not_found', admittedAt: null, activatedAt: null, dischargedAt: null, roomName: null, bedLabel: null, transferFrom: null, lengthOfStayDays: null };

  const admittedAt = a.admitted_at ? new Date(a.admitted_at) : null;
  const discharged = a.discharged_at ? new Date(a.discharged_at) : null;
  const los = admittedAt ? Math.ceil(((discharged || new Date()).getTime() - admittedAt.getTime()) / 86400000) : null;

  return {
    admissionId, status: a.status,
    admittedAt: a.admitted_at, activatedAt: a.activated_at,
    dischargedAt: a.discharged_at, roomName: a.room_name,
    bedLabel: a.bed_label, transferFrom: a.transfer_from,
    lengthOfStayDays: los,
  };
}

async function assembleSciProfile(client: PoolClient, patientId: string): Promise<SciProfileSection | null> {
  const { rows } = await client.query(
    `SELECT * FROM patient_clinical_profiles WHERE patient_id = $1`, [patientId]
  );
  if (rows.length === 0) return null;
  const p = rows[0];
  return {
    injuryLevel: p.injury_level, asiaGrade: p.asia_grade,
    completeness: p.injury_completeness, dateOfInjury: p.date_of_injury,
    causeOfInjury: p.cause_of_injury, bladderManagement: p.bladder_management,
    bowelManagement: p.bowel_management, mobilityStatus: p.mobility_status,
    adRisk: p.autonomic_dysreflexia_risk, pressureRisk: p.pressure_injury_risk,
    masBaseline: p.mas_baseline ? parseFloat(p.mas_baseline) : null,
    psfsBaseline: p.psfs_baseline, fimAdmission: p.fim_admission_score,
  };
}

async function assembleCareConfig(client: PoolClient, admissionId: string | null): Promise<CareConfigSection | null> {
  if (!admissionId) return null;
  const { rows } = await client.query(
    `SELECT * FROM care_configurations WHERE admission_id = $1`, [admissionId]
  );
  if (rows.length === 0) return null;
  const c = rows[0];
  return {
    catheterizationInterval: c.catheterization_interval_min,
    bowelRoutineInterval: c.bowel_routine_interval_min,
    vitalSignsInterval: c.vital_signs_interval_min,
    positioningInterval: c.positioning_interval_min,
    bpSystolicCritical: c.bp_systolic_critical,
  };
}

async function assembleLogSummary(
  client: PoolClient, table: string, patientId: string,
  startDate: string, endDate: string, admissionId: string | null
): Promise<LogSummarySection> {
  const where = admissionId
    ? `patient_id = $1 AND NOT is_voided AND occurred_at::date BETWEEN $2 AND $3 AND admission_id = $4`
    : `patient_id = $1 AND NOT is_voided AND occurred_at::date BETWEEN $2 AND $3`;
  const params = admissionId ? [patientId, startDate, endDate, admissionId] : [patientId, startDate, endDate];

  const { rows: countRows } = await client.query(
    `SELECT COUNT(*) as c, MIN(occurred_at) as first, MAX(occurred_at) as last FROM ${table} WHERE ${where}`, params
  );
  const { rows: dailyRows } = await client.query(
    `SELECT occurred_at::date as date, COUNT(*) as count FROM ${table} WHERE ${where} GROUP BY occurred_at::date ORDER BY date`, params
  );

  return {
    totalEntries: parseInt(countRows[0].c),
    entriesInRange: parseInt(countRows[0].c),
    firstEntry: countRows[0].first,
    lastEntry: countRows[0].last,
    dailyBreakdown: dailyRows.map((r: any) => ({ date: r.date, count: parseInt(r.count) })),
  };
}

async function assembleVitalSigns(
  client: PoolClient, patientId: string,
  startDate: string, endDate: string, admissionId: string | null
): Promise<VitalSignsSection> {
  const base = await assembleLogSummary(client, 'vital_signs_logs', patientId, startDate, endDate, admissionId);

  const admWhere = admissionId ? ` AND admission_id = $4` : '';
  const params = admissionId ? [patientId, startDate, endDate, admissionId] : [patientId, startDate, endDate];

  const { rows: agg } = await client.query(
    `SELECT
       ROUND(AVG(bp_systolic)) as avg_sys, ROUND(AVG(bp_diastolic)) as avg_dia,
       ROUND(AVG(heart_rate)) as avg_hr, ROUND(AVG(spo2)) as avg_spo2,
       ROUND(AVG(temperature_c)::numeric, 1) as avg_temp, ROUND(AVG(respiratory_rate)) as avg_rr,
       MIN(bp_systolic) as min_sys, MAX(bp_systolic) as max_sys,
       MIN(heart_rate) as min_hr, MAX(heart_rate) as max_hr,
       MIN(spo2) as min_spo2, MAX(spo2) as max_spo2,
       COUNT(*) FILTER (WHERE has_abnormal_values) as abnormal_count
     FROM vital_signs_logs
     WHERE patient_id = $1 AND NOT is_voided AND occurred_at::date BETWEEN $2 AND $3 ${admWhere}`,
    params
  );

  const a = agg[0] || {};

  return {
    ...base,
    averages: {
      bpSystolic: a.avg_sys ? parseInt(a.avg_sys) : null,
      bpDiastolic: a.avg_dia ? parseInt(a.avg_dia) : null,
      heartRate: a.avg_hr ? parseInt(a.avg_hr) : null,
      spo2: a.avg_spo2 ? parseInt(a.avg_spo2) : null,
      tempC: a.avg_temp ? parseFloat(a.avg_temp) : null,
      respiratoryRate: a.avg_rr ? parseInt(a.avg_rr) : null,
    },
    abnormalCount: parseInt(a.abnormal_count || '0'),
    ranges: {
      bpSystolic: a.min_sys ? { min: parseInt(a.min_sys), max: parseInt(a.max_sys) } : null,
      heartRate: a.min_hr ? { min: parseInt(a.min_hr), max: parseInt(a.max_hr) } : null,
      spo2: a.min_spo2 ? { min: parseInt(a.min_spo2), max: parseInt(a.max_spo2) } : null,
    },
  };
}

async function assembleFluidIntake(
  client: PoolClient, patientId: string,
  startDate: string, endDate: string, admissionId: string | null
): Promise<FluidSection> {
  const base = await assembleLogSummary(client, 'fluid_intake_logs', patientId, startDate, endDate, admissionId);

  const admWhere = admissionId ? ` AND admission_id = $4` : '';
  const params = admissionId ? [patientId, startDate, endDate, admissionId] : [patientId, startDate, endDate];

  const { rows: agg } = await client.query(
    `SELECT
       COALESCE(SUM(volume_ml), 0) as total,
       COALESCE(SUM(CASE WHEN route = 'oral' THEN volume_ml ELSE 0 END), 0) as oral,
       COALESCE(SUM(CASE WHEN route = 'iv' THEN volume_ml ELSE 0 END), 0) as iv,
       COALESCE(SUM(CASE WHEN route = 'tube' THEN volume_ml ELSE 0 END), 0) as tube
     FROM fluid_intake_logs
     WHERE patient_id = $1 AND NOT is_voided AND occurred_at::date BETWEEN $2 AND $3 ${admWhere}`,
    params
  );

  const a = agg[0] || {};
  const days = Math.max(1, Math.ceil((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1);

  return {
    ...base,
    totalVolumeMl: parseInt(a.total || '0'),
    dailyAvgMl: Math.round(parseInt(a.total || '0') / days),
    oralMl: parseInt(a.oral || '0'),
    ivMl: parseInt(a.iv || '0'),
    tubeMl: parseInt(a.tube || '0'),
  };
}

async function assembleNutrition(
  client: PoolClient, patientId: string,
  startDate: string, endDate: string, admissionId: string | null
): Promise<NutritionSection> {
  const base = await assembleLogSummary(client, 'nutrition_logs', patientId, startDate, endDate, admissionId);

  const admWhere = admissionId ? ` AND admission_id = $4` : '';
  const params = admissionId ? [patientId, startDate, endDate, admissionId] : [patientId, startDate, endDate];

  const { rows: slotAgg } = await client.query(
    `SELECT meal_slot, ROUND(AVG(percentage_consumed)) as avg_pct, COUNT(*) as cnt
     FROM nutrition_logs
     WHERE patient_id = $1 AND NOT is_voided AND occurred_at::date BETWEEN $2 AND $3 ${admWhere}
     GROUP BY meal_slot ORDER BY CASE meal_slot WHEN 'breakfast' THEN 1 WHEN 'lunch' THEN 2 WHEN 'dinner' THEN 3 ELSE 4 END`,
    params
  );

  const mainMeals = slotAgg.filter((r: any) => ['breakfast', 'lunch', 'dinner'].includes(r.meal_slot));
  const avgMain = mainMeals.length > 0
    ? Math.round(mainMeals.reduce((s: number, r: any) => s + parseInt(r.avg_pct), 0) / mainMeals.length)
    : null;

  return {
    ...base,
    averageMainMealIntake: avgMain,
    mealBreakdown: slotAgg.map((r: any) => ({
      slot: r.meal_slot,
      avgPercent: parseInt(r.avg_pct),
      count: parseInt(r.cnt),
    })),
  };
}

async function assembleMedications(
  client: PoolClient, patientId: string,
  startDate: string, endDate: string, admissionId: string | null
): Promise<MedicationSection> {
  const admWhere = admissionId ? ` AND admission_id = $4` : '';
  const params = admissionId ? [patientId, startDate, endDate, admissionId] : [patientId, startDate, endDate];

  const { rows: admStats } = await client.query(
    `SELECT
       COUNT(*) as total,
       COUNT(*) FILTER (WHERE status = 'given') as given,
       COUNT(*) FILTER (WHERE status = 'missed') as missed,
       COUNT(*) FILTER (WHERE status = 'refused') as refused,
       COUNT(*) FILTER (WHERE status = 'held') as held
     FROM medication_administrations
     WHERE patient_id = $1 AND NOT is_voided AND administered_at::date BETWEEN $2 AND $3 ${admWhere}`,
    params
  );

  const s = admStats[0] || {};
  const total = parseInt(s.total || '0');
  const given = parseInt(s.given || '0');

  // Active medication count
  const { rows: medCount } = await client.query(
    `SELECT COUNT(*) as c FROM medications WHERE patient_id = $1 AND is_active = true`,
    [patientId]
  );

  // Per-medication breakdown
  const { rows: perMed } = await client.query(
    `SELECT m.medication_name, m.dose, m.route::text, m.frequency_type::text,
            COUNT(ma.*) as admin_count,
            COUNT(*) FILTER (WHERE ma.status = 'given') as given_count
     FROM medications m
     LEFT JOIN medication_administrations ma ON m.medication_id = ma.medication_id
       AND ma.administered_at::date BETWEEN $2 AND $3 AND NOT ma.is_voided
     WHERE m.patient_id = $1 ${admissionId ? 'AND m.admission_id = $4' : ''}
     GROUP BY m.medication_id, m.medication_name, m.dose, m.route, m.frequency_type
     ORDER BY m.medication_name`,
    params
  );

  return {
    activeMedications: parseInt(medCount[0]?.c || '0'),
    totalAdministrations: total,
    givenCount: given,
    missedCount: parseInt(s.missed || '0'),
    refusedCount: parseInt(s.refused || '0'),
    heldCount: parseInt(s.held || '0'),
    adherenceRate: total > 0 ? Math.round((given / total) * 100) : null,
    medicationList: perMed.map((m: any) => ({
      name: m.medication_name,
      dose: m.dose,
      route: m.route,
      frequency: m.frequency_type,
      administrations: parseInt(m.admin_count),
      adherence: parseInt(m.admin_count) > 0 ? Math.round((parseInt(m.given_count) / parseInt(m.admin_count)) * 100) : null,
    })),
  };
}

async function assembleTherapy(
  client: PoolClient, patientId: string,
  startDate: string, endDate: string, admissionId: string | null
): Promise<TherapySection> {
  const admWhere = admissionId ? ` AND admission_id = $2` : '';
  const progParams = admissionId ? [patientId, admissionId] : [patientId];

  const { rows: programs } = await client.query(
    `SELECT pp.program_name, pp.status, pp.approved_at,
            u.first_name || ' ' || u.last_name as physiatrist
     FROM physiotherapy_programs pp
     LEFT JOIN users u ON pp.physiatrist_id = u.user_id
     WHERE pp.patient_id = $1 ${admWhere}
     ORDER BY pp.created_at DESC`,
    progParams
  );

  const sessParams = admissionId ? [patientId, startDate, endDate, admissionId] : [patientId, startDate, endDate];
  const sessAdmWhere = admissionId ? ` AND admission_id = $4` : '';

  const { rows: sessStats } = await client.query(
    `SELECT
       COUNT(*) as total,
       COUNT(*) FILTER (WHERE status = 'completed') as completed,
       COUNT(*) FILTER (WHERE status = 'missed') as missed,
       COUNT(*) FILTER (WHERE status = 'cancelled') as cancelled
     FROM program_sessions
     WHERE patient_id = $1 AND scheduled_start::date BETWEEN $2 AND $3 ${sessAdmWhere}`,
    sessParams
  );

  const ss = sessStats[0] || {};
  const totalSess = parseInt(ss.total || '0');
  const completedSess = parseInt(ss.completed || '0');

  return {
    programs: programs.map((p: any) => ({
      name: p.program_name, status: p.status,
      approvedAt: p.approved_at, physiatrist: p.physiatrist,
    })),
    sessionsScheduled: totalSess,
    sessionsCompleted: completedSess,
    sessionsMissed: parseInt(ss.missed || '0'),
    sessionsCancelled: parseInt(ss.cancelled || '0'),
    completionRate: totalSess > 0 ? Math.round((completedSess / totalSess) * 100) : null,
  };
}

async function assembleAssessments(
  client: PoolClient, patientId: string,
  startDate: string, endDate: string, admissionId: string | null
): Promise<AssessmentSection> {
  const admWhere = admissionId ? ` AND ca.admission_id = $4` : '';
  const params = admissionId ? [patientId, startDate, endDate, admissionId] : [patientId, startDate, endDate];

  const { rows } = await client.query(
    `SELECT ca.assessment_type, ca.total_score, ca.purpose, ca.created_at,
            u.first_name || ' ' || u.last_name as assessed_by
     FROM clinical_assessments ca
     JOIN users u ON ca.assessed_by = u.user_id
     WHERE ca.patient_id = $1 AND NOT ca.is_voided
       AND ca.created_at::date BETWEEN $2 AND $3 ${admWhere}
     ORDER BY ca.created_at DESC`,
    params
  );

  return {
    assessments: rows.map((a: any) => ({
      type: a.assessment_type,
      totalScore: a.total_score ? parseFloat(a.total_score) : null,
      assessedBy: a.assessed_by,
      assessedAt: a.created_at,
      purpose: a.purpose,
    })),
  };
}

async function assembleAlerts(
  client: PoolClient, patientId: string,
  startDate: string, endDate: string, admissionId: string | null
): Promise<AlertSection> {
  const admWhere = admissionId ? ` AND admission_id = $4` : '';
  const params = admissionId ? [patientId, startDate, endDate, admissionId] : [patientId, startDate, endDate];

  const { rows: stats } = await client.query(
    `SELECT
       COUNT(*) as total,
       COUNT(*) FILTER (WHERE priority = 'critical') as critical,
       COUNT(*) FILTER (WHERE status = 'resolved') as resolved,
       COUNT(*) FILTER (WHERE status IN ('active', 'acknowledged')) as unresolved
     FROM alerts
     WHERE patient_id = $1 AND created_at::date BETWEEN $2 AND $3 ${admWhere}`,
    params
  );

  const { rows: byType } = await client.query(
    `SELECT alert_type::text as type, COUNT(*) as count FROM alerts
     WHERE patient_id = $1 AND created_at::date BETWEEN $2 AND $3 ${admWhere}
     GROUP BY alert_type ORDER BY count DESC`,
    params
  );

  const { rows: byCare } = await client.query(
    `SELECT care_type, COUNT(*) as count FROM alerts
     WHERE patient_id = $1 AND created_at::date BETWEEN $2 AND $3 ${admWhere} AND care_type IS NOT NULL
     GROUP BY care_type ORDER BY count DESC`,
    params
  );

  const s = stats[0] || {};
  return {
    totalAlerts: parseInt(s.total || '0'),
    criticalAlerts: parseInt(s.critical || '0'),
    resolvedAlerts: parseInt(s.resolved || '0'),
    unresolvedAlerts: parseInt(s.unresolved || '0'),
    byType: byType.map((r: any) => ({ type: r.type, count: parseInt(r.count) })),
    byCareType: byCare.map((r: any) => ({ careType: r.care_type, count: parseInt(r.count) })),
  };
}
