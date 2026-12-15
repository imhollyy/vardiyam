import {
  STAMP_TAX_RATE_BP,
  SGK_WORKER_RATE_BP,
  UNEMPLOYMENT_WORKER_RATE_BP,
  getSeveranceCeiling,
  getIncomeTaxBrackets,
} from '../../config/payroll.ts';

export type SeparationType = 'EMPLOYER_NO_NOTICE' | 'EMPLOYER_WITH_NOTICE' | 'ENTITLED_EXIT' | 'RESIGN';

export type ServiceDuration = {
  years: number;
  months: number;
  days: number;
  totalDays: number;
};

export type SeparationInput = {
  startDate: string;
  exitDate: string;
  grossMonthlyMinor: number;
  separationType: SeparationType;
};

export type SeparationResult = {
  severancePay: number;
  noticePay: number;
  severanceCeilingMinor: number;
  ceilingApplied: boolean;
  noticeDays: number;
  serviceDuration: ServiceDuration;
};

export type NextSeveranceMilestone = {
  nextYearDate: string;
  remainingDays: number;
  progressRatio: number;
  currentNoticeDays: number;
  nextNoticeDays: number | null;
  noticeChangesAtMilestone: boolean;
};

function applyBp(amount: number, rateBp: number): number {
  return Math.round(amount * rateBp / 10000);
}

export function serviceDuration(startDate: string, exitDate: string): ServiceDuration {
  const [sy, sm, sd] = startDate.split('-').map(Number) as [number, number, number];
  const [ey, em, ed] = exitDate.split('-').map(Number) as [number, number, number];
  const startMs = new Date(sy, sm - 1, sd).getTime();
  const exitMs = new Date(ey, em - 1, ed).getTime();
  const totalDays = Math.max(0, Math.round((exitMs - startMs) / 86400000));

  let years = ey - sy;
  let months = em - sm;
  let days = ed - sd;
  if (days < 0) {
    months--;
    days += new Date(ey, em - 1, 0).getDate();
  }
  if (months < 0) { years--; months += 12; }
  if (years < 0) { years = 0; months = 0; days = 0; }

  return { years, months, days, totalDays };
}

export function noticeDays(totalDays: number): number {
  if (totalDays < 180) return 14;
  if (totalDays < 548) return 28;
  if (totalDays < 1096) return 42;
  return 56;
}

export function grossFromNet(netMinor: number, year: number): number {
  let lo = netMinor;
  let hi = netMinor * 3;
  for (let i = 0; i < 60; i++) {
    const mid = Math.round((lo + hi) / 2);
    const sgk = applyBp(mid, SGK_WORKER_RATE_BP);
    const unemp = applyBp(mid, UNEMPLOYMENT_WORKER_RATE_BP);
    const taxable = mid - sgk - unemp;
    const brackets = getIncomeTaxBrackets(year);
    let incomeTax = 0;
    let remaining = taxable;
    let cumul = 0;
    for (const br of brackets) {
      if (remaining <= 0) break;
      const space = Math.max(0, br.upperLimitMinor - cumul);
      const portion = Math.min(remaining, space);
      incomeTax += applyBp(portion, br.rateBp);
      remaining -= portion;
      cumul += portion;
    }
    const stamp = applyBp(mid, STAMP_TAX_RATE_BP);
    const net = mid - sgk - unemp - incomeTax - stamp;
    if (Math.abs(net - netMinor) <= 1) return mid;
    if (net < netMinor) lo = mid + 1;
    else hi = mid - 1;
  }
  return Math.round((lo + hi) / 2);
}

function calcIncomeTax(grossMinor: number, year: number): number {
  const brackets = getIncomeTaxBrackets(year);
  let tax = 0;
  let remaining = grossMinor;
  let cumul = 0;
  for (const br of brackets) {
    if (remaining <= 0) break;
    const space = Math.max(0, br.upperLimitMinor - cumul);
    const portion = Math.min(remaining, space);
    tax += applyBp(portion, br.rateBp);
    remaining -= portion;
    cumul += portion;
  }
  return tax;
}

export function calculateSeparation(input: SeparationInput): SeparationResult {
  const { startDate, exitDate, grossMonthlyMinor, separationType } = input;
  const duration = serviceDuration(startDate, exitDate);
  const ceiling = getSeveranceCeiling(exitDate);
  const cappedMonthly = Math.min(grossMonthlyMinor, ceiling.minor);
  const ceilingApplied = grossMonthlyMinor > ceiling.minor;
  const nd = noticeDays(duration.totalDays);

  let severancePay = 0;
  if (separationType !== 'RESIGN' && duration.years >= 1) {
    const gross = cappedMonthly * duration.years
      + Math.round(cappedMonthly * duration.months / 12)
      + Math.round(cappedMonthly * duration.days / 365);
    const stamp = applyBp(gross, STAMP_TAX_RATE_BP);
    severancePay = gross - stamp;
  }

  let noticePay = 0;
  if (separationType === 'EMPLOYER_NO_NOTICE') {
    const grossNotice = Math.round(grossMonthlyMinor * nd / 30);
    const stamp = applyBp(grossNotice, STAMP_TAX_RATE_BP);
    const year = Number(exitDate.split('-')[0]);
    const incomeTax = calcIncomeTax(grossNotice, year);
    noticePay = grossNotice - stamp - incomeTax;
  }

  return {
    severancePay,
    noticePay,
    severanceCeilingMinor: ceiling.minor,
    ceilingApplied,
    noticeDays: nd,
    serviceDuration: duration,
  };
}

export function nextSeveranceMilestone(startDate: string, exitDate: string): NextSeveranceMilestone | null {
  const duration = serviceDuration(startDate, exitDate);
  const currentNd = noticeDays(duration.totalDays);
  const [sy, sm, sd] = startDate.split('-').map(Number) as [number, number, number];
  const nextYearN = duration.years + 1;
  const nextAnniv = new Date(sy + nextYearN, sm - 1, sd);
  const pad = (n: number) => String(n).padStart(2, '0');
  const nextYearDate = `${nextAnniv.getFullYear()}-${pad(nextAnniv.getMonth() + 1)}-${pad(nextAnniv.getDate())}`;

  const [ey, em, ed] = exitDate.split('-').map(Number) as [number, number, number];
  const exitMs = new Date(ey, em - 1, ed).getTime();
  const nextMs = nextAnniv.getTime();
  const remainingDays = Math.max(0, Math.round((nextMs - exitMs) / 86400000));

  const prevAnniv = new Date(sy + duration.years, sm - 1, sd);
  const prevMs = prevAnniv.getTime();
  const yearSpan = nextMs - prevMs;
  const doneSpan = exitMs - prevMs;
  const progressRatio = yearSpan > 0 ? Math.max(0, Math.min(1, doneSpan / yearSpan)) : 0;

  const nextNd = noticeDays(duration.totalDays + remainingDays);
  const noticeChanges = nextNd !== currentNd;

  return {
    nextYearDate,
    remainingDays,
    progressRatio,
    currentNoticeDays: currentNd,
    nextNoticeDays: noticeChanges ? nextNd : null,
    noticeChangesAtMilestone: noticeChanges,
  };
}
