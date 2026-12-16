import type { SQLiteDatabase } from 'expo-sqlite';

import type { Settings, SalaryType, WorkSchedule, ShiftPattern, HourlyLeavePolicy } from '../domain/payroll/types.ts';
import { HOURLY_LEAVE_POLICY } from '../domain/payroll/types.ts';

type SettingsRow = {
  salary_minor: number;
  salary_type: string;
  payday: string;
  bes_enabled: number;
  bes_rate_bp: number;
  work_schedule: string;
  shift_pattern: string;
  start_date: string | null;
  setup_completed: number;
  hourly_leave_policy: string | null;
  weekday_overtime_rate_bp: number | null;
  holiday_overtime_rate_bp: number | null;
  weekday_extra_bp: number | null;
  rest_day_extra_bp: number | null;
  holiday_extra_bp: number | null;
  annual_leave_opening_days?: number | null;
  annual_leave_opening_as_of?: string | null;
  annual_leave_min20?: number | null;
  annual_leave_opening_set_at?: string | null;
};

function rowToSettings(row: SettingsRow): Settings {
  const hlp = row.hourly_leave_policy;
  const hourlyLeavePolicy: HourlyLeavePolicy =
    hlp === HOURLY_LEAVE_POLICY.OVERTIME_FIRST ? HOURLY_LEAVE_POLICY.OVERTIME_FIRST : HOURLY_LEAVE_POLICY.BASE_PAY;
  return {
    salaryMinor: row.salary_minor,
    salaryType: row.salary_type as SalaryType,
    payday: row.payday,
    besEnabled: row.bes_enabled === 1,
    besRateBp: row.bes_rate_bp,
    workSchedule: row.work_schedule as WorkSchedule,
    shiftPattern: row.shift_pattern as ShiftPattern,
    startDate: row.start_date,
    setupCompleted: row.setup_completed === 1,
    hourlyLeavePolicy,
    weekdayExtraBp: row.weekday_extra_bp ?? Math.max(0, (row.weekday_overtime_rate_bp ?? 15000) - 10000),
    restDayExtraBp: row.rest_day_extra_bp ?? 10000,
    holidayExtraBp: row.holiday_extra_bp ?? 10000,
    annualLeaveOpeningDays: row.annual_leave_opening_days ?? null,
    annualLeaveOpeningAsOf: row.annual_leave_opening_as_of ?? null,
    annualLeaveMinimum20: row.annual_leave_min20 === 1,
    annualLeaveOpeningSetAt: row.annual_leave_opening_set_at ?? null,
  };
}

export async function getSettings(database: SQLiteDatabase): Promise<Settings> {
  const row = await database.getFirstAsync<SettingsRow>('SELECT * FROM settings WHERE id = 1;');
  if (!row) throw new Error('Ayarlar bulunamadı.');
  return rowToSettings(row);
}

export async function updateSettings(database: SQLiteDatabase, patch: Partial<Settings>): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (patch.salaryMinor !== undefined) { sets.push('salary_minor = ?'); values.push(patch.salaryMinor); }
  if (patch.salaryType !== undefined) { sets.push('salary_type = ?'); values.push(patch.salaryType); }
  if (patch.payday !== undefined) { sets.push('payday = ?'); values.push(patch.payday); }
  if (patch.besEnabled !== undefined) { sets.push('bes_enabled = ?'); values.push(patch.besEnabled ? 1 : 0); }
  if (patch.besRateBp !== undefined) { sets.push('bes_rate_bp = ?'); values.push(patch.besRateBp); }
  if (patch.workSchedule !== undefined) { sets.push('work_schedule = ?'); values.push(patch.workSchedule); }
  if (patch.shiftPattern !== undefined) { sets.push('shift_pattern = ?'); values.push(patch.shiftPattern); }
  if (patch.startDate !== undefined) { sets.push('start_date = ?'); values.push(patch.startDate); }
  if (patch.setupCompleted !== undefined) { sets.push('setup_completed = ?'); values.push(patch.setupCompleted ? 1 : 0); }
  if (patch.hourlyLeavePolicy !== undefined) { sets.push('hourly_leave_policy = ?'); values.push(patch.hourlyLeavePolicy); }
  if (patch.weekdayExtraBp !== undefined) { sets.push('weekday_extra_bp = ?'); values.push(patch.weekdayExtraBp); }
  if (patch.restDayExtraBp !== undefined) { sets.push('rest_day_extra_bp = ?'); values.push(patch.restDayExtraBp); }
  if (patch.holidayExtraBp !== undefined) { sets.push('holiday_extra_bp = ?'); values.push(patch.holidayExtraBp); }
  if (patch.annualLeaveOpeningDays !== undefined) { sets.push('annual_leave_opening_days = ?'); values.push(patch.annualLeaveOpeningDays); }
  if (patch.annualLeaveOpeningAsOf !== undefined) { sets.push('annual_leave_opening_as_of = ?'); values.push(patch.annualLeaveOpeningAsOf); }
  if (patch.annualLeaveOpeningSetAt !== undefined) { sets.push('annual_leave_opening_set_at = ?'); values.push(patch.annualLeaveOpeningSetAt); }
  if (patch.annualLeaveMinimum20 !== undefined) { sets.push('annual_leave_min20 = ?'); values.push(patch.annualLeaveMinimum20 ? 1 : 0); }

  if (sets.length === 0) return;
  await database.runAsync(`UPDATE settings SET ${sets.join(', ')} WHERE id = 1;`, values as (string | number | null)[]);
}

export async function markSetupCompleted(database: SQLiteDatabase): Promise<void> {
  await database.runAsync('UPDATE settings SET setup_completed = 1 WHERE id = 1;');
}
