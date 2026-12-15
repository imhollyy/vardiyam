import type { OfficialHoliday } from '../../config/holidays.ts';
import type { WorkSchedule } from '../payroll/types.ts';

export type BridgeSuggestion = {
  /** Working days the user needs to take as annual leave. */
  bridgeDays: string[];
  /** Leave days needed (half-day arife in gap = 0.5). */
  leaveDaysCount: number;
  startDate: string;
  endDate: string;
  /** Calendar days in the continuous block (inclusive). */
  totalDays: number;
  /** totalDays / leaveDaysCount */
  efficiency: number;
  insufficientLeave: boolean;
};

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function dayDiff(earlier: string, later: string): number {
  const [ya, ma, da] = earlier.split('-').map(Number) as [number, number, number];
  const [yb, mb, db] = later.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
}

function dayOfWeek(date: string): number {
  // 0 = Mon … 5 = Sat, 6 = Sun
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

function isWeekend(date: string, workSchedule: WorkSchedule): boolean {
  const dow = dayOfWeek(date);
  if (workSchedule === 'MON_FRI') return dow >= 5; // Sat or Sun
  if (workSchedule === 'MON_SAT') return dow === 6; // Sun only
  return false;
}

function isFreeDay(date: string, workSchedule: WorkSchedule, holidaySet: Set<string>, halfDaySet: Set<string>): boolean {
  if (isWeekend(date, workSchedule)) return true;
  // Hafta içi arife: sabah çalışma, öğleden sonra tatil. Köprü hesabında çalışma günü sayılır (0.5 izin).
  const dow = dayOfWeek(date); // Mon=0 … Fri=4, Sat=5, Sun=6
  if (halfDaySet.has(date) && dow < 5) return false;
  return holidaySet.has(date);
}

function blockHasHoliday(start: string, end: string, holidaySet: Set<string>): boolean {
  let d = start;
  while (d <= end) {
    if (holidaySet.has(d)) return true;
    d = addDays(d, 1);
  }
  return false;
}

/**
 * Returns bridge-leave suggestions for the given year.
 * A bridge is 1–3 working days between two free blocks (weekend/holiday)
 * where filling the gap connects them into one longer continuous block.
 * At least one day on either side of the gap must be an official holiday.
 */
export function suggestBridgeLeaves(params: {
  year: number;
  holidays: readonly OfficialHoliday[];
  workSchedule: WorkSchedule;
  today: string;
  remainingAnnualLeaveDays: number;
}): BridgeSuggestion[] {
  const { year, holidays, workSchedule, today, remainingAnnualLeaveDays } = params;

  const holidaySet = new Set(holidays.map((h) => h.date));
  const halfDaySet = new Set(holidays.filter((h) => h.halfDay).map((h) => h.date));

  // Scan from late-prior-year to early-next-year to catch year-boundary bridges
  const scanStart = `${year - 1}-12-20`;
  const scanEnd = `${year + 1}-01-10`;
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  const suggestions: BridgeSuggestion[] = [];
  const seen = new Set<string>();

  let cur = scanStart;
  while (cur <= scanEnd) {
    if (isFreeDay(cur, workSchedule, holidaySet, halfDaySet)) {
      cur = addDays(cur, 1);
      continue;
    }

    // `cur` is a working day — collect the gap
    const gapDays: string[] = [];
    let gapCur = cur;
    while (gapCur <= scanEnd && !isFreeDay(gapCur, workSchedule, holidaySet, halfDaySet)) {
      gapDays.push(gapCur);
      gapCur = addDays(gapCur, 1);
    }

    // Arife yarım gün = 0.5 izin; efektif boşluk büyüklüğü 3.5'e kadar izin verilir
    const effectiveGapSize = gapDays.reduce((s, d) => s + (halfDaySet.has(d) ? 0.5 : 1), 0);
    if (effectiveGapSize < 0.5 || effectiveGapSize > 3.5) {
      cur = gapCur;
      continue;
    }

    const gapStart = gapDays[0]!;
    const leftEnd = addDays(gapStart, -1);
    const rightStart = gapCur; // first free day after gap

    // There must be a free block on the left
    if (!isFreeDay(leftEnd, workSchedule, holidaySet, halfDaySet)) {
      cur = gapCur;
      continue;
    }

    // Expand left free block
    let leftStart = leftEnd;
    for (;;) {
      const prev = addDays(leftStart, -1);
      if (isFreeDay(prev, workSchedule, holidaySet, halfDaySet)) {
        leftStart = prev;
      } else {
        break;
      }
    }

    // Expand right free block
    let rightEnd = rightStart;
    for (;;) {
      const next = addDays(rightEnd, 1);
      if (isFreeDay(next, workSchedule, holidaySet, halfDaySet)) {
        rightEnd = next;
      } else {
        break;
      }
    }

    // At least one side must contain an official holiday (not just weekend)
    const leftHasHoliday = blockHasHoliday(leftStart, leftEnd, holidaySet);
    const rightHasHoliday = blockHasHoliday(rightStart, rightEnd, holidaySet);
    if (!leftHasHoliday && !rightHasHoliday) {
      cur = gapCur;
      continue;
    }

    // The bridge must be relevant to this year
    const gapEndDay = gapDays[gapDays.length - 1]!;
    const anyInYear =
      (gapEndDay >= yearStart && gapStart <= yearEnd) ||
      (leftEnd >= yearStart && leftStart <= yearEnd) ||
      (rightEnd >= yearStart && rightStart <= yearEnd);
    if (!anyInYear) {
      cur = gapCur;
      continue;
    }

    // Skip entirely past bridges
    const blockEnd = rightEnd;
    if (blockEnd < today) {
      cur = gapCur;
      continue;
    }

    // Calculate leave cost: half-day arife in gap = 0.5 (normally arifes are free, so 0)
    const leaveDaysCount = gapDays.reduce(
      (sum, d) => sum + (halfDaySet.has(d) ? 0.5 : 1),
      0,
    );

    const blockStart = leftStart;
    const totalDays = dayDiff(blockStart, blockEnd) + 1;
    const efficiency = leaveDaysCount > 0 ? totalDays / leaveDaysCount : 0;

    const key = `${blockStart}:${blockEnd}`;
    if (!seen.has(key)) {
      seen.add(key);
      suggestions.push({
        bridgeDays: gapDays,
        leaveDaysCount,
        startDate: blockStart,
        endDate: blockEnd,
        totalDays,
        efficiency,
        insufficientLeave: leaveDaysCount > remainingAnnualLeaveDays,
      });
    }

    // Double-gap: when right block contains a holiday, check if there's
    // another working-day gap after it that connects to a further free block.
    if (rightHasHoliday) {
      let rgCur = addDays(rightEnd, 1);
      const rightGapDays: string[] = [];
      while (rgCur <= scanEnd && !isFreeDay(rgCur, workSchedule, holidaySet, halfDaySet)) {
        rightGapDays.push(rgCur);
        rgCur = addDays(rgCur, 1);
      }
      if (rightGapDays.length > 0 && rgCur <= scanEnd) {
        const rgEffective = rightGapDays.reduce((s, d) => s + (halfDaySet.has(d) ? 0.5 : 1), 0);
        const combinedLeaveDays = leaveDaysCount + rgEffective;
        if (rgEffective <= 3.5 && combinedLeaveDays <= 4) {
          let newRightEnd = rgCur;
          for (;;) {
            const next = addDays(newRightEnd, 1);
            if (next <= scanEnd && isFreeDay(next, workSchedule, holidaySet, halfDaySet)) {
              newRightEnd = next;
            } else {
              break;
            }
          }
          const combinedBlockEnd = newRightEnd;
          if (combinedBlockEnd >= today && combinedBlockEnd >= yearStart && blockStart <= yearEnd) {
            const combinedKey = `${blockStart}:${combinedBlockEnd}`;
            if (!seen.has(combinedKey)) {
              seen.add(combinedKey);
              const combinedTotalDays = dayDiff(blockStart, combinedBlockEnd) + 1;
              const combinedEfficiency = combinedLeaveDays > 0 ? combinedTotalDays / combinedLeaveDays : 0;
              suggestions.push({
                bridgeDays: [...gapDays, ...rightGapDays],
                leaveDaysCount: combinedLeaveDays,
                startDate: blockStart,
                endDate: combinedBlockEnd,
                totalDays: combinedTotalDays,
                efficiency: combinedEfficiency,
                insufficientLeave: combinedLeaveDays > remainingAnnualLeaveDays,
              });
            }
          }
        }
      }
    }

    cur = gapCur;
  }

  // Longest block first; for equal length, fewest leave days first
  return suggestions.sort((a, b) =>
    b.totalDays !== a.totalDays ? b.totalDays - a.totalDays : a.leaveDaysCount - b.leaveDaysCount,
  );
}
