import { Pressable, Text, View } from 'react-native';

import type { DerivedDay } from '@/src/domain/payroll/index';
import type { ShiftTemplate } from '@/src/domain/shift-cycle/index';
import { shiftKindOf } from '@/src/domain/shift-cycle/shiftKind';
import { colors, fonts, layout, shiftPalette } from '@/src/theme/tokens';

const WEEKDAY_HEADERS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

type Theme = (typeof colors)['light'] | (typeof colors)['dark'];

export type MonthGridProps = {
  year: number;
  month: number;
  today: string;
  dayMap: Map<string, DerivedDay>;
  templateMap: Map<string, ShiftTemplate>;
  theme: Theme;
  mode: 'light' | 'dark';
  onDayPress?: (date: string) => void;
};

function buildMonthCells(year: number, month: number): (string | null)[] {
  const first = new Date(year, month - 1, 1);
  const startDow = (first.getDay() + 6) % 7; // Mon=0
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: startDow }, () => null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return cells;
}

function cellBg(day: DerivedDay | undefined, templateMap: Map<string, ShiftTemplate>, mode: 'light' | 'dark'): string | undefined {
  if (!day) return undefined;
  if (day.status === 'LEAVE') return shiftPalette.leave[mode].background;
  if (day.status === 'HOLIDAY') return shiftPalette.holiday[mode].background;
  if (day.status === 'WORKED') {
    const tpl = day.shiftTemplateId ? templateMap.get(day.shiftTemplateId) : undefined;
    const kind = tpl ? shiftKindOf(tpl) : 'day';
    return shiftPalette[kind]?.[mode].background ?? shiftPalette.day[mode].background;
  }
  return undefined;
}

function cellFg(day: DerivedDay | undefined, templateMap: Map<string, ShiftTemplate>, mode: 'light' | 'dark', inkColor: string): string {
  if (!day) return inkColor;
  if (day.status === 'LEAVE') return shiftPalette.leave[mode].text;
  if (day.status === 'HOLIDAY') return shiftPalette.holiday[mode].text;
  if (day.status === 'WORKED') {
    const tpl = day.shiftTemplateId ? templateMap.get(day.shiftTemplateId) : undefined;
    const kind = tpl ? shiftKindOf(tpl) : 'day';
    return shiftPalette[kind]?.[mode].text ?? inkColor;
  }
  return inkColor;
}

function fmtMin(minutes: number): string {
  return minutes >= 60 ? `${Math.floor(minutes / 60)}sa` : `${minutes}dk`;
}

export function MonthGrid({ year, month, today, dayMap, templateMap, theme, mode, onDayPress }: MonthGridProps) {
  const cells = buildMonthCells(year, month);

  return (
    <View>
      <View style={{ flexDirection: 'row', marginBottom: 4 }}>
        {WEEKDAY_HEADERS.map((h) => (
          <Text
            key={h}
            maxFontSizeMultiplier={1.3}
            style={{ flex: 1, textAlign: 'center', fontSize: layout.type.caption, fontFamily: fonts.semiBold, color: theme.muted }}
          >
            {h}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((date, i) => {
          if (!date) return <View key={`e-${i}`} style={{ width: '14.28%', minHeight: 50 }} />;
          const day = dayMap.get(date);
          const isToday = date === today;
          const bg = cellBg(day, templateMap, mode);
          const fg = cellFg(day, templateMap, mode, theme.ink);
          const otMin = day?.overtimeMinutes ?? 0;
          const leMin = day?.lateEarlyMinutes ?? 0;
          const dateNum = date.split('-')[2] ?? '';

          const isFuture = date > today;

          const tpl = day?.shiftTemplateId ? templateMap.get(day.shiftTemplateId) : undefined;
          const kindLabel = tpl ? shiftKindOf(tpl) : day?.status === 'LEAVE' ? 'izin' : day?.status === 'HOLIDAY' ? 'tatil' : '';
          const a11yLabel = [
            dateNum,
            date === today ? 'bugün' : '',
            kindLabel,
            tpl?.name,
            otMin > 0 ? `fazla mesai ${fmtMin(otMin)}` : '',
            leMin > 0 ? `eksik ${fmtMin(leMin)}` : '',
          ].filter(Boolean).join(', ');

          return (
            <Pressable
              key={date}
              accessibilityRole="button"
              accessibilityLabel={a11yLabel}
              onPress={() => onDayPress?.(date)}
              style={({ pressed }) => ({ width: '14.28%', minHeight: 50, padding: 2, opacity: pressed ? 0.75 : (isFuture ? 0.6 : 1) })}
            >
              <View style={{
                flex: 1,
                borderRadius: layout.radius.day,
                backgroundColor: bg,
                borderWidth: isToday ? 2.5 : 0,
                borderColor: isToday ? theme.ink : 'transparent',
                padding: 3,
                alignItems: 'center',
                justifyContent: 'flex-start',
                minHeight: 46,
              }}>
                <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: isToday ? fonts.extraBold : fonts.semiBold, fontSize: 13, color: fg, lineHeight: 18 }}>
                  {dateNum}
                </Text>
                {(otMin > 0 || leMin > 0) ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 1, marginTop: 1 }}>
                    {otMin > 0 ? (
                      <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 8, fontFamily: fonts.bold, color: mode === 'dark' ? theme.onInverse : '#FFFFFF', backgroundColor: theme.warning, borderRadius: 4, overflow: 'hidden', paddingHorizontal: 2, lineHeight: 10 }}>
                        +{fmtMin(otMin)}
                      </Text>
                    ) : null}
                    {leMin > 0 ? (
                      <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 8, fontFamily: fonts.bold, color: theme.onDanger, backgroundColor: theme.danger, borderRadius: 4, overflow: 'hidden', paddingHorizontal: 2, lineHeight: 10 }}>
                        −{fmtMin(leMin)}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
