import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Card } from '@/src/components/ui/Card';
import { formatMoneyInput, formatTryMinor, parseTryMinor } from '@/src/domain/money';
import { parsePercentBp, simulateRaise } from '@/src/domain/payroll/raiseSimulation';
import { useAppTheme } from '@/src/theme/AppThemeProvider';
import { fonts, layout } from '@/src/theme/tokens';

type Mode = 'PERCENT' | 'NEW_SALARY';

const QUICK_PERCENTS = [10, 20, 30, 40];

function formatPercent(bp: number): string {
  const v = bp / 100;
  return `%${Number.isInteger(v) ? v : v.toFixed(1).replace('.', ',')}`;
}

function signed(minor: number): string {
  if (minor === 0) return formatTryMinor(0);
  return `${minor > 0 ? '+' : '−'}${formatTryMinor(Math.abs(minor))}`;
}

export function RaiseSimulatorCard({ salaryMinor, salaryType, weekdayExtraBp, years, defaultYear }: {
  salaryMinor: number;
  salaryType: 'GROSS' | 'NET';
  weekdayExtraBp: number;
  years: number[];
  defaultYear: number;
}) {
  const { theme } = useAppTheme();
  const [mode, setMode] = useState<Mode>('PERCENT');
  const [percentText, setPercentText] = useState('20');
  const [salaryText, setSalaryText] = useState('');
  const [year, setYear] = useState(defaultYear);

  const typeLabel = salaryType === 'GROSS' ? 'brüt' : 'net';

  const result = useMemo(() => {
    if (mode === 'PERCENT') {
      const bp = parsePercentBp(percentText);
      if (bp === null) return null;
      return simulateRaise({ salaryMinor, salaryType, year, weekdayExtraBp, raise: { kind: 'PERCENT', percentBp: bp } });
    }
    let minor: number;
    try { minor = parseTryMinor(salaryText); } catch { return null; }
    return simulateRaise({ salaryMinor, salaryType, year, weekdayExtraBp, raise: { kind: 'NEW_SALARY', newSalaryMinor: minor } });
  }, [mode, percentText, salaryText, salaryMinor, salaryType, year, weekdayExtraBp]);

  const chip = (selected: boolean) => ({
    backgroundColor: selected ? theme.inverse : theme.surfaceMuted,
  });
  const chipText = (selected: boolean) => ({
    color: selected ? theme.onInverse : theme.muted,
  });

  const row = (label: string, current: string, next: string, emphasize = false) => (
    <View style={styles.row} accessible accessibilityLabel={`${label}: şimdi ${current}, zamlı ${next}`}>
      <Text style={[styles.rowLabel, { color: emphasize ? theme.ink : theme.muted, fontFamily: emphasize ? fonts.semiBold : fonts.regular }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: theme.muted }]}>{current}</Text>
      <Text style={[styles.rowValue, { color: theme.ink, fontFamily: emphasize ? fonts.bold : fonts.semiBold }]}>{next}</Text>
    </View>
  );

  return (
    <Card>
      <View style={{ gap: 14 }}>
        <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, lineHeight: 18 }}>
          {`Şu anki ${typeLabel} maaşın ${formatTryMinor(salaryMinor)}. Zam oranını ya da yeni maaşı gir.`}
        </Text>

        <View style={styles.chips} accessibilityRole="radiogroup">
          {([['PERCENT', 'Zam oranı'], ['NEW_SALARY', 'Yeni maaş']] as const).map(([id, label]) => (
            <Pressable key={id} onPress={() => setMode(id)} accessibilityRole="radio" accessibilityState={{ checked: mode === id }} style={[styles.chip, chip(mode === id)]}>
              <Text style={[styles.chipText, chipText(mode === id)]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {mode === 'PERCENT' ? (
          <View style={{ gap: 8 }}>
            <View style={styles.chips}>
              {QUICK_PERCENTS.map((p) => {
                const selected = parsePercentBp(percentText) === p * 100;
                return (
                  <Pressable key={p} onPress={() => setPercentText(String(p))} accessibilityRole="button" accessibilityLabel={`Yüzde ${p} zam`} accessibilityState={{ selected }} style={[styles.chip, chip(selected)]}>
                    <Text style={[styles.chipText, chipText(selected)]}>{`%${p}`}</Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              accessibilityLabel="Zam oranı, yüzde"
              keyboardType="decimal-pad"
              value={percentText}
              onChangeText={(t) => setPercentText(t.replace(/[^0-9,.]/g, '').slice(0, 6))}
              placeholder="Örn. 27,5"
              placeholderTextColor={theme.muted}
              style={[styles.input, { borderColor: theme.border, color: theme.ink, backgroundColor: theme.surface }]}
            />
          </View>
        ) : (
          <TextInput
            accessibilityLabel={`Yeni ${typeLabel} maaş, TL`}
            keyboardType="number-pad"
            value={salaryText}
            onChangeText={(t) => setSalaryText(formatMoneyInput(t))}
            placeholder={`Yeni ${typeLabel} maaş (TL)`}
            placeholderTextColor={theme.muted}
            style={[styles.input, { borderColor: theme.border, color: theme.ink, backgroundColor: theme.surface }]}
          />
        )}

        {years.length > 1 ? (
          <View style={styles.chips} accessibilityRole="radiogroup">
            {years.map((y) => (
              <Pressable key={y} onPress={() => setYear(y)} accessibilityRole="radio" accessibilityLabel={`${y} vergi dilimleriyle hesapla`} accessibilityState={{ checked: year === y }} style={[styles.chip, chip(year === y)]}>
                <Text style={[styles.chipText, chipText(year === y)]}>{`${y} vergileri`}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {result ? (
          <View style={{ gap: 8 }}>
            <View style={styles.row}>
              <Text style={[styles.rowLabel, { color: theme.muted }]} />
              <Text style={[styles.rowHead, { color: theme.muted }]}>ŞİMDİ</Text>
              <Text style={[styles.rowHead, { color: theme.ink }]}>{`ZAMLI ${formatPercent(result.raiseBp)}`}</Text>
            </View>
            {row('Brüt', formatTryMinor(result.current.grossMinor), formatTryMinor(result.next.grossMinor))}
            {row('Ocak neti', formatTryMinor(result.current.januaryNetMinor), formatTryMinor(result.next.januaryNetMinor))}
            {row('Aralık neti', formatTryMinor(result.current.decemberNetMinor), formatTryMinor(result.next.decemberNetMinor))}
            {row('Ortalama net', formatTryMinor(result.current.averageNetMinor), formatTryMinor(result.next.averageNetMinor), true)}
            {row('1 saat mesai', formatTryMinor(result.current.overtimeHourMinor), formatTryMinor(result.next.overtimeHourMinor))}

            <View style={[styles.summary, { backgroundColor: theme.surfaceMuted }]}>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: theme.ink }]}>Ayda ortalama</Text>
                <Text style={[styles.summaryValue, { color: result.averageNetDiffMinor >= 0 ? theme.success : theme.danger }]}>{signed(result.averageNetDiffMinor)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: theme.ink }]}>Yılda toplam</Text>
                <Text style={[styles.summaryValue, { color: result.yearlyNetDiffMinor >= 0 ? theme.success : theme.danger }]}>{signed(result.yearlyNetDiffMinor)}</Text>
              </View>
            </View>
          </View>
        ) : (
          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>Geçerli bir oran veya tutar gir.</Text>
        )}

        <View style={styles.note}>
          <Ionicons accessible={false} name="information-circle-outline" size={14} color={theme.muted} style={{ marginTop: 1 }} />
          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, flex: 1, lineHeight: 18 }}>
            {'Gelir vergisi yıl içinde dilim atladıkça net düşer; bu yüzden Ocak ve Aralık neti farklı olabilir. BES, ek gelirler ve mesailer hariçtir.'}
            {salaryType === 'NET' ? ' Net maaşta brüt, bordro kurallarıyla tahmin edilir.' : ''}
            {year >= 2027 ? ' 2027 vergi dilimleri açıklanana kadar 2026 dilimleri kullanılır.' : ''}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, minHeight: 36, justifyContent: 'center' },
  chipText: { fontFamily: fonts.semiBold, fontSize: layout.type.caption },
  input: { borderWidth: 1, borderRadius: layout.radius.control, paddingHorizontal: 12, paddingVertical: 10, fontFamily: fonts.medium, fontSize: layout.type.body },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { flex: 1.1, fontSize: layout.type.caption },
  rowHead: { flex: 1, textAlign: 'right', fontFamily: fonts.semiBold, fontSize: 11, letterSpacing: 0.6 },
  rowValue: { flex: 1, textAlign: 'right', fontFamily: fonts.regular, fontSize: layout.type.caption },
  summary: { gap: 6, padding: 12, borderRadius: layout.radius.card, marginTop: 4 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontFamily: fonts.semiBold, fontSize: layout.type.caption },
  summaryValue: { fontFamily: fonts.extraBold, fontSize: layout.type.body },
  note: { flexDirection: 'row', gap: 6, backgroundColor: 'rgba(128,128,128,0.08)', borderRadius: 8, padding: 10 },
});
