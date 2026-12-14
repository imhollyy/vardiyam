import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { OFFICIAL_HOLIDAYS } from '@/src/config/holidays';
import { suggestBridgeLeaves, type BridgeSuggestion } from '@/src/domain/holiday/suggestBridgeLeaves';
import type { WorkSchedule } from '@/src/domain/payroll/types';
import { BottomSheet } from '@/src/components/ui/BottomSheet';
import { useAppTheme } from '@/src/theme/AppThemeProvider';
import { fonts, layout } from '@/src/theme/tokens';

const MONTH_NAMES_SHORT = [
  'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
  'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara',
];
const WEEKDAY_NAMES = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

type HolidayGroup = {
  key: string;
  name: string;
  startDate: string;
  endDate: string;
  hasHalfDay: boolean;
  isWeekend: boolean;
  isPast: boolean;
  isNext: boolean;
};

function formatHolidayDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-').map(Number) as [number, number, number];
  return `${d} ${MONTH_NAMES_SHORT[(m - 1) as number]}`;
}

function weekdayOf(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number) as [number, number, number];
  return WEEKDAY_NAMES[new Date(y, m - 1, d).getDay()] ?? '';
}

function isWeekendDay(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number) as [number, number, number];
  const dow = new Date(y, m - 1, d).getDay();
  return dow === 0 || dow === 6;
}

function extractBaseName(name: string): string {
  return name
    .replace(/ Arifesi$/, '')
    .replace(/ \d+\. Gün$/, '')
    .trim();
}

function addOneDayStr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number) as [number, number, number];
  const next = new Date(y, m - 1, d + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

function buildHolidayGroups(year: number, today: string): HolidayGroup[] {
  const yearHolidays = OFFICIAL_HOLIDAYS.filter((h) => h.date.startsWith(String(year)));
  if (yearHolidays.length === 0) return [];

  const groups: HolidayGroup[] = [];
  let i = 0;

  while (i < yearHolidays.length) {
    const first = yearHolidays[i]!;
    const baseName = extractBaseName(first.name);
    let end = first;
    let j = i + 1;

    while (j < yearHolidays.length) {
      const next = yearHolidays[j]!;
      const nextBase = extractBaseName(next.name);
      if (nextBase === baseName && next.date === addOneDayStr(end.date)) {
        end = next;
        j++;
      } else {
        break;
      }
    }

    groups.push({
      key: first.date,
      name: baseName,
      startDate: first.date,
      endDate: end.date,
      hasHalfDay: first.halfDay === true,
      isWeekend: isWeekendDay(first.date),
      isPast: end.date < today,
      isNext: false,
    });
    i = j;
  }

  const nextIdx = groups.findIndex((g) => !g.isPast);
  if (nextIdx !== -1) {
    groups[nextIdx] = { ...groups[nextIdx]!, isNext: true };
  }

  return groups;
}

function formatBridgeDates(s: BridgeSuggestion): string {
  return `${formatHolidayDate(s.startDate)} (${weekdayOf(s.startDate)}) – ${formatHolidayDate(s.endDate)} (${weekdayOf(s.endDate)})`;
}

type Props = {
  visible: boolean;
  onClose: () => void;
  holidayYear: number;
  setHolidayYear: (y: number) => void;
  today: string;
  workSchedule: WorkSchedule;
  onBridgeTap: (startDate: string) => void;
};

export function HolidaySheet({
  visible,
  onClose,
  holidayYear,
  setHolidayYear,
  today,
  workSchedule,
  onBridgeTap,
}: Props) {
  const { theme } = useAppTheme();

  const groups = useMemo(
    () => buildHolidayGroups(holidayYear, today),
    [holidayYear, today],
  );

  const bridgeSuggestions = useMemo(
    () =>
      suggestBridgeLeaves({
        year: holidayYear,
        holidays: OFFICIAL_HOLIDAYS,
        workSchedule,
        today,
        remainingAnnualLeaveDays: 14,
      }).slice(0, 3),
    [holidayYear, workSchedule, today],
  );

  const topSuggestion = bridgeSuggestions[0];

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      {/* Year navigation */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Önceki yıl"
          onPress={() => setHolidayYear(holidayYear - 1)}
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: layout.radius.control, backgroundColor: theme.surfaceMuted }}
        >
          <Ionicons name="chevron-back" size={18} color={theme.ink} />
        </Pressable>
        <Text style={{ fontFamily: fonts.extraBold, fontSize: layout.type.section, color: theme.ink }}>
          {holidayYear} Resmî Tatilleri
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sonraki yıl"
          onPress={() => setHolidayYear(holidayYear + 1)}
          style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: layout.radius.control, backgroundColor: theme.surfaceMuted }}
        >
          <Ionicons name="chevron-forward" size={18} color={theme.ink} />
        </Pressable>
      </View>

      {/* Holiday list */}
      {groups.length === 0 ? (
        <Text style={{ fontFamily: fonts.regular, color: theme.muted, fontSize: layout.type.body, paddingVertical: 16, textAlign: 'center' }}>
          {holidayYear} için tatil verisi yok
        </Text>
      ) : (
        groups.map((g) => (
          <View
            key={g.key}
            style={{
              paddingVertical: 10,
              borderBottomWidth: 1,
              borderBottomColor: theme.border,
              opacity: g.isPast ? 0.45 : 1,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.body, color: theme.ink }}>
                  {g.startDate === g.endDate
                    ? `${formatHolidayDate(g.startDate)} · ${weekdayOf(g.startDate)}`
                    : `${formatHolidayDate(g.startDate)} – ${formatHolidayDate(g.endDate)}`}
                </Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.body, color: theme.ink, marginTop: 1 }}>
                  {g.name}
                  {g.hasHalfDay ? ' · Yarım gün' : ''}
                </Text>
                {g.isWeekend && (
                  <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, marginTop: 2 }}>
                    Hafta sonuna denk geliyor
                  </Text>
                )}
              </View>
              {g.isNext && (
                <View style={{ backgroundColor: theme.accentSurface, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, marginLeft: 8 }}>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.accent }}>
                    Sıradaki
                  </Text>
                </View>
              )}
            </View>
          </View>
        ))
      )}

      {/* Bridge suggestions */}
      {bridgeSuggestions.length > 0 && (
        <>
          <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 8 }} />
          <Text style={{ fontFamily: fonts.extraBold, fontSize: layout.type.section, color: theme.ink }}>
            Köprü İzin Önerileri
          </Text>
          {topSuggestion != null && (
            <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, marginTop: 2 }}>
              Bu yıl {topSuggestion.leaveDaysCount} gün izinle {topSuggestion.totalDays} gün tatil yapabilirsin
            </Text>
          )}
          {bridgeSuggestions.map((s) => (
            <Pressable
              key={s.startDate}
              accessibilityRole="button"
              accessibilityLabel={`${s.leaveDaysCount} gün izinle ${s.totalDays} gün tatil`}
              onPress={() => onBridgeTap(s.startDate)}
              style={{
                borderRadius: layout.radius.card,
                backgroundColor: s.insufficientLeave ? theme.warningSurface : theme.successSurface,
                padding: 14,
                marginTop: 4,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontFamily: fonts.extraBold, fontSize: layout.type.body, color: theme.ink }}>
                  {s.leaveDaysCount} gün izin → {s.totalDays} gün tatil
                </Text>
                <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.muted }}>
                  ×{s.efficiency.toFixed(1)}
                </Text>
              </View>
              <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, marginTop: 4 }}>
                {formatBridgeDates(s)}
              </Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, marginTop: 2 }}>
                İzin: {s.bridgeDays.map((d) => `${formatHolidayDate(d)} ${weekdayOf(d)}`).join(', ')}
              </Text>
              {s.insufficientLeave && (
                <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.warning, marginTop: 4 }}>
                  Yeterli izin bakiyesi olmayabilir
                </Text>
              )}
            </Pressable>
          ))}
        </>
      )}
    </BottomSheet>
  );
}
