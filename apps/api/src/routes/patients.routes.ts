/**
 * Patient Routes — CRUD + Clinical Profile
 * All inputs validated via Zod schemas.
 */
import { Router, Request, Response } from 'express';
import { requireRole, requireClinicalRole } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { writeAuditLog } from '../middleware/audit';
import {
  ClinicalRole, AuditAction,
  createPatientSchema, searchSchema,
} from '@rehabflow/shared';

export const patientRoutes = Router();

/**
 * GET /patients
 */
patientRoutes.get('/', validate(searchSchema, 'query'), async (req: Request, res: Response) => {
  try {
    const { search, page, limit } = (req as any).validatedQuery;
    const offset = (page - 1) * limit;

    let query = `
      SELECT p.patient_id, p.first_name, p.last_name, p.date_of_birth, p.gender, p.mrn,
             a.admission_id, a.status as admission_status, a.room_id,
             r.room_name, r.default_bed_label
      FROM patients p
      LEFT JOIN admissions a ON p.patient_id = a.patient_id
        AND a.status IN ('intake', 'admitted', 'active_care')
      LEFT JOIN rooms r ON a.room_id = r.room_id
      WHERE p.is_active = true
    `;
    const params: unknown[] = [];
    let paramIdx = 1;

    if (search) {
      query += ` AND (p.first_name ILIKE $${paramIdx} OR p.last_name ILIKE $${paramIdx} OR p.mrn ILIKE $${paramIdx})`;
      params.push(`%${search}%`);
      paramIdx++;
    }

    query += ` ORDER BY p.last_name, p.first_name LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`;
    params.push(limit, offset);

    const { rows } = await req.db!.query(query, params);
    const { rows: countRows } = await req.db!.query('SELECT COUNT(*) FROM patients WHERE is_active = true');

    return res.json({ patients: rows, total: parseInt(countRows[0].count), page, limit });
  } catch (error) {
    console.error('[PATIENTS] List error:', error);
    return res.status(500).json({ error: 'Failed to fetch patients' });
  }
});

/**
 * GET /patients/:id
 */
patientRoutes.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const { rows: patients } = await req.db!.query('SELECT * FROM patients WHERE patient_id = $1', [id]);
    if (patients.length === 0) return res.status(404).json({ error: 'Patient not found' });

    let clinicalProfile = null;
    if (![ClinicalRole.ADMIN, ClinicalRole.RECEPTION].includes(req.user!.role)) {
      const { rows: profiles } = await req.db!.query(
        'SELECT * FROM patient_clinical_profiles WHERE patient_id = $1', [id]);
      clinicalProfile = profiles[0] || null;
    }

    const { rows: admissions } = await req.db!.query(
      `SELECT a.*, r.room_name, r.default_bed_label
       FROM admissions a LEFT JOIN rooms r ON a.room_id = r.room_id
       WHERE a.patient_id = $1 AND a.status IN ('intake','admitted','active_care')
       ORDER BY a.created_at DESC LIMIT 1`, [id]);

    await writeAuditLog(req, {
      action: AuditAction.PHI_ACCESSED, resourceType: 'patient',
      resourceId: id, patientId: id, details: { view: 'patient_profile' },
    });

    return res.json({ patient: patients[0], clinicalProfile, currentAdmission: admissions[0] || null });
  } catch (error) {
    console.error('[PATIENTS] Detail error:', error);
    return res.status(500).json({ error: 'Failed to fetch patient' });
  }
});

/**
 * POST /patients
 */
patientRoutes.post(
  '/',
  requireRole(ClinicalRole.RECEPTION, ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST),
  validate(createPatientSchema),
  async (req: Request, res: Response) => {
    try {
      const {
        firstName, lastName, dateOfBirth, gender, mrn, bloodType,
        primaryLanguage, emergencyContactName, emergencyContactPhone,
        emergencyContactRelation, insuranceProvider, insurancePolicyNumber,
        allergies, notes,
      } = req.body;

      const { rows } = await req.db!.query(
        `INSERT INTO patients (
          tenant_id, first_name, last_name, date_of_birth, gender, mrn,
          blood_type, primary_language, emergency_contact_name,
          emergency_contact_phone, emergency_contact_relation,
          insurance_provider, insurance_policy_number, allergies, notes, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
        RETURNING patient_id`,
        [
          req.tenant!.tenantId, firstName, lastName, dateOfBirth, gender,
          mrn || null, bloodType || null, primaryLanguage,
          emergencyContactName || null, emergencyContactPhone || null,
          emergencyContactRelation || null, insuranceProvider || null,
          insurancePolicyNumber || null, JSON.stringify(allergies),
          notes || null, req.user!.userId,
        ]
      );

      await writeAuditLog(req, {
        action: AuditAction.PATIENT_CREATED, resourceType: 'patient',
        resourceId: rows[0].patient_id, patientId: rows[0].patient_id,
      });

      return res.status(201).json({ patientId: rows[0].patient_id });
    } catch (error: any) {
      if (error.constraint === 'patients_tenant_id_mrn_key')
        return res.status(409).json({ error: 'MRN already exists in this center' });
      console.error('[PATIENTS] Create error:', error);
      return res.status(500).json({ error: 'Failed to create patient' });
    }
  }
);
