/**
 * Tier 2 Log Alert Tests — Incontinence, Fluid, Nutrition
 *
 * Validates clinical alert logic for event-driven logs:
 * - Incontinence frequency patterns
 * - Fluid intake adequacy tracking
 * - Nutrition meal adequacy monitoring
 */
import {
  checkIncontinenceAlerts,
  checkFluidIntakeAlerts,
  checkNutritionAlerts,
  FLUID_TARGET_ML,
  FLUID_MINIMUM_ML,
  NUTRITION_THRESHOLDS,
} from '../../apps/api/src/domain/tier2-log-alerts';

describe('Incontinence Alerts', () => {
  test('Normal single event generates no alerts', () => {
    const alerts = checkIncontinenceAlerts(
      { incontinenceType: 'bladder', severity: 'small' },
      0 // first event
    );
    expect(alerts.length).toBe(0);
  });

  test('High frequency (>4 in 24h) triggers alert', () => {
    const alerts = checkIncontinenceAlerts(
      { incontinenceType: 'bladder', severity: 'small' },
      4 // this will be the 5th
    );
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0].subcategory).toBe('incontinence_frequency');
    expect(alerts[0].priority).toBe('high');
  });

  test('Large bowel incontinence triggers alert', () => {
    const alerts = checkIncontinenceAlerts(
      { incontinenceType: 'bowel', severity: 'large' },
      0
    );
    expect(alerts.some(a => a.subcategory === 'bowel_incontinence_large')).toBe(true);
  });

  test('Combined bladder + bowel triggers alert', () => {
    const alerts = checkIncontinenceAlerts(
      { incontinenceType: 'both', severity: 'moderate' },
      0
    );
    expect(alerts.some(a => a.subcategory === 'dual_incontinence')).toBe(true);
    expect(alerts.find(a => a.subcategory === 'dual_incontinence')?.priority).toBe('high');
  });

  test('Small bladder with low frequency = no alert', () => {
    const alerts = checkIncontinenceAlerts(
      { incontinenceType: 'bladder', severity: 'small' },
      2
    );
    expect(alerts.length).toBe(0);
  });
});

describe('Fluid Intake Alerts', () => {
  test('Default target is 2000mL', () => {
    expect(FLUID_TARGET_ML).toBe(2000);
  });

  test('Minimum is 1500mL', () => {
    expect(FLUID_MINIMUM_ML).toBe(1500);
  });

  test('No alert when adequate intake', () => {
    const alerts = checkFluidIntakeAlerts(1500, 14); // 1500mL by 2pm
    expect(alerts.length).toBe(0);
  });

  test('Low intake at midday triggers medium alert', () => {
    const alerts = checkFluidIntakeAlerts(200, 14); // only 200mL by 2pm
    expect(alerts.some(a => a.subcategory === 'low_fluid_intake')).toBe(true);
    expect(alerts.find(a => a.subcategory === 'low_fluid_intake')?.priority).toBe('medium');
  });

  test('Inadequate total after 6pm triggers high alert', () => {
    const alerts = checkFluidIntakeAlerts(1000, 19); // only 1000mL by 7pm
    expect(alerts.some(a => a.subcategory === 'inadequate_daily_fluid')).toBe(true);
    expect(alerts.find(a => a.subcategory === 'inadequate_daily_fluid')?.priority).toBe('high');
  });

  test('Excessive intake (>3000mL) triggers concern', () => {
    const alerts = checkFluidIntakeAlerts(3200, 15);
    expect(alerts.some(a => a.subcategory === 'high_fluid_intake')).toBe(true);
  });

  test('Early morning with low intake = no alert (too early to judge)', () => {
    const alerts = checkFluidIntakeAlerts(100, 9); // 100mL by 9am, only 1 active hour
    // Should NOT trigger since activeHours < 4
    const lowAlerts = alerts.filter(a => a.subcategory === 'low_fluid_intake');
    expect(lowAlerts.length).toBe(0);
  });
});

describe('Nutrition Alerts', () => {
  test('Good intake (75%) generates no alerts', () => {
    const alerts = checkNutritionAlerts(75, 'lunch', []);
    expect(alerts.length).toBe(0);
  });

  test('Very poor intake (<25%) for main meal triggers alert', () => {
    const alerts = checkNutritionAlerts(10, 'dinner', []);
    expect(alerts.some(a => a.subcategory === 'poor_meal_intake')).toBe(true);
  });

  test('Zero intake for main meal triggers high alert', () => {
    const alerts = checkNutritionAlerts(0, 'breakfast', []);
    expect(alerts.some(a => a.subcategory === 'meal_refused')).toBe(true);
    expect(alerts.find(a => a.subcategory === 'meal_refused')?.priority).toBe('high');
  });

  test('Snack with poor intake does NOT trigger meal alert', () => {
    const alerts = checkNutritionAlerts(10, 'snack', []);
    const mealAlerts = alerts.filter(a => a.subcategory === 'poor_meal_intake');
    expect(mealAlerts.length).toBe(0);
  });

  test('Consecutive poor meals triggers malnutrition risk', () => {
    const recentMeals = [
      { percentage: 25, mealSlot: 'lunch' },
      { percentage: 30, mealSlot: 'breakfast' },
    ];
    // This makes 3 consecutive poor meals (2 recent + current)
    const alerts = checkNutritionAlerts(20, 'dinner', recentMeals);
    expect(alerts.some(a => a.subcategory === 'consecutive_poor_intake')).toBe(true);
    expect(alerts.find(a => a.subcategory === 'consecutive_poor_intake')?.priority).toBe('high');
  });

  test('One poor meal after good ones = no consecutive alert', () => {
    const recentMeals = [
      { percentage: 80, mealSlot: 'lunch' },
      { percentage: 90, mealSlot: 'breakfast' },
    ];
    const alerts = checkNutritionAlerts(20, 'dinner', recentMeals);
    const consecutiveAlerts = alerts.filter(a => a.subcategory === 'consecutive_poor_intake');
    expect(consecutiveAlerts.length).toBe(0);
  });

  test('Threshold values are defined correctly', () => {
    expect(NUTRITION_THRESHOLDS.POOR_INTAKE_PERCENT).toBe(25);
    expect(NUTRITION_THRESHOLDS.INADEQUATE_INTAKE_PERCENT).toBe(50);
    expect(NUTRITION_THRESHOLDS.CONSECUTIVE_POOR_MEALS).toBe(2);
  });
});
