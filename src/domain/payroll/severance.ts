import {
  STAMP_TAX_RATE_PPM,
  applyPpm,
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
  /** Yıl içi birikimli vergi matrahı (gelir vergisi hesabı için). Varsayılan: 0 (Ocak muadili). */
  cumulativeTaxableMinor?: number;
};

export type SeparationResult = {
  severance: { gross: number; stamp: number; net: number };
  notice: { days: number; gross: number; incomeTax: number; stamp: number; net: number };
  totalNet: number;
  baseMonthlyMinor: number;
  ceiling: { minor: number; from: string; to: string; provisional: boolean };
  approximateGross: number;
  ceilingApplied: boolean;
  serviceDuration: ServiceDuration;
};

export type NextSeveranceMilestone = {
  nextYearDate: string;
  remainingDays: number;
  remainingMonths: number;
  remainingDaysInMonth: number;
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

/** B6: bildirim süreleri takvim ayı bazında. */
export function noticeDays(dur: ServiceDuration): number {
  const totalMonths = dur.years * 12 + dur.months;
  if (totalMonths < 6) return 14;
  if (totalMonths < 18) return 28;
  if (totalMonths < 36) return 42;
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
    const stamp = applyPpm(mid, STAMP_TAX_RATE_PPM);
    const net = mid - sgk - unemp - incomeTax - stamp;
    if (Math.abs(net - netMinor) <= 1) return mid;
    if (net < netMinor) lo = mid + 1;
    else hi = mid - 1;
  }
  return Math.round((lo + hi) / 2);
}

function calcIncomeTaxWithCumul(taxableMinor: number, cumulativeMinor: number, year: number): number {
  const brackets = getIncomeTaxBrackets(year);
  let tax = 0;
  let remaining = taxableMinor;
  let cumul = cumulativeMinor;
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
  const { startDate, exitDate, grossMonthlyMinor, separationType, cumulativeTaxableMinor = 0 } = input;
  const duration = serviceDuration(startDate, exitDate);
  const ceiling = getSeveranceCeiling(exitDate);
  const cappedMonthly = Math.min(grossMonthlyMinor, ceiling.minor);
  const ceilingApplied = grossMonthlyMinor > ceiling.minor;
  const nd = noticeDays(duration);
  const year = Number(exitDate.split('-')[0]);

  let sevGross = 0;
  let sevStamp = 0;
  let sevNet = 0;
  if (separationType !== 'RESIGN' && duration.years >= 1) {
    sevGross = cappedMonthly * duration.years
      + Math.round(cappedMonthly * duration.months / 12)
      + Math.round(cappedMonthly * duration.days / 365);
    sevStamp = applyPpm(sevGross, STAMP_TAX_RATE_PPM);
    sevNet = sevGross - sevStamp;
  }

  let notGross = 0;
  let notIncomeTax = 0;
  let notStamp = 0;
  let notNet = 0;
  if (separationType === 'EMPLOYER_NO_NOTICE') {
    notGross = Math.round(grossMonthlyMinor * nd / 30);
    notIncomeTax = calcIncomeTaxWithCumul(notGross, cumulativeTaxableMinor, year);
    notStamp = applyPpm(notGross, STAMP_TAX_RATE_PPM);
    notNet = notGross - notIncomeTax - notStamp;
  }

  return {
    severance: { gross: sevGross, stamp: sevStamp, net: sevNet },
    notice: { days: nd, gross: notGross, incomeTax: notIncomeTax, stamp: notStamp, net: notNet },
    totalNet: sevNet + notNet,
    baseMonthlyMinor: grossMonthlyMinor,
    ceiling: { minor: ceiling.minor, from: ceiling.from, to: ceiling.to, provisional: ceiling.provisional },
    approximateGross: grossMonthlyMinor,
    ceilingApplied,
    serviceDuration: duration,
  };
}

export function nextSeveranceMilestone(startDate: string, exitDate: string): NextSeveranceMilestone | null {
  const duration = serviceDuration(startDate, exitDate);
  const currentNd = noticeDays(duration);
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

  const nextDuration = serviceDuration(startDate, nextYearDate);
  const nextNd = noticeDays(nextDuration);
  const noticeChanges = nextNd !== currentNd;

  // Kalan süreyi ay+gün olarak hesapla
  const remainingDuration = serviceDuration(exitDate, nextYearDate);

  return {
    nextYearDate,
    remainingDays,
    remainingMonths: remainingDuration.months + remainingDuration.years * 12,
    remainingDaysInMonth: remainingDuration.days,
    progressRatio,
    currentNoticeDays: currentNd,
    nextNoticeDays: noticeChanges ? nextNd : null,
    noticeChangesAtMilestone: noticeChanges,
  };
}
