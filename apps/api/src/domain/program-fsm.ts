/**
 * Physiotherapy Program State Machine
 *
 * CRITICAL WORKFLOW — Enforces that only Physiatrists can approve programs.
 * All transitions are validated, audited, and recorded immutably.
 *
 * State machine:
 * draft → pending_approval → approved / rejected / modification_requested / expired
 * modification_requested → draft (resubmission loop)
 * approved → discontinued
 */
import { PoolClient } from 'pg';
import { ProgramStatus, PROGRAM_TRANSITIONS, ClinicalRole, AuditAction } from '@rehabflow/shared';

export interface TransitionRequest {
  programId: string;
  toStatus: ProgramStatus;
  actorUserId: string;
  actorRole: ClinicalRole;
  reason?: string;
}

export interface TransitionResult {
  success: boolean;
  error?: string;
  fromStatus?: ProgramStatus;
  toStatus?: ProgramStatus;
}

/**
 * Validate and execute a program state transition.
 * All validation happens in the application layer + DB constraints.
 */
export async function transitionProgram(
  client: PoolClient,
  request: TransitionRequest
): Promise<TransitionResult> {
  // 1. Get current program state
  const { rows } = await client.query(
    `SELECT program_id, status, patient_id, admission_id, created_by
     FROM physiotherapy_programs WHERE program_id = $1 FOR UPDATE`,
    [request.programId]
  );

  if (rows.length === 0) {
    return { success: false, error: 'Program not found' };
  }

  const program = rows[0];
  const fromStatus = program.status as ProgramStatus;

  // 2. Validate transition is allowed
  const allowedTargets = PROGRAM_TRANSITIONS[fromStatus];
  if (!allowedTargets || !allowedTargets.includes(request.toStatus)) {
    return {
      success: false,
      error: `Transition from '${fromStatus}' to '${request.toStatus}' is not allowed`,
    };
  }

  // 3. Enforce clinical authority rules
  const authError = enforceAuthorityRules(request, fromStatus);
  if (authError) {
    return { success: false, error: authError };
  }

  // 4. Require reason for certain transitions
  if (
    ['rejected', 'modification_requested', 'discontinued'].includes(request.toStatus) &&
    !request.reason
  ) {
    return {
      success: false,
      error: `Reason is required when ${request.toStatus === 'rejected' ? 'rejecting' : request.toStatus === 'discontinued' ? 'discontinuing' : 'requesting modification of'} a program`,
    };
  }

  // 5. Build update fields based on target status
  const updateFields = buildUpdateFields(request);

  // 6. Execute the transition
  await client.query(
    `UPDATE physiotherapy_programs SET
      status = $1,
      ${updateFields.setClauses.join(', ')},
      updated_at = NOW()
     WHERE program_id = $2`,
    [request.toStatus, ...updateFields.values, request.programId]
  );

  // 7. Record immutable transition history
  await client.query(
    `INSERT INTO program_state_transitions
      (tenant_id, program_id, from_status, to_status, transitioned_by, reason)
     SELECT tenant_id, program_id, $1, $2, $3, $4
     FROM physiotherapy_programs WHERE program_id = $5`,
    [fromStatus, request.toStatus, request.actorUserId, request.reason || null, request.programId]
  );

  return {
    success: true,
    fromStatus,
    toStatus: request.toStatus,
  };
}

/**
 * Enforce clinical authority rules for transitions.
 * Returns error message if rules violated, null if OK.
 */
function enforceAuthorityRules(
  request: TransitionRequest,
  fromStatus: ProgramStatus
): string | null {
  const { toStatus, actorRole } = request;

  // CRITICAL: Only Physiatrist can approve programs
  if (toStatus === ProgramStatus.APPROVED && actorRole !== ClinicalRole.PHYSIATRIST) {
    return 'AUTHORITY_VIOLATION: Only a Physiatrist can approve physiotherapy programs';
  }

  // Only Physiatrist can reject
  if (toStatus === ProgramStatus.REJECTED && actorRole !== ClinicalRole.PHYSIATRIST) {
    return 'AUTHORITY_VIOLATION: Only a Physiatrist can reject programs';
  }

  // Only Physiatrist can request modifications
  if (toStatus === ProgramStatus.MODIFICATION_REQUESTED && actorRole !== ClinicalRole.PHYSIATRIST) {
    return 'AUTHORITY_VIOLATION: Only a Physiatrist can request program modifications';
  }

  // Only Physiatrist can discontinue
  if (toStatus === ProgramStatus.DISCONTINUED && actorRole !== ClinicalRole.PHYSIATRIST) {
    return 'AUTHORITY_VIOLATION: Only a Physiatrist can discontinue programs';
  }

  // Submission to pending: Physiotherapist or Physiatrist
  if (
    toStatus === ProgramStatus.PENDING_APPROVAL &&
    ![ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST].includes(actorRole)
  ) {
    return 'Only Physiotherapists or Physiatrists can submit programs for approval';
  }

  // Draft creation: Physiotherapist or Physiatrist
  if (
    toStatus === ProgramStatus.DRAFT &&
    fromStatus === ProgramStatus.MODIFICATION_REQUESTED &&
    ![ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST].includes(actorRole)
  ) {
    return 'Only Physiotherapists or Physiatrists can resubmit modified programs';
  }

  return null;
}

/**
 * Build SQL update fields based on target status.
 */
function buildUpdateFields(request: TransitionRequest): {
  setClauses: string[];
  values: unknown[];
} {
  const setClauses: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 2; // $1 = toStatus, last param = programId

  switch (request.toStatus) {
    case ProgramStatus.PENDING_APPROVAL:
      setClauses.push(`submitted_at = NOW()`);
      break;

    case ProgramStatus.APPROVED:
      setClauses.push(`physiatrist_id = $${paramIndex}`);
      values.push(request.actorUserId);
      paramIndex++;
      setClauses.push(`approved_at = NOW()`);
      break;

    case ProgramStatus.REJECTED:
      setClauses.push(`rejected_at = NOW()`);
      setClauses.push(`rejection_reason = $${paramIndex}`);
      values.push(request.reason);
      paramIndex++;
      break;

    case ProgramStatus.MODIFICATION_REQUESTED:
      setClauses.push(`modification_notes = $${paramIndex}`);
      values.push(request.reason);
      paramIndex++;
      break;

    case ProgramStatus.DISCONTINUED:
      setClauses.push(`discontinued_at = NOW()`);
      break;

    case ProgramStatus.EXPIRED:
      setClauses.push(`expired_at = NOW()`);
      break;
  }

  // Default: at least update the timestamp
  if (setClauses.length === 0) {
    setClauses.push('updated_at = NOW()');
  }

  return { setClauses, values };
}
