import { HOURLY_RATE_DIVISOR } from '../../config/payroll.ts';
import { computeNetFromGross } from './index.ts';
import { grossFromNet } from './severance.ts';

export type RaiseInput =
  | { kind: 'PERCENT'; percentBp: number }
  | { kind: 'NEW_SALARY'; newSalaryMinor: number };

export type SalaryScenario = {
  /** Aylık brüt (NET maaşta bordro mantığıyla tahmin edilir). */
  grossMinor: number;
  /** Ocak ayı neti (vergi dilimi henüz düşük). */
  januaryNetMinor: number;
  /** Aralık ayı neti (kümülatif matrah en yüksek). */
  decemberNetMinor: number;
  /** 12 ayın ortalama neti. */
  averageNetMinor: number;
  yearlyNetMinor: number;
  /** Normal gün 1 saat fazla mesai ücreti. */
  overtimeHourMinor: number;
};

export type RaiseSimulation = {
  current: SalaryScenario;
  next: SalaryScenario;
  /** Girilen maaşın (brüt veya net) artış oranı, baz puan. */
  raiseBp: number;
  averageNetDiffMinor: number;
  yearlyNetDiffMinor: number;
  overtimeHourDiffMinor: number;
};

function scenarioFromGross(
  grossMinor: number,
  year: number,
  overtimeBaseMinor: number,
  weekdayExtraBp: number,
): SalaryScenario {
  let cumulative = 0;
  let yearly = 0;
  let january = 0;
  let december = 0;
  for (let month = 1; month <= 12; month++) {
    const r = computeNetFromGross(grossMinor, year, month, cumulative);
    cumulative += grossMinor - r.sgkWorkerMinor - r.unemploymentWorkerMinor;
    yearly += r.netMinor;
    if (month === 1) january = r.netMinor;
    if (month === 12) december = r.netMinor;
  }
  const hourly = Math.round(overtimeBaseMinor / HOURLY_RATE_DIVISOR);
  return {
    grossMinor,
    januaryNetMinor: january,
    decemberNetMinor: december,
    averageNetMinor: Math.round(yearly / 12),
    yearlyNetMinor: yearly,
    overtimeHourMinor: Math.round(hourly * (10000 + weekdayExtraBp) / 10000),
  };
}

function scenario(
  salaryMinor: number,
  salaryType: 'GROSS' | 'NET',
  year: number,
  weekdayExtraBp: number,
): SalaryScenario {
  if (salaryType === 'GROSS') {
    return scenarioFromGross(salaryMinor, year, salaryMinor, weekdayExtraBp);
  }
  // Net maaşta uygulama mesaiyi net saatlik ücretten hesaplıyor; aynısını koru.
  const gross = grossFromNet(salaryMinor, year, 1);
  const s = scenarioFromGross(gross, year, salaryMinor, weekdayExtraBp);
  return s;
}

/**
 * "Zam gelirse ne olur" hesabı. Maaş türüne göre (brüt/net) zam girilen tutara uygulanır;
 * 12 ay kümülatif gelir vergisi matrahıyla yıllık ve ortalama net hesaplanır.
 * BES, ek gelirler ve mesai hariçtir.
 */
export function simulateRaise(params: {
  salaryMinor: number;
  salaryType: 'GROSS' | 'NET';
  year: number;
  weekdayExtraBp: number;
  raise: RaiseInput;
}): RaiseSimulation | null {
  const { salaryMinor, salaryType, year, weekdayExtraBp, raise } = params;
  if (!Number.isFinite(salaryMinor) || salaryMinor <= 0) return null;

  const nextSalaryMinor = raise.kind === 'PERCENT'
    ? Math.round(salaryMinor * (10000 + raise.percentBp) / 10000)
    : raise.newSalaryMinor;
  if (!Number.isFinite(nextSalaryMinor) || nextSalaryMinor <= 0) return null;

  const current = scenario(salaryMinor, salaryType, year, weekdayExtraBp);
  const next = scenario(nextSalaryMinor, salaryType, year, weekdayExtraBp);
  return {
    current,
    next,
    raiseBp: Math.round((nextSalaryMinor - salaryMinor) * 10000 / salaryMinor),
    averageNetDiffMinor: next.averageNetMinor - current.averageNetMinor,
    yearlyNetDiffMinor: next.yearlyNetMinor - current.yearlyNetMinor,
    overtimeHourDiffMinor: next.overtimeHourMinor - current.overtimeHourMinor,
  };
}

/** "%35", "35", "35,5" → baz puan. Geçersizse null. */
export function parsePercentBp(text: string): number | null {
  const cleaned = text.replace('%', '').replace(',', '.').trim();
  if (cleaned === '' || !/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const value = Math.round(Number(cleaned) * 100);
  if (value <= -10000 || value > 100000) return null;
  return value;
}
