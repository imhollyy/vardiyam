export const WEEKLY_STANDARD_HOURS = 45;
export const DAILY_STANDARD_HOURS = 7.5;
export const WEEKLY_STANDARD_MINUTES = WEEKLY_STANDARD_HOURS * 60;
export const DAILY_STANDARD_MINUTES = DAILY_STANDARD_HOURS * 60;
export const HOURLY_RATE_DIVISOR = 225;

/** Hafta içi fazla mesai ek yüzdesi (bp). 5000 = %50 extra → toplam 1.5× saatlik. */
export const OVERTIME_EXTRA_BP = 5000;
/** Pazar / dinlenme günü ek yüzdesi (bp). 10000 = %100 extra → toplam 2× saatlik. */
export const REST_DAY_EXTRA_BP = 10000;
/** Resmî tatil çalışma ek yüzdesi (bp). 10000 = %100 extra. Planlı: +1×; elle mesai: toplam 2×. */
export const HOLIDAY_EXTRA_BP = 10000;

/** @deprecated Geriye dönük uyumluluk; OVERTIME_EXTRA_BP kullan. */
export const OVERTIME_MULTIPLIER_BP = 15000;
/** @deprecated Geriye dönük uyumluluk; HOLIDAY_EXTRA_BP kullan. */
export const HOLIDAY_MULTIPLIER_BP = 20000;

export type LeaveTypeConfig = {
  code: string;
  label: string;
  deductFromSalary: boolean;
  description: string;
};

export const LEAVE_TYPES: readonly LeaveTypeConfig[] = [
  { code: 'ANNUAL', label: 'Yıllık izin', deductFromSalary: false, description: 'Yıllık izin bakiyesinden düşer' },
  { code: 'UNPAID', label: 'Ücretsiz izin', deductFromSalary: true, description: 'O günün ücreti kesilir' },
  { code: 'SICK', label: 'Raporlu', deductFromSalary: false, description: 'Rapor parası SGK\'dan ödenir, maaştan kesilmez varsayılır' },
  { code: 'EXCUSE', label: 'Mazeret izni', deductFromSalary: true, description: 'O günün ücreti kesilir' },
  { code: 'MATERNITY', label: 'Doğum izni', deductFromSalary: false, description: 'Maaştan kesilmez' },
  { code: 'BEREAVEMENT', label: 'Ölüm izni', deductFromSalary: false, description: 'Maaştan kesilmez' },
  { code: 'SOCIAL', label: 'Sosyal / idari izin', deductFromSalary: false, description: 'Maaştan kesilmez' },
  { code: 'HOURLY', label: 'Saatlik izin', deductFromSalary: true, description: 'Girilen saat kadar kesilir' },
  { code: 'HOLIDAY', label: 'Resmî tatil', deductFromSalary: false, description: 'Maaştan kesilmez' },
] as const;

export type AnnualLeaveTier = {
  minYears: number;
  maxYears: number | null;
  days: number;
};

export const ANNUAL_LEAVE_TIERS: readonly AnnualLeaveTier[] = [
  { minYears: 1, maxYears: 5, days: 14 },
  { minYears: 5, maxYears: 15, days: 20 },
  { minYears: 15, maxYears: null, days: 26 },
] as const;

/** @deprecated Kullan: getSeveranceCeiling(exitDate). 2024 H2 sabit değer. */
export const SEVERANCE_CEILING_MINOR = 2_384_437;

export type SeveranceCeilingEntry = { from: string; to: string; minor: number; provisional?: boolean };

export const SEVERANCE_CEILINGS: readonly SeveranceCeilingEntry[] = [
  { from: '2025-01-01', to: '2025-06-30', minor: 4_665_543 },
  { from: '2025-07-01', to: '2025-12-31', minor: 5_391_968 },
  { from: '2026-01-01', to: '2026-06-30', minor: 6_494_877 },
  { from: '2026-07-01', to: '2026-12-31', minor: 7_372_987 },
];

export function getSeveranceCeiling(exitDate: string): { minor: number; from: string; to: string; provisional: boolean } {
  for (const c of SEVERANCE_CEILINGS) {
    if (exitDate >= c.from && exitDate <= c.to) {
      return { minor: c.minor, from: c.from, to: c.to, provisional: c.provisional ?? false };
    }
  }
  const last = SEVERANCE_CEILINGS[SEVERANCE_CEILINGS.length - 1]!;
  return { minor: last.minor, from: last.from, to: last.to, provisional: true };
}

export const BES_DEFAULT_RATE_BP = 300;
export const NET_TO_GROSS_RATIO_BP = 6500;

export const SGK_WORKER_RATE_BP = 1400;
export const SGK_EMPLOYER_RATE_BP = 2050;
export const UNEMPLOYMENT_WORKER_RATE_BP = 100;
export const UNEMPLOYMENT_EMPLOYER_RATE_BP = 200;

/** @deprecated Kullan: STAMP_TAX_RATE_PPM + applyPpm(). */
export const STAMP_TAX_RATE_BP = 759;
/** Damga vergisi binde 7,59 (‰7,59) = ppm 7590. */
export const STAMP_TAX_RATE_PPM = 7_590;
export function applyPpm(amount: number, ppm: number): number {
  return Math.round(amount * ppm / 1_000_000);
}

/** Asgari ücret brüt (kuruş). Gelir vergisi ve damga vergisi muafiyeti hesabında kullanılır. */
export const MIN_WAGE_GROSS_MINOR: Readonly<Record<number, number>> = {
  2025: 2_600_550,
  2026: 3_303_000,
  2027: 4_296_600, // 42.966,00 — Asgari Ücret Tespit Komisyonu kararı, 22.12.2026
};

export function getMinWageGross(year: number): number {
  if (MIN_WAGE_GROSS_MINOR[year] !== undefined) return MIN_WAGE_GROSS_MINOR[year]!;
  const knownYears = Object.keys(MIN_WAGE_GROSS_MINOR).map(Number).sort((a, b) => b - a);
  return MIN_WAGE_GROSS_MINOR[knownYears[0]!]!;
}

export type IncomeTaxBracket = {
  upperLimitMinor: number;
  rateBp: number;
};

export const INCOME_TAX_BRACKETS: Record<number, readonly IncomeTaxBracket[]> = {
  2025: [
    { upperLimitMinor: 158_000_00, rateBp: 1500 },
    { upperLimitMinor: 330_000_00, rateBp: 2000 },
    { upperLimitMinor: 800_000_00, rateBp: 2700 },
    { upperLimitMinor: 4_300_000_00, rateBp: 3500 },
    { upperLimitMinor: Infinity, rateBp: 4000 },
  ],
  2026: [
    { upperLimitMinor: 190_000_00, rateBp: 1500 },
    { upperLimitMinor: 400_000_00, rateBp: 2000 },
    { upperLimitMinor: 1_500_000_00, rateBp: 2700 },
    { upperLimitMinor: 5_300_000_00, rateBp: 3500 },
    { upperLimitMinor: Infinity, rateBp: 4000 },
  ],
};

export function getIncomeTaxBrackets(year: number): readonly IncomeTaxBracket[] {
  if (INCOME_TAX_BRACKETS[year]) return INCOME_TAX_BRACKETS[year];
  const knownYears = Object.keys(INCOME_TAX_BRACKETS).map(Number).sort((a, b) => b - a);
  return INCOME_TAX_BRACKETS[knownYears[0]!]!;
}

export function getIncomeTaxBracketsMeta(year: number): { brackets: readonly IncomeTaxBracket[]; provisional: boolean } {
  const brackets = getIncomeTaxBrackets(year);
  const knownYears = Object.keys(INCOME_TAX_BRACKETS).map(Number);
  return { brackets, provisional: !knownYears.includes(year) };
}
