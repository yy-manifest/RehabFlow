/**
 * Report HTML Renderer — Generates printable HTML-first output
 *
 * Clean, structured, print-optimized HTML.
 * No external dependencies — inline CSS for portability.
 * Suitable for browser print / PDF conversion.
 */
import { ReportData } from './report-assembler';

/**
 * Render a full patient report as printable HTML.
 */
export function renderReportHtml(data: ReportData): string {
  const { meta, patient, admission, sciProfile, careConfiguration } = data;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>RehabFlow — ${capitalize(meta.reportType)} Report — ${patient.name}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; font-size: 11px; color: #1a1a1a; line-height: 1.5; padding: 20px; }
    @media print { body { padding: 0; font-size: 10px; } .no-print { display: none; } @page { margin: 15mm; size: A4; } }
    h1 { font-size: 18px; margin-bottom: 4px; color: #1e3a5f; }
    h2 { font-size: 14px; margin: 16px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #1e3a5f; color: #1e3a5f; }
    h3 { font-size: 12px; margin: 10px 0 4px; color: #333; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #1e3a5f; padding-bottom: 10px; margin-bottom: 16px; }
    .header-left { flex: 1; }
    .header-right { text-align: right; font-size: 10px; color: #666; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; }
    .meta-grid dt { font-weight: 600; color: #555; }
    .meta-grid dd { margin: 0; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 10px; }
    th, td { padding: 4px 8px; text-align: left; border: 1px solid #ddd; }
    th { background: #f5f5f5; font-weight: 600; color: #333; }
    tr:nth-child(even) { background: #fafafa; }
    .stat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin: 8px 0; }
    .stat-box { border: 1px solid #ddd; border-radius: 6px; padding: 8px; text-align: center; }
    .stat-value { font-size: 20px; font-weight: 700; color: #1e3a5f; }
    .stat-label { font-size: 9px; color: #888; text-transform: uppercase; }
    .risk-flag { display: inline-block; padding: 2px 8px; border-radius: 3px; font-size: 10px; font-weight: 600; margin: 2px 0; }
    .risk-high { background: #fee2e2; color: #991b1b; }
    .risk-med { background: #fef3c7; color: #92400e; }
    .risk-low { background: #d1fae5; color: #065f46; }
    .bar { height: 8px; border-radius: 4px; background: #e5e7eb; overflow: hidden; margin: 4px 0; }
    .bar-fill { height: 100%; border-radius: 4px; }
    .bar-green { background: #22c55e; }
    .bar-yellow { background: #eab308; }
    .bar-red { background: #ef4444; }
    .footer { margin-top: 24px; padding-top: 8px; border-top: 1px solid #ddd; font-size: 9px; color: #999; display: flex; justify-content: space-between; }
    .section { page-break-inside: avoid; margin-bottom: 12px; }
  </style>
</head>
<body>

<div class="header">
  <div class="header-left">
    <h1>RehabFlow — ${capitalize(meta.reportType)} Report</h1>
    <p style="font-size: 13px; color: #555;">
      <strong>${patient.name}</strong>
      ${patient.mrn ? `&nbsp;|&nbsp;MRN: ${patient.mrn}` : ''}
      &nbsp;|&nbsp;DOB: ${formatDate(patient.dateOfBirth)}
    </p>
  </div>
  <div class="header-right">
    <p><strong>Report Period:</strong> ${formatDate(meta.startDate)} — ${formatDate(meta.endDate)}</p>
    <p>Generated: ${formatDateTime(meta.generatedAt)}</p>
    <p>Report ID: ${meta.reportId.slice(0, 8)}</p>
  </div>
</div>

<!-- PATIENT & ADMISSION -->
<div class="section">
  <h2>Patient & Admission</h2>
  <div class="meta-grid">
    <dt>Blood Type</dt><dd>${patient.bloodType || '—'}</dd>
    <dt>Allergies</dt><dd>${patient.allergies.length > 0 ? `<span class="risk-flag risk-high">${patient.allergies.join(', ')}</span>` : 'None reported'}</dd>
    <dt>Insurance</dt><dd>${patient.insuranceProvider || '—'}</dd>
    <dt>Emergency Contact</dt><dd>${patient.emergencyContact || '—'} ${patient.emergencyPhone ? `(${patient.emergencyPhone})` : ''}</dd>
    <dt>Admission Status</dt><dd>${capitalize(admission.status)}</dd>
    <dt>Room</dt><dd>${admission.roomName || '—'}</dd>
    <dt>Admitted</dt><dd>${admission.admittedAt ? formatDateTime(admission.admittedAt) : '—'}</dd>
    <dt>Length of Stay</dt><dd>${admission.lengthOfStayDays ? `${admission.lengthOfStayDays} days` : '—'}</dd>
    ${admission.dischargedAt ? `<dt>Discharged</dt><dd>${formatDateTime(admission.dischargedAt)}</dd>` : ''}
  </div>
</div>

<!-- SCI PROFILE -->
${sciProfile ? `
<div class="section">
  <h2>SCI Clinical Profile</h2>
  <div class="meta-grid">
    <dt>Injury Level</dt><dd><strong>${sciProfile.injuryLevel}</strong> ${capitalize(sciProfile.completeness)}</dd>
    <dt>ASIA Grade</dt><dd><strong>${sciProfile.asiaGrade}</strong></dd>
    <dt>Bladder Management</dt><dd>${formatEnum(sciProfile.bladderManagement)}</dd>
    <dt>Bowel Management</dt><dd>${formatEnum(sciProfile.bowelManagement)}</dd>
    ${sciProfile.fimAdmission ? `<dt>FIM at Admission</dt><dd>${sciProfile.fimAdmission}</dd>` : ''}
    ${sciProfile.masBaseline !== null ? `<dt>MAS Baseline</dt><dd>${sciProfile.masBaseline}</dd>` : ''}
  </div>
  ${sciProfile.adRisk ? '<span class="risk-flag risk-high">⚠ Autonomic Dysreflexia Risk</span>' : ''}
  ${sciProfile.pressureRisk ? '<span class="risk-flag risk-med">⚠ Pressure Injury Risk</span>' : ''}
</div>
` : ''}

<!-- VITAL SIGNS -->
<div class="section">
  <h2>Vital Signs (${data.vitalSigns.entriesInRange} entries)</h2>
  ${data.vitalSigns.entriesInRange > 0 ? `
  <div class="stat-grid">
    ${statBox('BP (avg)', data.vitalSigns.averages.bpSystolic && data.vitalSigns.averages.bpDiastolic ? `${data.vitalSigns.averages.bpSystolic}/${data.vitalSigns.averages.bpDiastolic}` : '—')}
    ${statBox('HR (avg)', data.vitalSigns.averages.heartRate ? `${data.vitalSigns.averages.heartRate} bpm` : '—')}
    ${statBox('SpO2 (avg)', data.vitalSigns.averages.spo2 ? `${data.vitalSigns.averages.spo2}%` : '—')}
    ${statBox('Temp (avg)', data.vitalSigns.averages.tempC ? `${data.vitalSigns.averages.tempC}°C` : '—')}
    ${statBox('Abnormal', `${data.vitalSigns.abnormalCount}`, data.vitalSigns.abnormalCount > 0 ? 'risk-high' : 'risk-low')}
  </div>
  ` : '<p style="color:#999">No vital signs recorded in this period</p>'}
</div>

<!-- CARE LOGS -->
<div class="section">
  <h2>Care Documentation</h2>
  <table>
    <thead><tr><th>Log Type</th><th>Entries</th><th>First</th><th>Last</th></tr></thead>
    <tbody>
      ${logRow('Catheterization', data.catheterization)}
      ${logRow('Bowel Routine', data.bowelRoutine)}
      ${logRow('ADL / Positioning', data.adlCare)}
      ${logRow('Incontinence', data.incontinence)}
    </tbody>
  </table>
</div>

<!-- FLUID INTAKE -->
<div class="section">
  <h2>Fluid Intake</h2>
  <div class="stat-grid">
    ${statBox('Total', `${data.fluidIntake.totalVolumeMl} mL`)}
    ${statBox('Daily Avg', `${data.fluidIntake.dailyAvgMl} mL`)}
    ${statBox('Oral', `${data.fluidIntake.oralMl} mL`)}
    ${statBox('IV', `${data.fluidIntake.ivMl} mL`)}
  </div>
</div>

<!-- NUTRITION -->
<div class="section">
  <h2>Nutrition</h2>
  ${data.nutrition.averageMainMealIntake !== null ? `
  <p>Average main meal intake: <strong>${data.nutrition.averageMainMealIntake}%</strong></p>
  <div class="bar"><div class="bar-fill ${data.nutrition.averageMainMealIntake >= 75 ? 'bar-green' : data.nutrition.averageMainMealIntake >= 50 ? 'bar-yellow' : 'bar-red'}" style="width:${data.nutrition.averageMainMealIntake}%"></div></div>
  ${data.nutrition.mealBreakdown.length > 0 ? `
  <table>
    <thead><tr><th>Meal</th><th>Avg Intake</th><th>Entries</th></tr></thead>
    <tbody>${data.nutrition.mealBreakdown.map(m => `<tr><td>${capitalize(m.slot)}</td><td>${m.avgPercent}%</td><td>${m.count}</td></tr>`).join('')}</tbody>
  </table>` : ''}
  ` : '<p style="color:#999">No nutrition data recorded</p>'}
</div>

<!-- MEDICATIONS -->
<div class="section">
  <h2>Medications</h2>
  <div class="stat-grid">
    ${statBox('Active Meds', `${data.medications.activeMedications}`)}
    ${statBox('Administered', `${data.medications.givenCount}`)}
    ${statBox('Missed', `${data.medications.missedCount}`, data.medications.missedCount > 0 ? 'risk-med' : '')}
    ${statBox('Adherence', data.medications.adherenceRate !== null ? `${data.medications.adherenceRate}%` : '—',
      data.medications.adherenceRate !== null && data.medications.adherenceRate < 80 ? 'risk-high' : '')}
  </div>
  ${data.medications.medicationList.length > 0 ? `
  <table>
    <thead><tr><th>Medication</th><th>Dose</th><th>Route</th><th>Frequency</th><th>Admin</th><th>Adherence</th></tr></thead>
    <tbody>${data.medications.medicationList.map(m => `
      <tr><td>${m.name}</td><td>${m.dose}</td><td>${m.route}</td><td>${m.frequency}</td><td>${m.administrations}</td><td>${m.adherence !== null ? m.adherence + '%' : '—'}</td></tr>
    `).join('')}</tbody>
  </table>` : ''}
</div>

<!-- THERAPY -->
<div class="section">
  <h2>Therapy</h2>
  <div class="stat-grid">
    ${statBox('Sessions', `${data.therapy.sessionsCompleted}/${data.therapy.sessionsScheduled}`)}
    ${statBox('Completion', data.therapy.completionRate !== null ? `${data.therapy.completionRate}%` : '—')}
    ${statBox('Missed', `${data.therapy.sessionsMissed}`, data.therapy.sessionsMissed > 0 ? 'risk-med' : '')}
  </div>
  ${data.therapy.programs.length > 0 ? `
  <table>
    <thead><tr><th>Program</th><th>Status</th><th>Approved</th><th>Physiatrist</th></tr></thead>
    <tbody>${data.therapy.programs.map(p => `
      <tr><td>${p.name}</td><td>${capitalize(p.status)}</td><td>${p.approvedAt ? formatDate(p.approvedAt) : '—'}</td><td>${p.physiatrist || '—'}</td></tr>
    `).join('')}</tbody>
  </table>` : ''}
</div>

<!-- ASSESSMENTS -->
${data.assessments.assessments.length > 0 ? `
<div class="section">
  <h2>Clinical Assessments</h2>
  <table>
    <thead><tr><th>Type</th><th>Score</th><th>Purpose</th><th>Assessed By</th><th>Date</th></tr></thead>
    <tbody>${data.assessments.assessments.map(a => `
      <tr><td>${a.type}</td><td>${a.totalScore ?? '—'}</td><td>${capitalize(a.purpose || '')}</td><td>${a.assessedBy}</td><td>${formatDate(a.assessedAt)}</td></tr>
    `).join('')}</tbody>
  </table>
</div>` : ''}

<!-- ALERTS -->
<div class="section">
  <h2>Alerts & Escalations</h2>
  <div class="stat-grid">
    ${statBox('Total', `${data.alerts.totalAlerts}`)}
    ${statBox('Critical', `${data.alerts.criticalAlerts}`, data.alerts.criticalAlerts > 0 ? 'risk-high' : '')}
    ${statBox('Resolved', `${data.alerts.resolvedAlerts}`)}
    ${statBox('Unresolved', `${data.alerts.unresolvedAlerts}`, data.alerts.unresolvedAlerts > 0 ? 'risk-med' : '')}
  </div>
</div>

<div class="footer">
  <span>RehabFlow — SCI Rehabilitation Platform</span>
  <span>Content hash: ${meta.contentHash.slice(0, 16)}...</span>
  <span>CONFIDENTIAL — Contains PHI</span>
</div>

</body>
</html>`;
}

// ============================================================
// Helpers
// ============================================================

function capitalize(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDate(d: string | null): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDateTime(d: string): string {
  return new Date(d).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatEnum(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function statBox(label: string, value: string, flagClass?: string): string {
  return `<div class="stat-box ${flagClass || ''}"><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`;
}

function logRow(label: string, section: { entriesInRange: number; firstEntry: string | null; lastEntry: string | null }): string {
  return `<tr><td>${label}</td><td>${section.entriesInRange}</td><td>${section.firstEntry ? formatDateTime(section.firstEntry) : '—'}</td><td>${section.lastEntry ? formatDateTime(section.lastEntry) : '—'}</td></tr>`;
}
