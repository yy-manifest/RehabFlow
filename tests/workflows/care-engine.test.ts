/**
 * Care Engine Tests — Interval calculation and escalation
 *
 * Tests the core clinical logic:
 * - Timer calculation: Next Due = Last occurred_at + Interval
 * - First Due = Admission activated_at + Interval
 * - Escalation levels based on minutes from due
 * - AD detection thresholds
 * - UTI risk pattern detection
 */
import {
  calculateNextDue,
  getEscalationLevel,
  checkVitalSignAlerts,
  checkCatheterAlerts,
} from '../../apps/api/src/domain/care-engine';

describe('Care Engine — Timer Calculation', () => {
  test('Next due = last occurred + interval (basic)', () => {
    const lastOccurred = new Date('2026-04-23T10:00:00Z');
    const activated = new Date('2026-04-20T08:00:00Z');
    const intervalMin = 240; // 4 hours

    const nextDue = calculateNextDue(lastOccurred, activated, intervalMin);
    expect(nextDue).toEqual(new Date('2026-04-23T14:00:00Z'));
  });

  test('First due = activation time + interval when no prior log', () => {
    const activated = new Date('2026-04-23T08:00:00Z');
    const intervalMin = 240;

    const nextDue = calculateNextDue(null, activated, intervalMin);
    expect(nextDue).toEqual(new Date('2026-04-23T12:00:00Z'));
  });

  test('Bowel routine uses 24h interval', () => {
    const lastOccurred = new Date('2026-04-22T09:00:00Z');
    const activated = new Date('2026-04-20T08:00:00Z');
    const intervalMin = 1440; // 24 hours

    const nextDue = calculateNextDue(lastOccurred, activated, intervalMin);
    expect(nextDue).toEqual(new Date('2026-04-23T09:00:00Z'));
  });
});

describe('Care Engine — Escalation Levels', () => {
  test('Before due = ok', () => {
    expect(getEscalationLevel(-30)).toBe('ok');
    expect(getEscalationLevel(-16)).toBe('ok');
  });

  test('-15 minutes = reminder', () => {
    expect(getEscalationLevel(-15)).toBe('reminder');
    expect(getEscalationLevel(-5)).toBe('reminder');
  });

  test('0 minutes (due) = due', () => {
    expect(getEscalationLevel(0)).toBe('due');
    expect(getEscalationLevel(15)).toBe('due');
    expect(getEscalationLevel(29)).toBe('due');
  });

  test('+30 minutes = overdue', () => {
    expect(getEscalationLevel(30)).toBe('overdue');
    expect(getEscalationLevel(45)).toBe('overdue');
    expect(getEscalationLevel(59)).toBe('overdue');
  });

  test('+60 minutes = critical', () => {
    expect(getEscalationLevel(60)).toBe('critical');
    expect(getEscalationLevel(120)).toBe('critical');
    expect(getEscalationLevel(1000)).toBe('critical');
  });
});

describe('Care Engine — Vital Sign Alerts', () => {
  test('AD detection: BP >= 150 with T4 injury', () => {
    const alerts = checkVitalSignAlerts(
      { bp_systolic: 155 },
      { injury_level: 'T4', autonomic_dysreflexia_risk: true }
    );
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0].alertType).toBe('abnormal_vitals');
    expect(alerts[0].priority).toBe('critical');
    expect(alerts[0].details).toContain('Autonomic Dysreflexia');
  });

  test('No AD alert for BP 140 (below threshold)', () => {
    const alerts = checkVitalSignAlerts(
      { bp_systolic: 140 },
      { injury_level: 'T4', autonomic_dysreflexia_risk: true }
    );
    const adAlerts = alerts.filter(a => a.details.includes('Autonomic'));
    expect(adAlerts.length).toBe(0);
  });

  test('No AD alert for L3 injury (below T6)', () => {
    const alerts = checkVitalSignAlerts(
      { bp_systolic: 160 },
      { injury_level: 'L3', autonomic_dysreflexia_risk: false }
    );
    const adAlerts = alerts.filter(a => a.details.includes('Autonomic'));
    expect(adAlerts.length).toBe(0);
  });

  test('Critical SpO2 < 90 triggers alert', () => {
    const alerts = checkVitalSignAlerts(
      { spo2: 85 },
      { injury_level: 'C5', autonomic_dysreflexia_risk: true }
    );
    expect(alerts.some(a => a.details.includes('SpO2'))).toBe(true);
  });
});

describe('Care Engine — Catheter Alerts', () => {
  test('High volume > 500mL triggers retention alert', () => {
    const alerts = checkCatheterAlerts({
      volume_ml: 550,
      symptoms_noted: false,
    });
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0].details).toContain('High catheter volume');
  });

  test('UTI risk pattern triggers alert', () => {
    const alerts = checkCatheterAlerts({
      volume_ml: 300,
      appearance: 'cloudy',
      odor: 'foul',
      symptoms_noted: true,
    });
    expect(alerts.some(a => a.details.includes('UTI'))).toBe(true);
  });

  test('Normal catheterization triggers no alerts', () => {
    const alerts = checkCatheterAlerts({
      volume_ml: 350,
      appearance: 'clear',
      odor: 'normal',
      symptoms_noted: false,
    });
    expect(alerts.length).toBe(0);
  });
});
