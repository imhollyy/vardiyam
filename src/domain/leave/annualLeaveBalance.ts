/**
 * Yıllık izin bakiyesi (4857 s. İş Kanunu m.53).
 *
 * İki çalışma biçimi var:
 * - AÇILIŞ BAKİYESİ: Kullanıcı kurulumda ya da Ayarlar'da "şu an X gün iznim var" der.
 *   Bakiye: açılış + asOf'tan SONRA gelen yıldönümü hakları − (asOf günü ve sonrasına işaretli izinler
 *   + bakiye girildikten SONRA işaretlenen geçmiş tarihli izinler). (Ayarlar'daki form, bugün ve sonrasına işaretli izinleri
 *   geri ekleyerek önerir; böylece aynı izin iki kez düşülmez.)
 * - YASAL HESAP: Açılış bakiyesi yok ama işe başlama tarihi var. İşe başlamadan bugüne kadar
 *   dolan her hizmet yılı için yasal hak eklenir, işe başlamadan sonraki tüm izinler düşülür.
 *
 * Bakiye eksiye düşebilir (bazı işverenler sonraki yılın iznini avans olarak kullandırır).
 */
import { isHalfDayHoliday, isOfficialHoliday } from '../../config/holidays.ts';
import type { WorkSchedule } from '../payroll/types.ts';

/** markedAt: iznin uygulamada işaretlendiği an (ISO); eski kayıtlarda null. */
export type AnnualLeaveUse = { localDate: string; halfDay: boolean; markedAt?: string | null };

export type AnnualLeaveAccrual = { date: string; serviceYears: number; days: number };

export type AnnualLeaveInput = {
  startDate: string | null;
  /** Kullanıcının girdiği bakiye (gün). Eksi ve buçuklu olabilir. null = girilmedi. */
  openingDays: number | null;
  /** Bakiyenin girildiği tarih. */
  openingAsOf: string | null;
  /** Bakiyenin girildiği an (ISO). Bundan sonra işaretlenen izinler tarihine bakılmadan düşülür. */
  openingSetAt?: string | null;
  /** 18 yaşından küçük veya 50 yaş ve üstü: yıllık izin en az 20 gün. */
  minimum20: boolean;
  workSchedule: WorkSchedule;
  today: string;
  uses: readonly AnnualLeaveUse[];
};

export type AnnualLeaveBalance = {
  mode: 'OPENING' | 'LEGAL';
  /** Hesabın başladığı tarih (açılış tarihi ya da işe başlama tarihi). */
  countedFrom: string;
  openingDays: number;
  accruals: AnnualLeaveAccrual[];
  accruedDays: number;
  /** Bugüne kadar kullanılan (bugün dahil). */
  usedDays: number;
  /** Bugünden sonraya işaretlenmiş izinler. */
  plannedDays: number;
  /** Bugün itibarıyla kalan. */
  remainingDays: number;
  /** Planlanan izinler de düşüldükten sonra kalan. Ekranlarda ana rakam budur. */
  remainingAfterPlannedDays: number;
  /** Bugün ve sonrasına işaretlenmiş, bakiyeden düşülen izinler (Ayarlar'daki öneri için). */
  fromTodayDays: number;
  nextAccrual: AnnualLeaveAccrual | null;
};

/** Hizmet yılına göre yasal yıllık izin günü (m.53). */
export function legalEntitlementDays(serviceYears: number, minimum20 = false): number {
  if (serviceYears < 1) return 0;
  // 1–5 yıl (5 dahil): 14 · 5'ten fazla 15'ten az: 20 · 15 ve üstü: 26
  const base = serviceYears <= 5 ? 14 : serviceYears < 15 ? 20 : 26;
  return minimum20 ? Math.max(base, 20) : base;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Yıldönümü: 29 Şubat başlangıçlar artık olmayan yıllarda 28 Şubat'a düşer. */
export function anniversaryDate(startDate: string, years: number): string {
  const [y, m, d] = startDate.split('-').map(Number) as [number, number, number];
  const ty = y + years;
  const lastDay = new Date(ty, m, 0).getDate();
  return `${ty}-${pad(m)}-${pad(Math.min(d, lastDay))}`;
}

/**
 * Bir izin işaretinin bakiyeden kaç gün düşeceği. Resmî tatil yıllık izinden sayılmaz; yarım günlük
 * arifede en fazla yarım gün düşer. Hafta tatili otomatik çıkarılmaz: vardiyalı çalışanlarda
 * cumartesi/pazar iş günü olabilir ve kullanıcı izni yalnız çalışacağı günlere işaretler.
 */
export function leaveUseDays(use: AnnualLeaveUse, _workSchedule?: WorkSchedule): number {
  const requested = use.halfDay ? 0.5 : 1;
  if (isOfficialHoliday(use.localDate)) {
    return isHalfDayHoliday(use.localDate) ? Math.min(requested, 0.5) : 0;
  }
  return requested;
}

function accrualsBetween(
  startDate: string,
  afterExclusive: string | null,
  untilInclusive: string,
  minimum20: boolean,
): AnnualLeaveAccrual[] {
  const out: AnnualLeaveAccrual[] = [];
  for (let n = 1; n < 100; n++) {
    const date = anniversaryDate(startDate, n);
    if (date > untilInclusive) break;
    if (afterExclusive !== null && date <= afterExclusive) continue;
    out.push({ date, serviceYears: n, days: legalEntitlementDays(n, minimum20) });
  }
  return out;
}

function nextAccrualAfter(startDate: string, today: string, minimum20: boolean): AnnualLeaveAccrual {
  for (let n = 1; ; n++) {
    const date = anniversaryDate(startDate, n);
    if (date > today) return { date, serviceYears: n, days: legalEntitlementDays(n, minimum20) };
  }
}

const round2 = (x: number) => Math.round(x * 100) / 100;

export function calculateAnnualLeaveBalance(input: AnnualLeaveInput): AnnualLeaveBalance | null {
  const { startDate, openingDays, openingAsOf, minimum20, workSchedule, today, uses } = input;
  const openingSetAt = input.openingSetAt ?? null;

  let mode: AnnualLeaveBalance['mode'];
  let countedFrom: string;
  let base: number;
  let accruals: AnnualLeaveAccrual[];

  if (openingDays !== null && openingAsOf) {
    mode = 'OPENING';
    countedFrom = openingAsOf;
    base = openingDays;
    // Açılış günündeki yıldönümü, girilen bakiyeye dahil sayılır.
    accruals = startDate ? accrualsBetween(startDate, openingAsOf, today, minimum20) : [];
  } else if (startDate) {
    mode = 'LEGAL';
    countedFrom = startDate;
    base = 0;
    accruals = accrualsBetween(startDate, null, today, minimum20);
  } else {
    return null;
  }

  let usedDays = 0;
  let plannedDays = 0;
  let fromTodayDays = 0;
  for (const use of uses) {
    const markedAfterOpening = mode === 'OPENING' && openingSetAt !== null && !!use.markedAt && use.markedAt > openingSetAt;
    if (use.localDate < countedFrom && !markedAfterOpening) continue;
    if (startDate && use.localDate < startDate) continue;
    const amount = leaveUseDays(use, workSchedule);
    if (use.localDate >= today) fromTodayDays += amount;
    if (use.localDate > today) plannedDays += amount;
    else usedDays += amount;
  }

  const accruedDays = accruals.reduce((s, a) => s + a.days, 0);
  const remainingDays = round2(base + accruedDays - usedDays);

  return {
    mode,
    countedFrom,
    openingDays: base,
    accruals,
    accruedDays,
    usedDays: round2(usedDays),
    plannedDays: round2(plannedDays),
    remainingDays,
    remainingAfterPlannedDays: round2(remainingDays - plannedDays),
    fromTodayDays: round2(fromTodayDays),
    nextAccrual: startDate ? nextAccrualAfter(startDate, today, minimum20) : null,
  };
}

/** "12", "12,5", "-3", "−2,5" → sayı. Geçersizse null. Yarım gün hassasiyeti. */
export function parseLeaveDays(text: string): number | null {
  const t = text.trim().replace(/[−–]/g, '-').replace(',', '.');
  if (!/^-?\d{1,3}(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || Math.abs(n) > 365) return null;
  return Math.round(n * 2) / 2;
}

/** 12 → "12 gün", 12.5 → "12,5 gün", -3 → "−3 gün". */
export function formatLeaveDays(days: number): string {
  const abs = Math.abs(days);
  const s = Number.isInteger(abs) ? String(abs) : String(abs).replace('.', ',');
  return `${days < 0 ? '−' : ''}${s} gün`;
}
