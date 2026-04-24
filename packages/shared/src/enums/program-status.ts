/**
 * Physiotherapy program approval state machine.
 * draft → pending_approval → approved / rejected / modification_requested / expired
 * approved → discontinued
 *
 * CRITICAL: Only Physiatrist can transition to 'approved'.
 * DB enforced via CHECK constraint + physiatrist_id NOT NULL on approved.
 */
export enum ProgramStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  MODIFICATION_REQUESTED = 'modification_requested',
  EXPIRED = 'expired',
  DISCONTINUED = 'discontinued',
}

/** Valid state transitions */
export const PROGRAM_TRANSITIONS: Record<ProgramStatus, ProgramStatus[]> = {
  [ProgramStatus.DRAFT]: [ProgramStatus.PENDING_APPROVAL],
  [ProgramStatus.PENDING_APPROVAL]: [
    ProgramStatus.APPROVED,
    ProgramStatus.REJECTED,
    ProgramStatus.MODIFICATION_REQUESTED,
    ProgramStatus.EXPIRED,
  ],
  [ProgramStatus.APPROVED]: [ProgramStatus.DISCONTINUED],
  [ProgramStatus.REJECTED]: [], // Terminal
  [ProgramStatus.MODIFICATION_REQUESTED]: [ProgramStatus.DRAFT],
  [ProgramStatus.EXPIRED]: [], // Terminal
  [ProgramStatus.DISCONTINUED]: [], // Terminal
};

export enum SessionStatus {
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  MISSED = 'missed',
  NO_SHOW = 'no_show',
}

export enum SessionType {
  PHYSIOTHERAPY = 'physiotherapy',
  REASSESSMENT = 'reassessment',
  CONSULTATION = 'consultation',
  MOBILITY_TRAINING = 'mobility_training',
  TRANSFER_TRAINING = 'transfer_training',
  OTHER = 'other',
}
