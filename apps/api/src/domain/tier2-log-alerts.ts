/**
 * Tier 2 Log Clinical Alerts — Incontinence, Fluid, Nutrition
 *
 * These are event-driven logs (not interval-driven) but still
 * generate clinical alerts based on patterns and thresholds.
 *
 * Incontinence: Pattern detection (frequency, severity escalation)
 * Fluid Intake: Hydration tracking, inadequate intake warnings
 * Nutrition: Meal adequacy monitoring, malnutrition risk
 */

export interface LogAlert {
  alertType: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  subcategory: string;
  details: string;
}

// ============================================================
// Incontinence Alerts
// ============================================================

/**
 * Check incontinence event for pattern-based alerts.
 * Frequency tracking is done per shift/24h window.
 */
export function checkIncontinenceAlerts(
  event: {
    incontinenceType: string;
    severity: string;
  },
  recentCount24h: number
): LogAlert[] {
  const alerts: LogAlert[] = [];

  // High-frequency incontinence (>4 episodes in 24h)
  if (recentCount24h >= 4) {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'high',
      subcategory: 'incontinence_frequency',
      details: `${recentCount24h + 1} incontinence episodes in 24 hours — review bladder/bowel management plan`,
    });
  }

  // Large bowel incontinence — always notify supervisor
  if (event.incontinenceType === 'bowel' && event.severity === 'large') {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'medium',
      subcategory: 'bowel_incontinence_large',
      details: 'Large bowel incontinence event — consider bowel routine adjustment',
    });
  }

  // Combined bladder + bowel — escalation concern
  if (event.incontinenceType === 'both') {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'high',
      subcategory: 'dual_incontinence',
      details: 'Combined bladder and bowel incontinence — review continence management',
    });
  }

  return alerts;
}

// ============================================================
// Fluid Intake Alerts
// ============================================================

/** Default daily fluid target for SCI patients (mL) */
export const FLUID_TARGET_ML = 2000;

/** Minimum adequate intake threshold (mL per 24h) */
export const FLUID_MINIMUM_ML = 1500;

/**
 * Check fluid intake against daily targets.
 * SCI patients need adequate hydration for UTI prevention and bowel management.
 */
export function checkFluidIntakeAlerts(
  totalIntake24hMl: number,
  currentHour: number
): LogAlert[] {
  const alerts: LogAlert[] = [];

  // Pro-rate expected intake by time of day (8am-10pm = active hours)
  const activeHours = Math.max(0, Math.min(currentHour - 8, 14));
  const expectedByNow = (FLUID_TARGET_ML / 14) * activeHours;

  // Less than 50% of expected by current time
  if (activeHours >= 4 && totalIntake24hMl < expectedByNow * 0.5) {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'medium',
      subcategory: 'low_fluid_intake',
      details: `Fluid intake ${totalIntake24hMl}mL is below 50% of expected (${Math.round(expectedByNow)}mL by ${currentHour}:00). Target: ${FLUID_TARGET_ML}mL/day`,
    });
  }

  // After 6pm with less than minimum
  if (currentHour >= 18 && totalIntake24hMl < FLUID_MINIMUM_ML) {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'high',
      subcategory: 'inadequate_daily_fluid',
      details: `Daily fluid intake only ${totalIntake24hMl}mL at ${currentHour}:00. Minimum: ${FLUID_MINIMUM_ML}mL. Risk: UTI, constipation, dehydration`,
    });
  }

  // Excessive IV fluid (>3000mL) — possible fluid overload concern
  if (totalIntake24hMl > 3000) {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'medium',
      subcategory: 'high_fluid_intake',
      details: `Total fluid intake ${totalIntake24hMl}mL exceeds 3000mL — monitor for fluid overload signs`,
    });
  }

  return alerts;
}

// ============================================================
// Nutrition Alerts
// ============================================================

/** Meal adequacy thresholds */
export const NUTRITION_THRESHOLDS = {
  /** Below this % = poor intake */
  POOR_INTAKE_PERCENT: 25,
  /** Below this % = inadequate intake */
  INADEQUATE_INTAKE_PERCENT: 50,
  /** Number of consecutive poor meals before alert */
  CONSECUTIVE_POOR_MEALS: 2,
};

/**
 * Check nutrition adequacy and generate alerts.
 * SCI patients are at high risk for malnutrition due to
 * neurogenic bowel, medication side effects, and reduced appetite.
 */
export function checkNutritionAlerts(
  percentageConsumed: number,
  mealSlot: string,
  recentMeals: { percentage: number; mealSlot: string }[]
): LogAlert[] {
  const alerts: LogAlert[] = [];

  // Very poor intake (<25%) for any main meal
  if (
    percentageConsumed < NUTRITION_THRESHOLDS.POOR_INTAKE_PERCENT &&
    ['breakfast', 'lunch', 'dinner'].includes(mealSlot)
  ) {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'medium',
      subcategory: 'poor_meal_intake',
      details: `Only ${percentageConsumed}% of ${mealSlot} consumed — assess for nausea, pain, or appetite issues`,
    });
  }

  // Consecutive poor meals
  const recentPoorCount = recentMeals.filter(
    (m) => m.percentage < NUTRITION_THRESHOLDS.INADEQUATE_INTAKE_PERCENT
  ).length;

  if (recentPoorCount >= NUTRITION_THRESHOLDS.CONSECUTIVE_POOR_MEALS) {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'high',
      subcategory: 'consecutive_poor_intake',
      details: `${recentPoorCount + 1} consecutive meals with <${NUTRITION_THRESHOLDS.INADEQUATE_INTAKE_PERCENT}% intake — malnutrition risk, consider dietitian referral`,
    });
  }

  // Zero intake for a main meal
  if (percentageConsumed === 0 && ['breakfast', 'lunch', 'dinner'].includes(mealSlot)) {
    alerts.push({
      alertType: 'abnormal_findings',
      priority: 'high',
      subcategory: 'meal_refused',
      details: `${mealSlot} completely refused/not consumed — document reason and notify supervising nurse`,
    });
  }

  return alerts;
}
