import {
  OVERTIME_EXTRA_BP,
  REST_DAY_EXTRA_BP,
  HOLIDAY_EXTRA_BP,
  DAILY_STANDARD_MINUTES,
  HOURLY_RATE_DIVISOR,
  SGK_WORKER_RATE_BP,
  UNEMPLOYMENT_WORKER_RATE_BP,
  STAMP_TAX_RATE_PPM,
  applyPpm,
  LEAVE_TYPES,
  ANNUAL_LEAVE_TIERS,
  SEVERANCE_CEILING_MINOR,
  NET_TO_GROSS_RATIO_BP,
  getIncomeTaxBrackets,
  getMinWageGross,
} from '../../config/payroll.ts';
import { calculateScheduledOvertime } from './overtime.ts';
import { applyHourlyLeavePolicy } from './hourlyLeavePolicy.ts';
import type { HourlyLeaveInput } from './hourlyLeavePolicy.ts';
import { isOfficialHoliday, getHoliday } from '../../config/holidays.ts';
import { shiftNominalMinutes as shiftGrossMinutes } from '../../config/shifts.ts';
import { getProjectedDay, type ShiftCycle, type ShiftTemplate } from '../shift-cycle/index.ts';
import type {
  Settings,
  DayEntry,
  ExtraIncome,
  DerivedDay,
  DayStatus,
  MonthlyStatement,
  LeaveType,
  ExtraIncomeFrequency,
  AnnualLeaveResult,
  HourlyLeavePolicy,
} from './types.ts';
import { HOURLY_LEAVE_POLICY } from './types.ts';
import { proRatedSalary, getSalarySlices, type SalaryHistoryEntry } from './salaryHistory.ts';

export type { Settings, DayEntry, ExtraIncome, DerivedDay, DayStatus, MonthlyStatement, LeaveType, ExtraIncomeFrequency, AnnualLeaveResult, HourlyLeavePolicy, SalaryHistoryEntry };
export { HOURLY_LEAVE_POLICY };

function dayOfWeek(localDate: string): number {
  const [y, m, d] = localDate.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).getDay();
}

function isWeekendDay(localDate: string, workSchedule: Settings['workSchedule']): boolean {
  const dow = dayOfWeek(localDate);
  if (workSchedule === 'EVERY_DAY') return false;
  if (dow === 0) return true;
  if (workSchedule === 'MON_FRI' && dow === 6) return true;
  return false;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function yearsBetween(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split('-').map(Number) as [number, number, number];
  const [ey, em, ed] = endDate.split('-').map(Number) as [number, number, number];
  let years = ey - sy;
  if (em < sm || (em === sm && ed < sd)) years--;
  return Math.max(0, years);
}

export function getPayPeriod(year: number, month: number, payday: string): { start: string; end: string } {
  const pd = payday === 'LAST' ? daysInMonth(year, month) : Math.min(Number(payday), daysInMonth(year, month));
  const pad = (n: number) => String(n).padStart(2, '0');

  const endDate = `${year}-${pad(month)}-${pad(pd)}`;

  let prevMonth = month - 1;
  let prevYear = year;
  if (prevMonth < 1) { prevMonth = 12; prevYear--; }
  const prevPd = payday === 'LAST'
    ? daysInMonth(prevYear, prevMonth)
    : Math.min(Number(payday), daysInMonth(prevYear, prevMonth));
  const startDay = prevPd + 1;
  let startMonth = prevMonth;
  let startYear = prevYear;
  if (startDay > daysInMonth(prevYear, prevMonth)) {
    startMonth = prevMonth + 1;
    if (startMonth > 12) { startMonth = 1; startYear++; }
  }
  const actualStartDay = startDay > daysInMonth(prevYear, prevMonth) ? 1 : startDay;
  const startDate = `${startYear}-${pad(startMonth)}-${pad(actualStartDay)}`;

  return { start: startDate, end: endDate };
}

const SHORT_MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

/**
 * Returns the pay period that contains the given localDate.
 * The period is labelled by the month in which it ends (the month the salary lands).
 */
export function getPayPeriodForDate(localDate: string, payday: string): { start: string; end: string; label: string } {
  const [dy, dm, dd] = localDate.split('-').map(Number) as [number, number, number];

  // Try the period ending in the same month as localDate
  let { start, end } = getPayPeriod(dy, dm, payday);
  if (localDate >= start && localDate <= end) {
    const [ey, em] = end.split('-').map(Number) as [number, number];
    const [sy, sm, sd2] = start.split('-').map(Number) as [number, number, number];
    const label = buildLabel(sy, sm, sd2, ey, em, end);
    return { start, end, label };
  }

  // localDate is after end of that period → try next month
  let nextMonth = dm + 1;
  let nextYear = dy;
  if (nextMonth > 12) { nextMonth = 1; nextYear++; }
  ({ start, end } = getPayPeriod(nextYear, nextMonth, payday));
  if (localDate >= start && localDate <= end) {
    const [ey, em] = end.split('-').map(Number) as [number, number];
    const [sy, sm, sd2] = start.split('-').map(Number) as [number, number, number];
    const label = buildLabel(sy, sm, sd2, ey, em, end);
    return { start, end, label };
  }

  // Fallback: same-month period
  ({ start, end } = getPayPeriod(dy, dm, payday));
  const [ey, em] = end.split('-').map(Number) as [number, number];
  const [sy, sm, sd2] = start.split('-').map(Number) as [number, number, number];
  void dd;
  return { start, end, label: buildLabel(sy, sm, sd2, ey, em, end) };
}

/** Days remaining until the end of the current pay period (0 when today is payday). */
export function daysUntilPayday(today: string, payday: string): number {
  const { end } = getPayPeriodForDate(today, payday);
  const [ey, em, ed] = end.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  return Math.round((new Date(ey, em - 1, ed).getTime() - new Date(ty, tm - 1, td).getTime()) / 86400000);
}

function buildLabel(sy: number, sm: number, sd: number, ey: number, em: number, end: string): string {
  const endDay = Number(end.split('-')[2]);
  if (sy === ey && sm === em) return `${SHORT_MONTHS[sm - 1]} ${sy}`;
  return `${sd} ${SHORT_MONTHS[sm - 1]} – ${endDay} ${SHORT_MONTHS[em - 1]}`;
}

function mondayOfWeek(localDate: string): string {
  const [y, m, d] = localDate.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  const dow = date.getDay();
  date.setDate(d + (dow === 0 ? -6 : 1 - dow));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function sundayOfWeek(localDate: string): string {
  const [y, m, d] = localDate.split('-').map(Number) as [number, number, number];
  const date = new Date(y, m - 1, d);
  const dow = date.getDay();
  date.setDate(d + (dow === 0 ? 0 : 7 - dow));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function enumerateDays(start: string, end: string): string[] {
  const dates: string[] = [];
  const [sy, sm, sd] = start.split('-').map(Number) as [number, number, number];
  const [ey, em, ed] = end.split('-').map(Number) as [number, number, number];
  const current = new Date(sy, sm - 1, sd);
  const last = new Date(ey, em - 1, ed);
  while (current <= last) {
    const y = current.getFullYear();
    const m = String(current.getMonth() + 1).padStart(2, '0');
    const d = String(current.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

export function resolvePlannedTemplates(
  dates: readonly string[],
  cycles: readonly ShiftCycle[],
  templates: readonly ShiftTemplate[],
  dayEntries: Map<string, DayEntry>,
): Map<string, string | null> {
  const result = new Map<string, string | null>();
  for (const date of dates) {
    const entry = dayEntries.get(date);
    if (entry?.shiftOverrideId) {
      result.set(date, entry.shiftOverrideId);
      continue;
    }
    let best: ShiftCycle | null = null;
    for (const cycle of cycles) {
      const from = cycle.effectiveFrom ?? cycle.anchorLocalDate;
      if (from <= date && (!best || from > (best.effectiveFrom ?? best.anchorLocalDate))) {
        best = cycle;
      }
    }
    if (!best) {
      result.set(date, null);
      continue;
    }
    try {
      const cycleTemplateIds = new Set(
        best.entries
          .filter((e): e is { kind: 'SHIFT'; templateId: string } => e.kind === 'SHIFT')
          .map((e) => e.templateId),
      );
      const cycleTemplates = templates.filter((t) => cycleTemplateIds.has(t.id));
      const planned = getProjectedDay(best, cycleTemplates, date);
      result.set(date, planned.kind === 'SHIFT' ? (planned.templateId ?? null) : null);
    } catch {
      result.set(date, null);
    }
  }
  return result;
}

export function deriveDays(
  periodDates: string[],
  dayEntries: Map<string, DayEntry>,
  settings: Settings,
  templates: readonly ShiftTemplate[] = [],
  cycles: readonly ShiftCycle[] = [],
): DerivedDay[] {
  const templateMap = new Map(templates.map((t) => [t.id, t]));
  const resolvedTemplates = resolvePlannedTemplates(periodDates, cycles, templates, dayEntries);

  return periodDates.map((localDate) => {
    const entry = dayEntries.get(localDate);
    const holiday = isOfficialHoliday(localDate);
    const weekend = isWeekendDay(localDate, settings.workSchedule);

    // Before employment start: entire day excluded from calculations
    if (settings.startDate && localDate < settings.startDate) {
      return {
        localDate,
        status: 'NOT_EMPLOYED' as DayStatus,
        leaveType: null,
        leaveHalfDay: false,
        leaveHours: 0,
        overtimeMinutes: 0,
        lateEarlyMinutes: 0,
        isHoliday: false,
        isWeekend: weekend,
        isRestDay: false,
        shiftTemplateId: null,
        shiftNominalMinutes: 0,
        note: null,
      };
    }

    // Pazar günü = dinlenme günü (tüm programlarda); tatil değil ve elle mesai/vardiya varsa ödenir
    const isRestDay = dayOfWeek(localDate) === 0;

    let status: DayStatus;
    let leaveType: LeaveType | null = null;
    let leaveHalfDay = false;
    let leaveHours = 0;

    // Resmî tatil veya pazar günü "çalışıldı" mı? shiftOverrideId veya elle mesai varsa evet.
    const hasWorkEntry = !!(entry?.shiftOverrideId) || (entry?.overtimeMinutes ?? 0) > 0;
    const holidayWorked = holiday && hasWorkEntry;
    const restDayWorked = isRestDay && !holiday && hasWorkEntry;

    if (entry?.leaveType) {
      // HOURLY leave: day counts as worked (net reduced by leave hours)
      status = entry.leaveType === 'HOURLY' ? 'WORKED' : 'LEAVE';
      leaveType = entry.leaveType;
      leaveHalfDay = entry.leaveHalfDay;
      leaveHours = entry.leaveHours;
    } else if (holiday) {
      status = holidayWorked ? 'WORKED' : 'HOLIDAY';
      if (!holidayWorked) leaveType = 'HOLIDAY';
    } else if (weekend && !restDayWorked) {
      status = 'OFF';
    } else {
      status = 'WORKED';
    }

    const tplId = resolvedTemplates.get(localDate) ?? null;
    const tpl = tplId ? templateMap.get(tplId) : null;
    const nominalMin = tpl
      ? shiftGrossMinutes(tpl.startLocalTime, tpl.endLocalTime)
      : 0;

    // Full-day non-HOURLY leave: ignore overtime/lateEarly. Tatil/pazar çalışıldıysa izin ver.
    const isFullDayNonHourlyLeave = leaveType !== null && leaveType !== 'HOURLY' && !leaveHalfDay;
    const isUnworkedHoliday = holiday && !holidayWorked;
    const effectiveOvertimeMinutes = (isFullDayNonHourlyLeave || isUnworkedHoliday) ? 0 : (entry?.overtimeMinutes ?? 0);
    const effectiveLateEarlyMinutes = (isFullDayNonHourlyLeave || isUnworkedHoliday) ? 0 : (entry?.lateEarlyMinutes ?? 0);

    return {
      localDate,
      status,
      leaveType,
      leaveHalfDay,
      leaveHours,
      overtimeMinutes: effectiveOvertimeMinutes,
      lateEarlyMinutes: effectiveLateEarlyMinutes,
      isHoliday: holiday,
      isWeekend: weekend,
      isRestDay,
      shiftTemplateId: tplId,
      shiftNominalMinutes: nominalMin,
      note: entry?.note ?? null,
    };
  });
}

function applyBp(amount: number, rateBp: number): number {
  return Math.round(amount * rateBp / 10000);
}

/**
 * Hafta içi fazla mesai ücreti.
 * extraBp: ek yüzde (5000 = %50 → toplam 1.5×). Ödeme: saat × saatlik × (1 + extra).
 */
export function calculateOvertime(
  totalOvertimeMinutes: number,
  monthlySalaryMinor: number,
  extraBp: number = OVERTIME_EXTRA_BP,
): number {
  const hourlyRate = Math.round(monthlySalaryMinor / HOURLY_RATE_DIVISOR);
  const hours = totalOvertimeMinutes / 60;
  return Math.round(hourlyRate * hours * (10000 + extraBp) / 10000);
}

/**
 * Resmî tatilde çalışma ücreti.
 * - plannedMinutes: planlı net vardiya saatleri (arife için yarıya indirilmiş). Maaş temel günü zaten öder; yalnızca extra ödenir.
 * - manualMinutes: elle girilen mesai saatleri. Maaş kapsamaz; tam (1 + extra) ödenir.
 * extraBp: ek yüzde (10000 = %100 → planlı: +1×, elle: toplam 2×).
 */
export function calculateHolidayBonus(
  plannedMinutes: number,
  manualMinutes: number,
  monthlySalaryMinor: number,
  extraBp: number = HOLIDAY_EXTRA_BP,
): number {
  const hourlyRate = Math.round(monthlySalaryMinor / HOURLY_RATE_DIVISOR);
  const plannedPay = Math.round(hourlyRate * plannedMinutes / 60 * extraBp / 10000);
  const manualPay = Math.round(hourlyRate * manualMinutes / 60 * (10000 + extraBp) / 10000);
  return plannedPay + manualPay;
}

/**
 * Pazar / dinlenme günü çalışma ücreti.
 * Tüm saatler (planlı + elle) saatlik × (1 + extra) ile ödenir.
 * extraBp: 10000 = %100 → toplam 2×.
 */
export function calculateRestDayBonus(
  totalMinutes: number,
  monthlySalaryMinor: number,
  extraBp: number = REST_DAY_EXTRA_BP,
): number {
  const hourlyRate = Math.round(monthlySalaryMinor / HOURLY_RATE_DIVISOR);
  return Math.round(hourlyRate * totalMinutes / 60 * (10000 + extraBp) / 10000);
}

function isLeaveDeducted(leaveType: LeaveType, deductOverride: boolean | null): boolean {
  if (deductOverride !== null) return deductOverride;
  const config = LEAVE_TYPES.find((lt) => lt.code === leaveType);
  return config?.deductFromSalary ?? false;
}

export function calculateDeductions(
  days: DerivedDay[],
  dayEntries: Map<string, DayEntry>,
  monthlySalaryMinor: number,
): number {
  const dailySalaryMinor = Math.round(monthlySalaryMinor / 30);
  let totalMinor = 0;

  for (const day of days) {
    if (day.status !== 'LEAVE') continue;
    if (!day.leaveType || day.leaveType === 'HOURLY') continue;
    const entry = dayEntries.get(day.localDate);
    const deduct = isLeaveDeducted(day.leaveType, entry?.deductOverride ?? null);
    if (!deduct) continue;

    if (day.leaveHalfDay) {
      totalMinor += Math.round(dailySalaryMinor / 2);
    } else {
      totalMinor += dailySalaryMinor;
    }
  }

  const lateEarlyMinutes = days.reduce((sum, d) => sum + d.lateEarlyMinutes, 0);
  if (lateEarlyMinutes > 0) {
    const minuteRate = Math.round(dailySalaryMinor / DAILY_STANDARD_MINUTES);
    totalMinor += minuteRate * lateEarlyMinutes;
  }

  return totalMinor;
}

export function isExtraIncomeInPeriod(
  income: ExtraIncome,
  periodStart: string,
  periodEnd: string,
): boolean {
  if (income.frequency === 'MONTHLY') return true;
  if (!income.firstPaymentDate) return false;

  const fpd = income.firstPaymentDate;
  if (fpd > periodEnd) return false;

  if (income.frequency === 'ONCE') {
    return fpd >= periodStart && fpd <= periodEnd;
  }

  const intervalMonths = income.frequency === 'QUARTERLY' ? 3
    : income.frequency === 'BIANNUAL' ? 6
    : 12;

  const [fy, fm, fd] = fpd.split('-').map(Number) as [number, number, number];
  let cy = fy;
  let cm = fm;

  while (true) {
    const maxDay = daysInMonth(cy, cm);
    const cd = Math.min(fd, maxDay);
    const pad = (n: number) => String(n).padStart(2, '0');
    const dateStr = `${cy}-${pad(cm)}-${pad(cd)}`;
    if (dateStr > periodEnd) break;
    if (dateStr >= periodStart) return true;
    cm += intervalMonths;
    while (cm > 12) { cm -= 12; cy++; }
  }

  return false;
}

export function calculateExtraIncome(
  incomes: ExtraIncome[],
  periodStart: string,
  periodEnd: string,
): number {
  return incomes
    .filter((i) => isExtraIncomeInPeriod(i, periodStart, periodEnd))
    .reduce((sum, i) => sum + i.amountMinor, 0);
}

export function calculateBes(
  baseSalaryMinor: number,
  besRateBp: number,
  salaryType: Settings['salaryType'],
): number {
  if (salaryType === 'NET') {
    const approximateGross = Math.round(baseSalaryMinor * 10000 / NET_TO_GROSS_RATIO_BP);
    return applyBp(approximateGross, besRateBp);
  }
  return applyBp(baseSalaryMinor, besRateBp);
}

export function calculateIncomeTax(
  taxableMinor: number,
  cumulativeTaxableMinor: number,
  year: number,
): number {
  let remaining = taxableMinor;
  let cumulative = cumulativeTaxableMinor;
  let tax = 0;
  const brackets = getIncomeTaxBrackets(year);

  for (const bracket of brackets) {
    if (remaining <= 0) break;
    const spaceInBracket = Math.max(0, bracket.upperLimitMinor - cumulative);
    const taxable = Math.min(remaining, spaceInBracket);
    tax += applyBp(taxable, bracket.rateBp);
    remaining -= taxable;
    cumulative += taxable;
  }

  return tax;
}

export function computeNetFromGross(
  grossMinor: number,
  year: number,
  month: number,
  cumulativeTaxableMinor: number,
): {
  sgkWorkerMinor: number;
  unemploymentWorkerMinor: number;
  incomeTaxMinor: number;
  stampTaxMinor: number;
  incomeTaxExemptionMinor: number;
  stampTaxExemptionMinor: number;
  netMinor: number;
} {
  const sgkWorkerMinor = applyBp(grossMinor, SGK_WORKER_RATE_BP);
  const unemploymentWorkerMinor = applyBp(grossMinor, UNEMPLOYMENT_WORKER_RATE_BP);
  const taxableMinor = grossMinor - sgkWorkerMinor - unemploymentWorkerMinor;

  const mw = getMinWageGross(year);
  const mwSgk = applyBp(mw, SGK_WORKER_RATE_BP);
  const mwUnemp = applyBp(mw, UNEMPLOYMENT_WORKER_RATE_BP);
  const mwMatrah = mw - mwSgk - mwUnemp;
  const incomeTaxExemptionMinor = calculateIncomeTax(mwMatrah, mwMatrah * (month - 1), year);

  const rawIncomeTax = calculateIncomeTax(taxableMinor, cumulativeTaxableMinor, year);
  const incomeTaxMinor = Math.max(0, rawIncomeTax - incomeTaxExemptionMinor);

  const rawStampTax = applyPpm(grossMinor, STAMP_TAX_RATE_PPM);
  const stampTaxExemptionMinor = applyPpm(Math.min(grossMinor, mw), STAMP_TAX_RATE_PPM);
  const stampTaxMinor = Math.max(0, rawStampTax - stampTaxExemptionMinor);

  const netMinor = grossMinor - sgkWorkerMinor - unemploymentWorkerMinor - incomeTaxMinor - stampTaxMinor;

  return { sgkWorkerMinor, unemploymentWorkerMinor, incomeTaxMinor, stampTaxMinor, incomeTaxExemptionMinor, stampTaxExemptionMinor, netMinor };
}

export function calculateAnnualLeave(
  startDate: string,
  today: string,
  usedAnnualLeaveDays: number,
): AnnualLeaveResult {
  const years = yearsBetween(startDate, today);
  if (years < 1) {
    return { earnedDays: 0, usedDays: usedAnnualLeaveDays, remainingDays: -usedAnnualLeaveDays };
  }
  const tier = ANNUAL_LEAVE_TIERS.find(
    (t) => years >= t.minYears && (t.maxYears === null || years < t.maxYears),
  );
  const earnedDays = tier?.days ?? 0;
  return { earnedDays, usedDays: usedAnnualLeaveDays, remainingDays: earnedDays - usedAnnualLeaveDays };
}

export function calculateSeverance(
  startDate: string,
  today: string,
  grossSalaryMinor: number,
): number {
  const years = Math.floor(yearsBetween(startDate, today));
  if (years < 1) return 0;
  const cappedMonthly = Math.min(grossSalaryMinor, SEVERANCE_CEILING_MINOR);
  return cappedMonthly * years;
}

export function generateMonthlyStatement(
  settings: Settings,
  dayEntries: Map<string, DayEntry>,
  extraIncomes: ExtraIncome[],
  year: number,
  month: number,
  cumulativeTaxableMinor: number = 0,
  templates: readonly ShiftTemplate[] = [],
  cycles: readonly ShiftCycle[] = [],
  salaryHistory: SalaryHistoryEntry[] = [],
): MonthlyStatement {
  const { start, end } = getPayPeriod(year, month, settings.payday);
  const periodDates = enumerateDays(start, end);
  const days = deriveDays(periodDates, dayEntries, settings, templates, cycles);

  const totalDays = periodDates.length;
  const workedDays = days.filter((d) => d.status === 'WORKED').length;

  // Use salary history for pro-rated salary when available; fall back to settings.salaryMinor
  const effectiveSalaryMinor = salaryHistory.length > 0
    ? proRatedSalary(start, end, salaryHistory, settings.startDate)
    : settings.salaryMinor;

  // Expand to full Mon–Sun weeks so calculateScheduledOvertime groups correctly
  const expandedStart = mondayOfWeek(start);
  const expandedEnd = sundayOfWeek(end);
  const expandedDates = enumerateDays(expandedStart, expandedEnd);
  const expandedDays = deriveDays(expandedDates, dayEntries, settings, templates, cycles);
  const scheduledOvertimeByDayAll = calculateScheduledOvertime(expandedDays, templates);
  // Only count overtime that falls within the period
  const scheduledOvertimeByDay = scheduledOvertimeByDayAll.filter(
    (o) => o.localDate >= start && o.localDate <= end,
  );
  const scheduledOvertimeMap = new Map(scheduledOvertimeByDay.map((o) => [o.localDate, o.scheduledOvertimeMinutes]));

  // Yalnızca hafta içi (non-rest, non-holiday) manuel mesai
  const manualOvertimeMinutes = days.reduce((s, d) => {
    if (d.isRestDay || d.isHoliday) return s;
    return s + d.overtimeMinutes;
  }, 0);
  const scheduledOvertimeMinutes = scheduledOvertimeByDay.reduce((s, o) => s + o.scheduledOvertimeMinutes, 0);
  const rawOvertimeMinutes = scheduledOvertimeMinutes + manualOvertimeMinutes;

  void scheduledOvertimeMap; // used for future per-day breakdown

  // Collect hourly leave inputs for period-level policy application
  const hourlyLeaveInputs: HourlyLeaveInput[] = [];
  for (const day of days) {
    if (day.leaveType === 'HOURLY' && day.leaveHours > 0) {
      const entry = dayEntries.get(day.localDate);
      hourlyLeaveInputs.push({ deductOverride: entry?.deductOverride ?? null, leaveHours: day.leaveHours });
    }
  }

  const hourlyLeaveResult = applyHourlyLeavePolicy(
    rawOvertimeMinutes,
    hourlyLeaveInputs,
    settings.hourlyLeavePolicy,
  );

  const totalOvertimeMinutes = hourlyLeaveResult.overtimeMinutes;
  const hourlyLeaveOffsetMinutes = hourlyLeaveResult.offsetFromOvertimeMinutes;
  const hourlyRate = Math.round(effectiveSalaryMinor / HOURLY_RATE_DIVISOR);
  const hourlyLeaveDeductionMinor = Math.round(hourlyRate * hourlyLeaveResult.baseDeductionMinutes / 60);

  const overtimeMinor = calculateOvertime(totalOvertimeMinutes, effectiveSalaryMinor, settings.weekdayExtraBp);

  // Pazar günü çalışması: planlı + elle saatler tamamı dinlenme günü oranıyla ödenir
  const templateMapLocal = new Map(templates.map((t) => [t.id, t]));
  let restDayWorkMinutes = 0;
  for (const day of days) {
    if (!day.isRestDay || day.status !== 'WORKED' || day.isHoliday) continue;
    const tpl = day.shiftTemplateId ? templateMapLocal.get(day.shiftTemplateId) : null;
    const netMin = tpl ? shiftGrossMinutes(tpl.startLocalTime, tpl.endLocalTime) - tpl.breakMinutes : 0;
    restDayWorkMinutes += netMin + day.overtimeMinutes;
  }
  const restDayWorkMinor = calculateRestDayBonus(restDayWorkMinutes, effectiveSalaryMinor, settings.restDayExtraBp);

  // Resmî tatil çalışması: planlı net dakika × extra (maaş temel günü zaten öder) + elle mesai × (1+extra)
  let holidayPlannedMinutes = 0;
  let holidayManualMinutes = 0;
  for (const day of days) {
    if (!day.isHoliday || day.status !== 'WORKED') continue;
    const tpl = day.shiftTemplateId ? templateMapLocal.get(day.shiftTemplateId) : null;
    const netMin = tpl ? shiftGrossMinutes(tpl.startLocalTime, tpl.endLocalTime) - tpl.breakMinutes : 0;
    const h = getHoliday(day.localDate);
    const plannedMin = h?.halfDay ? Math.round(netMin / 2) : netMin;
    holidayPlannedMinutes += plannedMin;
    holidayManualMinutes += day.overtimeMinutes;
  }
  const holidayWorkMinutes = holidayPlannedMinutes + holidayManualMinutes;
  const holidayBonusMinor = calculateHolidayBonus(holidayPlannedMinutes, holidayManualMinutes, effectiveSalaryMinor, settings.holidayExtraBp);
  const holidayWorkMinor = holidayBonusMinor;

  const baseDeductionMinor = calculateDeductions(days, dayEntries, effectiveSalaryMinor);
  const deductionMinor = baseDeductionMinor + hourlyLeaveDeductionMinor;
  const extraIncomeMinor = calculateExtraIncome(extraIncomes, start, end);

  const grossMinor = effectiveSalaryMinor + overtimeMinor + restDayWorkMinor + holidayBonusMinor
    - deductionMinor + extraIncomeMinor;

  const besDeductionMinor = settings.besEnabled
    ? calculateBes(effectiveSalaryMinor, settings.besRateBp, settings.salaryType)
    : 0;

  let sgkWorkerMinor = 0;
  let unemploymentWorkerMinor = 0;
  let incomeTaxMinor = 0;
  let stampTaxMinor = 0;
  let incomeTaxExemptionMinor = 0;
  let stampTaxExemptionMinor = 0;

  if (settings.salaryType === 'GROSS') {
    const taxes = computeNetFromGross(grossMinor, year, month, cumulativeTaxableMinor);
    sgkWorkerMinor = taxes.sgkWorkerMinor;
    unemploymentWorkerMinor = taxes.unemploymentWorkerMinor;
    incomeTaxMinor = taxes.incomeTaxMinor;
    stampTaxMinor = taxes.stampTaxMinor;
    incomeTaxExemptionMinor = taxes.incomeTaxExemptionMinor;
    stampTaxExemptionMinor = taxes.stampTaxExemptionMinor;
  }

  const netMinor = grossMinor - sgkWorkerMinor - unemploymentWorkerMinor
    - incomeTaxMinor - stampTaxMinor - besDeductionMinor;

  const salarySlices = salaryHistory.length > 1
    ? getSalarySlices(start, end, salaryHistory)
    : undefined;

  // Note shown in earnings screen when employment started within this period
  let startDateNote: string | undefined;
  if (settings.startDate && settings.startDate > start && settings.startDate <= end) {
    const MS_DAY = 86400000;
    const startMs = new Date(...(start.split('-').map(Number) as [number, number, number]).map((v, i) => i === 1 ? v - 1 : v) as [number, number, number]).getTime();
    const endMs = new Date(...(end.split('-').map(Number) as [number, number, number]).map((v, i) => i === 1 ? v - 1 : v) as [number, number, number]).getTime();
    const empMs = new Date(...(settings.startDate.split('-').map(Number) as [number, number, number]).map((v, i) => i === 1 ? v - 1 : v) as [number, number, number]).getTime();
    const totalD = Math.round((endMs - startMs) / MS_DAY) + 1;
    const empDays = Math.round((endMs - empMs) / MS_DAY) + 1;
    const [, empMonth, empDay] = settings.startDate.split('-').map(Number) as [number, number, number];
    const MONTHS_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    const MONTH_SUFFIX = ["'ta", "'ta", "'ta", "'da", "'ta", "'da", "'da", "'ta", "'de", "'de", "'da", "'ta"];
    const monthName = MONTHS_TR[empMonth - 1]!;
    const suffix = MONTH_SUFFIX[empMonth - 1]!;
    startDateNote = `${empDay} ${monthName}${suffix} başladın · ${empDays}/${totalD} gün`;
  }

  return {
    periodStart: start,
    periodEnd: end,
    salaryType: settings.salaryType,
    baseSalaryMinor: effectiveSalaryMinor,
    workedDays,
    totalDays,
    scheduledOvertimeMinutes,
    manualOvertimeMinutes,
    overtimeMinutes: totalOvertimeMinutes,
    overtimeMinor,
    holidayBonusMinor,
    restDayWorkMinutes,
    restDayWorkMinor,
    holidayWorkMinutes,
    holidayWorkMinor,
    deductionMinor,
    extraIncomeMinor,
    besDeductionMinor,
    grossMinor,
    sgkWorkerMinor,
    unemploymentWorkerMinor,
    stampTaxMinor,
    incomeTaxMinor,
    incomeTaxExemptionMinor,
    stampTaxExemptionMinor,
    netMinor,
    hourlyLeaveOffsetMinutes,
    hourlyLeaveDeductionMinor,
    salarySlices,
    startDateNote,
  };
}
