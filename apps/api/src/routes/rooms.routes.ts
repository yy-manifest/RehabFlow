/**
 * Room Routes — Room CRUD and availability
 * All inputs validated via Zod schemas.
 */
import { Router, Request, Response } from 'express';
import { requireRole } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { ClinicalRole, createRoomSchema } from '@rehabflow/shared';

export const roomRoutes = Router();

roomRoutes.get('/', async (req: Request, res: Response) => {
  try {
    const { rows } = await req.db!.query(
      `SELECT r.*, p.first_name || ' ' || p.last_name as patient_name, a.admission_id
       FROM rooms r
       LEFT JOIN admissions a ON r.room_id = a.room_id AND a.status IN ('intake','admitted','active_care')
       LEFT JOIN patients p ON a.patient_id = p.patient_id
       ORDER BY r.room_name`
    );
    return res.json({ rooms: rows });
  } catch (error) {
    console.error('[ROOMS] List error:', error);
    return res.status(500).json({ error: 'Failed to fetch rooms' });
  }
});

roomRoutes.post(
  '/',
  requireRole(ClinicalRole.ADMIN),
  validate(createRoomSchema),
  async (req: Request, res: Response) => {
    try {
      const { roomName, defaultBedLabel, floor, ward, notes } = req.body;
      const { rows } = await req.db!.query(
        `INSERT INTO rooms (tenant_id, room_name, default_bed_label, floor, ward, notes)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING room_id`,
        [req.tenant!.tenantId, roomName, defaultBedLabel || null, floor || null, ward || null, notes || null]
      );
      return res.status(201).json({ roomId: rows[0].room_id });
    } catch (error: any) {
      if (error.constraint) return res.status(409).json({ error: 'Room name already exists' });
      return res.status(500).json({ error: 'Failed to create room' });
    }
  }
);
