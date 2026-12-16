import type { SQLiteDatabase } from 'expo-sqlite';

import { getAnnualLeaveUses } from '../../data/dayEntryRepository.ts';
import { calculateAnnualLeaveBalance, type AnnualLeaveBalance } from '../../domain/leave/annualLeaveBalance.ts';
import type { Settings } from '../../domain/payroll/types.ts';

/** Ayarlar + takvimdeki yıllık izin işaretlerinden güncel bakiyeyi hesaplar. */
export async function loadAnnualLeaveBalance(
  database: SQLiteDatabase,
  settings: Settings,
  today: string,
): Promise<AnnualLeaveBalance | null> {
  const openingDays = settings.annualLeaveOpeningDays ?? null;
  const openingAsOf = settings.annualLeaveOpeningAsOf ?? null;
  const from = openingDays !== null && openingAsOf ? openingAsOf : settings.startDate;
  if (!from) return null;
  const openingSetAt = openingDays !== null && openingAsOf ? settings.annualLeaveOpeningSetAt ?? null : null;
  const uses = await getAnnualLeaveUses(database, from, openingSetAt);
  return calculateAnnualLeaveBalance({
    startDate: settings.startDate,
    openingDays,
    openingAsOf,
    openingSetAt,
    minimum20: settings.annualLeaveMinimum20 ?? false,
    workSchedule: settings.workSchedule,
    today,
    uses,
  });
}
