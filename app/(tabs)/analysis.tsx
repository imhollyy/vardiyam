import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, router } from 'expo-router';
import { useFocusedToday } from '@/src/hooks/useFocusedToday';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle, G, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import { useAppDatabase } from '@/src/data/AppDatabaseProvider';
import { getSettings } from '@/src/data/settingsRepository';
import { getAllExtraIncomes } from '@/src/data/extraIncomeRepository';
import { getSalaryHistory } from '@/src/data/salaryHistoryRepository';
import { type MonthlyStatement, type DerivedDay, type ExtraIncome, type SalaryHistoryEntry, getPayPeriod } from '@/src/domain/payroll/index';
import { loadAnnualLeaveBalance } from '@/src/features/leave/loadAnnualLeaveBalance';
import { formatLeaveDays, type AnnualLeaveBalance } from '@/src/domain/leave/annualLeaveBalance';
import { salaryOn } from '@/src/domain/payroll/salaryHistory';
import { calculateSeparation, grossFromNet, nextSeveranceMilestone, type SeparationType, type SeparationResult } from '@/src/domain/payroll/severance';
import { DateTimePickerField } from '@/src/components/ui/DateTimePickerField';
import { LockedAnalysisCard } from '@/src/features/premium/LockedAnalysisCard';
import { usePremium } from '@/src/features/premium/PremiumProvider';
import { formatTryMinor } from '@/src/domain/money';
import { loadPeriodDetails, type PeriodInfo } from '@/src/features/payroll/loadPeriodStatement';
import {
  computeShiftDistribution,
  computeDayOfWeekOvertime,
  computePeriodDelta,
  type ShiftDistribution,
  type DowOvertimeEntry,
} from '@/src/features/reports/reportCalculations';
import { useAppTheme } from '@/src/theme/AppThemeProvider';
import { fonts, layout, shiftPalette } from '@/src/theme/tokens';
import { Screen } from '@/src/components/ui/Screen';
import { Card } from '@/src/components/ui/Card';
import { PageHeading } from '@/src/components/ui/PageHeading';
import { InkCard, InkCardRow, InkCardStat } from '@/src/components/ui/InkCard';
import { SectionHeader } from '@/src/components/ui/SectionHeader';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { SkeletonCard } from '@/src/components/ui/Skeleton';
import { BottomSheet } from '@/src/components/ui/BottomSheet';
import { RaiseSimulatorCard } from '@/src/features/analysis/RaiseSimulatorCard';

const MONTH_NAMES = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

const SEPARATION_OPTIONS: { id: SeparationType; label: string }[] = [
  { id: 'EMPLOYER_NO_NOTICE', label: 'İhbarsız fesih' },
  { id: 'EMPLOYER_WITH_NOTICE', label: 'İhbarlı fesih' },
  { id: 'ENTITLED_EXIT', label: 'Emeklilik / Haklı çıkış' },
  { id: 'RESIGN', label: 'İstifa' },
];

const SHORT_MONTHS_TR = ['Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas','Ara'] as const;

function todayLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatCeilingPeriod(from: string, to: string): string {
  const fy = Number(from.split('-')[0]), fm = Number(from.split('-')[1]) - 1;
  const ty = Number(to.split('-')[0]), tm = Number(to.split('-')[1]) - 1;
  return fy === ty
    ? `${SHORT_MONTHS_TR[fm]}–${SHORT_MONTHS_TR[tm]} ${ty}`
    : `${SHORT_MONTHS_TR[fm]} ${fy}–${SHORT_MONTHS_TR[tm]} ${ty}`;
}

function formatDuration(d: { years: number; months: number; days: number }): string {
  const p: string[] = [];
  if (d.years > 0) p.push(`${d.years} yıl`);
  if (d.months > 0) p.push(`${d.months} ay`);
  if (d.days > 0) p.push(`${d.days} gün`);
  return p.length > 0 ? p.join(' ') : '0 gün';
}

function formatLocalDate(isoDate: string): string {
  const [y, m, day] = isoDate.split('-').map(Number) as [number, number, number];
  return `${day} ${MONTH_NAMES[m - 1] ?? ''} ${y}`;
}

function Sparkline({ values, color, width = 220, height = 40 }: {
  values: number[]; color: string; width?: number; height?: number;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = height - ((v - min) / range) * (height - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <Svg width={width} height={height} accessibilityLabel="Aylık net gelir sparkline">
      <Polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}

function OvertimeBarChart({ values, labels, color, maxVal, width = 280, height = 80 }: {
  values: number[]; labels: string[]; color: string; maxVal: number; width?: number; height?: number;
}) {
  if (values.every((v) => v === 0)) return null;
  const barW = Math.floor((width - (values.length - 1) * 4) / Math.max(values.length, 1));
  return (
    <Svg width={width} height={height + 14} accessibilityLabel="Aylık fazla mesai çubuk grafiği">
      {values.map((v, i) => {
        const h = maxVal > 0 ? Math.max(2, (v / maxVal) * height) : 2;
        const x = i * (barW + 4);
        const y = height - h;
        return (
          <G key={i}>
            <Rect x={x} y={y} width={barW} height={h} rx={2} fill={color} />
            <SvgText x={x + barW / 2} y={height + 11} fontSize={7} fill={color} textAnchor="middle">
              {labels[i]}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
}

function DonutChart({ slices, size = 110, strokeWidth = 18 }: {
  slices: { value: number; color: string; label: string }[];
  size?: number; strokeWidth?: number;
}) {
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const total = slices.reduce((s, sl) => s + sl.value, 0);
  if (total === 0) return null;
  const paths = slices.reduce<{ dash: number; gap: number; rot: number; color: string }[]>((acc, sl) => {
    const prevOffset = acc.reduce((s, p) => s + (p.dash / circumference), 0);
    const frac = sl.value / total;
    const dash = frac * circumference;
    const gap = circumference - dash;
    const rot = prevOffset * 360 - 90;
    return [...acc, { dash, gap, rot, color: sl.color }];
  }, []);
  return (
    <Svg width={size} height={size} accessibilityLabel="Gelir dağılımı donut grafiği">
      {paths.map((p, i) => (
        <Circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={p.color} strokeWidth={strokeWidth}
          strokeDasharray={`${p.dash} ${p.gap}`} rotation={p.rot} origin={`${cx}, ${cy}`} />
      ))}
    </Svg>
  );
}

function ProgressDonut({ ratio, color, trailColor, size = 80, strokeWidth = 10 }: {
  ratio: number; color: string; trailColor: string; size?: number; strokeWidth?: number;
}) {
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const filled = Math.min(1, Math.max(0, ratio)) * circumference;
  return (
    <Svg width={size} height={size} accessibilityLabel={`İzin kullanımı: %${Math.round(ratio * 100)}`}>
      <Circle cx={cx} cy={cy} r={r} fill="none" stroke={trailColor} strokeWidth={strokeWidth} />
      <Circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={strokeWidth}
        strokeDasharray={`${filled} ${circumference - filled}`} rotation={-90} origin={`${cx},${cy}`} strokeLinecap="round" />
    </Svg>
  );
}

export default function AnalysisScreen() {
  const { theme, mode } = useAppTheme();
  const database = useAppDatabase();
  const { isAnalysisUnlocked } = usePremium();

  const today = useFocusedToday(todayLocal);
  const currentYear = useMemo(() => Number(today.split('-')[0]), [today]);
  const [year, setYear] = useState(currentYear);
  const [statements, setStatements] = useState<MonthlyStatement[]>([]);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [grossMinor, setGrossMinor] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [shiftDist, setShiftDist] = useState<ShiftDistribution>({ day: 0, evening: 0, night: 0, leave: 0, holiday: 0 });
  const [dowOvertime, setDowOvertime] = useState<DowOvertimeEntry[]>([]);
  const [separationType, setSeparationType] = useState<SeparationType>('EMPLOYER_NO_NOTICE');
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [exitDate, setExitDate] = useState<string>(() => todayLocal());
  // Kullanıcı ayrılış tarihini elle seçmediyse "bugün"ü takip etsin.
  const exitDateTouched = useRef(false);
  useEffect(() => {
    if (!exitDateTouched.current) setExitDate(today);
  }, [today]);
  const [cumulativeTaxableForSep, setCumulativeTaxableForSep] = useState(0);
  const [salaryType, setSalaryType] = useState<'GROSS' | 'NET'>('GROSS');
  const [weekdayExtraBp, setWeekdayExtraBp] = useState(5000);
  const [extras, setExtras] = useState<ExtraIncome[]>([]);
  const [salaryHistory, setSalaryHistory] = useState<SalaryHistoryEntry[]>([]);

  // İlk yüklemede yükleniyor göstergesi; sonraki odaklanmalarda içerik yerinde kalıp sessizce tazelenir.
  const hasLoadedRef = useRef(false);
  const loadAnaliz = useCallback(async (yr: number) => {
    if (!hasLoadedRef.current) setLoading(true);
    try {
      const [settings, extrasList, salaryHist] = await Promise.all([
        getSettings(database),
        getAllExtraIncomes(database),
        getSalaryHistory(database),
      ]);
      const maxMonth = yr === currentYear ? new Date().getMonth() + 1 : 12;
      const stmts: MonthlyStatement[] = [];
      let cumulativeTaxable = 0;
      const allDays: DerivedDay[] = [];
      const mergedTemplateMap: Map<string, { startLocalTime: string }> = new Map();
      for (let m = 1; m <= maxMonth; m++) {
        const { start, end } = getPayPeriod(yr, m, settings.payday);
        const p: PeriodInfo = { start, end, label: `${MONTH_NAMES[m - 1]!} ${yr}` };
        const details = await loadPeriodDetails(database, p, cumulativeTaxable);
        stmts.push(details.statement);
        allDays.push(...details.days);
        details.templateMap.forEach((v, k) => { mergedTemplateMap.set(k, v); });
        cumulativeTaxable += details.statement.grossMinor - details.statement.sgkWorkerMinor - details.statement.unemploymentWorkerMinor;
      }
      const yearStart = `${yr}-01-01`;
      const yearEnd = `${yr}-12-31`;
      setStatements(stmts);
      setStartDate(settings.startDate ?? null);
      setGrossMinor(settings.salaryMinor ?? 0);
      setSalaryType(settings.salaryType ?? 'GROSS');
      setWeekdayExtraBp(settings.weekdayExtraBp ?? 5000);
      setExtras(extrasList);
      setSalaryHistory(salaryHist);
      setCumulativeTaxableForSep(cumulativeTaxable);
      setShiftDist(computeShiftDistribution(allDays, mergedTemplateMap, yearStart, yearEnd, todayLocal()));
      setDowOvertime(computeDayOfWeekOvertime(allDays));
      setLoaded(true);
      hasLoadedRef.current = true;
    } finally {
      setLoading(false);
    }
  }, [database, currentYear]);

  // Ayarlarda değişen her değer (işe başlama, maaş, maaş günü, ek gelir…) bu ekrana dönüldüğünde yansısın:
  // her odaklanmada yeniden yükle.
  useFocusEffect(
    useCallback(() => {
      void loadAnaliz(year);
    }, [loadAnaliz, year]),
  );

  const handleYearChange = useCallback((direction: -1 | 1) => {
    const newYear = year + direction;
    if (newYear > currentYear) return;
    setYear(newYear);
    setLoaded(false);
    void loadAnaliz(newYear);
  }, [year, currentYear, loadAnaliz]);

  const totalNet = statements.reduce((s, st) => s + st.netMinor, 0);
  const totalGross = statements.reduce((s, st) => s + st.grossMinor, 0);
  const totalOvertime = statements.reduce((s, st) => s + st.overtimeMinor, 0);
  const totalOvertimeMin = statements.reduce((s, st) => s + st.scheduledOvertimeMinutes + st.manualOvertimeMinutes, 0);
  const totalWorkedDays = statements.reduce((s, st) => s + st.workedDays, 0);
  const maxOvertimeMin = Math.max(...statements.map((s) => s.scheduledOvertimeMinutes + s.manualOvertimeMinutes), 1);
  const sparkValues = statements.map((s) => s.netMinor);
  const overtimeValues = statements.map((s) => s.scheduledOvertimeMinutes + s.manualOvertimeMinutes);
  const monthLabels = statements.map((_, i) => MONTH_NAMES[i]?.slice(0, 3) ?? '');

  // Yıllık izin bakiyesi takvimdeki işaretlerle değişir: her odaklanmada yeniden hesapla.
  const [annualLeave, setAnnualLeave] = useState<AnnualLeaveBalance | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        try {
          const s = await getSettings(database);
          const b = await loadAnnualLeaveBalance(database, s, today);
          if (active) setAnnualLeave(b);
        } catch {
          if (active) setAnnualLeave(null);
        }
      })();
      return () => { active = false; };
    }, [database, today]),
  );
  const annualLeaveTotal = annualLeave ? annualLeave.openingDays + annualLeave.accruedDays : 0;

  const separationGrossMinor = useMemo((): number => {
    const baseGross = salaryHistory.length > 0 ? (salaryOn(exitDate, salaryHistory) ?? grossMinor) : grossMinor;
    const exitYear = Number(exitDate.split('-')[0]);
    const exitMonth = Number(exitDate.split('-')[1]);
    const gross = salaryType === 'NET' ? grossFromNet(baseGross, exitYear, exitMonth) : baseGross;
    const monthlyExtras = extras.reduce((sum, e) => {
      if (e.frequency === 'MONTHLY') return sum + e.amountMinor;
      if (e.frequency === 'QUARTERLY') return sum + Math.round(e.amountMinor / 3);
      if (e.frequency === 'BIANNUAL') return sum + Math.round(e.amountMinor / 6);
      if (e.frequency === 'ANNUAL') return sum + Math.round(e.amountMinor / 12);
      return sum; // ONCE excluded
    }, 0);
    return gross + monthlyExtras;
  }, [exitDate, grossMinor, salaryType, salaryHistory, extras]);

  const separationResult = useMemo((): SeparationResult | null => {
    if (!startDate || separationGrossMinor <= 0) return null;
    return calculateSeparation({
      startDate,
      exitDate,
      grossMonthlyMinor: separationGrossMinor,
      separationType,
      cumulativeTaxableMinor: cumulativeTaxableForSep,
      isApproximateGross: salaryType === 'NET',
    });
  }, [startDate, exitDate, separationGrossMinor, separationType, cumulativeTaxableForSep, salaryType]);

  const milestone = useMemo(() => {
    if (!startDate) return null;
    return nextSeveranceMilestone(startDate, exitDate);
  }, [startDate, exitDate]);

  const totalDeductions = totalGross - totalNet;
  const donutSlices = [
    { value: totalNet, color: theme.success, label: 'Net' },
    { value: totalDeductions > 0 ? totalDeductions : 0, color: theme.muted, label: 'Kesintiler' },
  ];
  const lastNetMinor = statements.length > 0 ? (statements[statements.length - 1]?.netMinor ?? 0) : 0;
  const prevNetMinor = statements.length > 1 ? (statements[statements.length - 2]?.netMinor ?? null) : null;
  const periodDelta = computePeriodDelta(lastNetMinor, prevNetMinor);
  const distItems: { label: string; count: number; color: string }[] = [
    { label: 'Gündüz', count: shiftDist.day, color: shiftPalette.day[mode].background },
    { label: 'Akşam', count: shiftDist.evening, color: shiftPalette.evening[mode].background },
    { label: 'Gece', count: shiftDist.night, color: shiftPalette.night[mode].background },
    { label: 'İzin', count: shiftDist.leave, color: shiftPalette.leave[mode].background },
    { label: 'Resmî tatil', count: shiftDist.holiday, color: shiftPalette.holiday[mode].background },
  ].filter((item) => item.count > 0);
  const maxDowMin = Math.max(...dowOvertime.map((d) => d.totalMinutes), 1);
  const bestDow = dowOvertime.reduce((best, d) => (d.totalMinutes > best.totalMinutes ? d : best), dowOvertime[0] ?? { label: '', totalMinutes: 0 });

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <PageHeading eyebrow="ANALİZ" title={`${year} Yılı`} subtitle="Yıllık gelir ve çalışma özeti" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Önceki yıl"
            onPress={() => handleYearChange(-1)}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: layout.radius.control, backgroundColor: theme.surfaceMuted }}
          >
            <Ionicons name="chevron-back" size={16} color={theme.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sonraki yıl"
            onPress={() => handleYearChange(1)}
            disabled={year >= currentYear}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: layout.radius.control, backgroundColor: theme.surfaceMuted, opacity: year >= currentYear ? 0.3 : 1 }}
          >
            <Ionicons name="chevron-forward" size={16} color={theme.ink} />
          </Pressable>
        </View>
      </View>

      {loading ? (
        <>
          <SkeletonCard rows={2} />
          <SkeletonCard rows={6} />
        </>
      ) : !loaded ? (
        <Pressable
          onPress={() => void loadAnaliz(year)}
          style={{ alignItems: 'center', paddingVertical: 24 }}
          accessibilityRole="button"
        >
          <Text style={{ fontFamily: fonts.semiBold, color: theme.accent, fontSize: layout.type.body }}>Analizi yükle</Text>
        </Pressable>
      ) : statements.length === 0 ? (
        <EmptyState icon="bar-chart-outline" title="Veri yok" body={`Bu yıl için hesaplama yok.\nVardiya ve maaş ayarlarını tamamla.`} />
      ) : (
        <>
          <InkCard eyebrow={`${year} Yılı Toplamı`} amount={formatTryMinor(totalNet)} daysLabel={`${totalWorkedDays} gün`}>
            <InkCardRow>
              <InkCardStat label="Brüt" value={formatTryMinor(totalGross)} />
              <InkCardStat label="Fazla mesai" value={formatTryMinor(totalOvertime)} />
            </InkCardRow>
            {periodDelta !== null ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 6 }}>
                <Ionicons accessible={false} name={periodDelta >= 0 ? 'trending-up' : 'trending-down'} size={14} color={periodDelta >= 0 ? theme.success : theme.danger} />
                <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: periodDelta >= 0 ? theme.success : theme.danger }}>
                  {periodDelta >= 0 ? '▲' : '▼'} {Math.abs(periodDelta)}% geçen aya göre
                </Text>
              </View>
            ) : null}
            {sparkValues.length >= 2 ? (
              <View style={{ alignItems: 'center', paddingTop: 8 }}>
                <Sparkline values={sparkValues} color={theme.onInk} />
              </View>
            ) : null}
          </InkCard>

          {!isAnalysisUnlocked ? <LockedAnalysisCard /> : (
          <>
          {totalOvertimeMin > 0 ? (
            <>
              <SectionHeader title="Bu ay ne kadar mesai yaptım?" />
              <Card>
                <View style={{ alignItems: 'center', paddingVertical: 8 }}>
                  <OvertimeBarChart values={overtimeValues} labels={monthLabels} color={theme.warning} maxVal={maxOvertimeMin} />
                </View>
                <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, textAlign: 'center', marginTop: 4 }}>
                  Toplam: {Math.floor(totalOvertimeMin / 60)}sa {totalOvertimeMin % 60}dk
                </Text>
              </Card>
            </>
          ) : null}

          {totalGross > 0 ? (
            <>
              <SectionHeader title="Param nereden geliyor?" />
              <Card>
                <View style={styles.donutRow}>
                  <DonutChart slices={donutSlices} />
                  <View style={{ gap: 8, flex: 1 }}>
                    {donutSlices.filter((s) => s.value > 0).map((sl) => (
                      <View key={sl.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: sl.color }} />
                        <View>
                          <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.ink }}>{sl.label}</Text>
                          <Text style={{ fontFamily: fonts.regular, fontSize: 11, color: theme.muted }}>
                            {formatTryMinor(sl.value)} · %{Math.round((sl.value / totalGross) * 100)}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              </Card>
            </>
          ) : null}

          {distItems.length > 0 ? (
            <>
              <SectionHeader title="Vardiya Dağılımı" />
              <Card>
                <View style={{ gap: 10 }}>
                  <View style={styles.stackedBar}>
                    {distItems.map((item) => (
                      <View key={item.label} style={{ flex: item.count, backgroundColor: item.color, height: 16, borderRadius: 4 }} accessibilityLabel={`${item.label}: ${item.count} gün`} />
                    ))}
                  </View>
                  <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>Takibe başladığın günden bugüne</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {distItems.map((item) => (
                      <View key={item.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: item.color }} />
                        <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>{item.label} {item.count} gün</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </Card>
            </>
          ) : null}

          {dowOvertime.some((d) => d.totalMinutes > 0) ? (
            <>
              <SectionHeader title="En çok hangi gün kalıyorum fazla?" />
              <Card>
                <View style={{ gap: 8 }}>
                  <OvertimeBarChart values={dowOvertime.map((d) => d.totalMinutes)} labels={dowOvertime.map((d) => d.label)} color={theme.warning} maxVal={maxDowMin} width={280} height={70} />
                  {bestDow.totalMinutes > 0 ? (
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.muted, textAlign: 'center' }}>
                      En çok mesai yaptığın gün: {bestDow.label} ({Math.floor(bestDow.totalMinutes / 60)}sa {bestDow.totalMinutes % 60}dk)
                    </Text>
                  ) : null}
                </View>
              </Card>
            </>
          ) : null}

          {annualLeave ? (
            <>
              <SectionHeader title="Yıllık İzin" />
              <Card>
                <View style={styles.donutRow}>
                  <ProgressDonut
                    ratio={annualLeaveTotal > 0 ? Math.min(1, Math.max(0, (annualLeave.usedDays + annualLeave.plannedDays) / annualLeaveTotal)) : 1}
                    color={shiftPalette.leave[mode].text}
                    trailColor={shiftPalette.leave[mode].background}
                    size={80}
                  />
                  <View style={{ gap: 6, flex: 1 }}>
                    <Text style={{ fontFamily: fonts.extraBold, fontSize: layout.type.heading, color: annualLeave.remainingAfterPlannedDays < 0 ? theme.danger : theme.ink }}>
                      {formatLeaveDays(annualLeave.remainingAfterPlannedDays)} kaldı
                    </Text>
                    <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>
                      {`${formatLeaveDays(annualLeave.usedDays)} kullanıldı · ${formatLeaveDays(annualLeaveTotal)} hak`}
                    </Text>
                    {annualLeave.plannedDays > 0 ? (
                      <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>
                        {`${formatLeaveDays(annualLeave.plannedDays)} ileri tarihli izin dahil`}
                      </Text>
                    ) : null}
                    {annualLeave.remainingAfterPlannedDays < 0 ? (
                      <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.danger }}>Sonraki yılın izninden avans kullanıyorsun</Text>
                    ) : annualLeave.remainingAfterPlannedDays === 0 ? (
                      <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.danger }}>İzin hakkı tükendi</Text>
                    ) : null}
                    {annualLeave.nextAccrual ? (
                      <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>
                        {`${annualLeave.nextAccrual.date.split('-').reverse().join('.')} · +${annualLeave.nextAccrual.days} gün eklenecek`}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </Card>
            </>
          ) : null}

          <>
            <SectionHeader
              title="Tazminat Tahmini"
              right={
                <Pressable
                  onPress={() => setInfoSheetOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Tazminat ve ihbar hakkında bilgi"
                  style={{ padding: 4, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ionicons name="help-circle-outline" size={20} color={theme.muted} />
                </Pressable>
              }
            />
            {!startDate ? (
              <Card>
                <View style={{ gap: 12, alignItems: 'center', paddingVertical: 8 }}>
                  <Ionicons accessible={false} name="briefcase-outline" size={32} color={theme.muted} />
                  <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, textAlign: 'center' }}>
                    Tazminat tahmini için işe başlama tarihini girin
                  </Text>
                  <Pressable
                    onPress={() => router.push('/(tabs)/settings')}
                    accessibilityRole="button"
                    accessibilityLabel="Ayarlara git"
                    style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: layout.radius.control, backgroundColor: theme.inverse }}
                  >
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.onInverse }}>Ayarlara Git</Text>
                  </Pressable>
                </View>
              </Card>
            ) : separationResult !== null ? (
              <Card>
                <View style={{ gap: 14 }}>
                  {/* Çıkış tarihi */}
                  <DateTimePickerField
                    mode="date"
                    label="Çıkış tarihi"
                    value={exitDate}
                    timezone="Europe/Istanbul"
                    onChange={(d) => { if (!startDate || d >= startDate) { exitDateTouched.current = true; setExitDate(d); } }}
                  />

                  {/* Senaryo seçicisi */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {SEPARATION_OPTIONS.map((opt) => (
                      <Pressable
                        key={opt.id}
                        onPress={() => setSeparationType(opt.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: separationType === opt.id }}
                        style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: separationType === opt.id ? theme.inverse : theme.surfaceMuted }}
                      >
                        <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: separationType === opt.id ? theme.onInverse : theme.muted }}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  {/* Kıdem tazminatı */}
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 11, color: theme.muted, letterSpacing: 0.6 }}>KIDEM TAZMİNATI</Text>
                    {separationType !== 'RESIGN' && separationResult.serviceDuration.years >= 1 ? (
                      <>
                        <View style={styles.sepRow}>
                          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>Brüt</Text>
                          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.ink }}>{formatTryMinor(separationResult.severance.gross)}</Text>
                        </View>
                        <View style={styles.sepRow}>
                          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>Damga vergisi</Text>
                          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.danger }}>−{formatTryMinor(separationResult.severance.stamp)}</Text>
                        </View>
                        <View style={styles.sepRow}>
                          <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.ink }}>Ele geçen</Text>
                          <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.ink }}>{formatTryMinor(separationResult.severance.net)}</Text>
                        </View>
                      </>
                    ) : (
                      <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, opacity: 0.5 }}>Bu senaryoda ödenmez</Text>
                    )}
                  </View>

                  <View style={{ height: 1, backgroundColor: theme.surfaceMuted }} />

                  {/* İhbar tazminatı */}
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 11, color: theme.muted, letterSpacing: 0.6 }}>
                      İHBAR TAZMİNATI{separationResult.notice.days > 0 ? ` · ${Math.round(separationResult.notice.days / 7)} HAFTA` : ''}
                    </Text>
                    {separationResult.notice.gross > 0 ? (
                      <>
                        <View style={styles.sepRow}>
                          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>Brüt</Text>
                          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.ink }}>{formatTryMinor(separationResult.notice.gross)}</Text>
                        </View>
                        <View style={styles.sepRow}>
                          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>Gelir vergisi</Text>
                          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.danger }}>−{formatTryMinor(separationResult.notice.incomeTax)}</Text>
                        </View>
                        <View style={styles.sepRow}>
                          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>Damga vergisi</Text>
                          <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.danger }}>−{formatTryMinor(separationResult.notice.stamp)}</Text>
                        </View>
                        <View style={styles.sepRow}>
                          <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.ink }}>Ele geçen</Text>
                          <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.ink }}>{formatTryMinor(separationResult.notice.net)}</Text>
                        </View>
                      </>
                    ) : (
                      <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, opacity: 0.5 }}>Bu senaryoda ödenmez</Text>
                    )}
                  </View>

                  <View style={{ height: 1, backgroundColor: theme.surfaceMuted }} />

                  {/* Toplam */}
                  <View style={styles.sepRow}>
                    <Text style={{ fontFamily: fonts.extraBold, fontSize: layout.type.body, color: theme.ink }}>Toplam ele geçen</Text>
                    <Text style={{ fontFamily: fonts.extraBold, fontSize: layout.type.body, color: theme.ink }}>{formatTryMinor(separationResult.totalNet)}</Text>
                  </View>

                  {/* Açıklama satırı */}
                  <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, lineHeight: 18 }}>
                    {formatDuration(separationResult.serviceDuration)}
                    {' · esas ücret '}{formatTryMinor(separationResult.baseMonthlyMinor)}
                    {' · tavan '}{formatTryMinor(separationResult.ceiling.minor)}{' ('}{formatCeilingPeriod(separationResult.ceiling.from, separationResult.ceiling.to)}{')'}
                    {separationResult.ceilingApplied ? ' · Tavan uygulandı' : ''}
                    {separationResult.ceiling.provisional ? ' · Geçici tavan' : ''}
                    {separationResult.approximateGross ? ' · Maaştan tahmini brüt' : ''}
                  </Text>

                  {/* Senaryo notu */}
                  {separationType === 'EMPLOYER_WITH_NOTICE' ? (
                    <View style={styles.noteBox}>
                      <Ionicons accessible={false} name="information-circle-outline" size={14} color={theme.muted} style={{ marginTop: 1 }} />
                      <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, flex: 1, lineHeight: 18 }}>
                        İşveren ihbar süresi boyunca günde 2 saat iş arama izni vermek zorundadır.
                      </Text>
                    </View>
                  ) : separationType === 'RESIGN' ? (
                    <View style={styles.noteBox}>
                      <Ionicons accessible={false} name="warning-outline" size={14} color={theme.warning} style={{ marginTop: 1 }} />
                      <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, flex: 1, lineHeight: 18 }}>
                        İstifa halinde ihbar süresine uymak zorunludur; aksi halde işçi ihbar tazminatı öder.
                      </Text>
                    </View>
                  ) : null}

                  {/* Kalan süre */}
                  {milestone !== null ? (
                    <View style={{ gap: 8, padding: 12, backgroundColor: theme.surfaceMuted, borderRadius: layout.radius.card }}>
                      <View style={styles.sepRow}>
                        <Text style={{ fontFamily: fonts.semiBold, fontSize: layout.type.caption, color: theme.ink }}>
                          Bir sonraki kıdem yılına
                        </Text>
                        <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>
                          {formatLocalDate(milestone.nextYearDate)}
                        </Text>
                      </View>
                      <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.surface ?? '#00000018', overflow: 'hidden' }}>
                        <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.accent, width: `${Math.round(milestone.progressRatio * 100)}%` }} />
                      </View>
                      <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted }}>
                        {milestone.remainingMonths > 0 ? `${milestone.remainingMonths} ay ` : ''}{milestone.remainingDaysInMonth} gün kaldı
                        {milestone.noticeChangesAtMilestone ? ` · İhbar ${milestone.currentNoticeDays}→${milestone.nextNoticeDays ?? '?'} güne çıkar` : ''}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </Card>
            ) : null}
          </>

          <SectionHeader title="Zam gelirse ne olur?" />
          {grossMinor > 0 ? (
            <RaiseSimulatorCard
              salaryMinor={grossMinor}
              salaryType={salaryType}
              weekdayExtraBp={weekdayExtraBp}
              years={[today.slice(0, 4), String(Number(today.slice(0, 4)) + 1)].map(Number)}
              defaultYear={Number(today.slice(5, 7)) >= 11 ? Number(today.slice(0, 4)) + 1 : Number(today.slice(0, 4))}
            />
          ) : (
            <Card>
              <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, textAlign: 'center' }}>
                Zam hesabı için maaşını Ayarlar bölümünden gir.
              </Text>
            </Card>
          )}

          <SectionHeader title="Aylık Dağılım" />
          <Card>
            {statements.map((stmt, i) => {
              const maxNet = Math.max(...statements.map((s) => s.netMinor), 1);
              const barWidth = Math.max(8, (stmt.netMinor / maxNet) * 100);
              return (
                <View key={i} style={styles.monthRow} accessibilityLabel={`${MONTH_NAMES[i]}: ${formatTryMinor(stmt.netMinor)}, ${stmt.workedDays} gün`}>
                  <Text style={[styles.monthLabel, { color: theme.ink }]}>{MONTH_NAMES[i]?.slice(0, 3)}</Text>
                  <View style={styles.barContainer}>
                    <View style={[styles.bar, { width: `${barWidth}%`, backgroundColor: theme.ink }]} />
                  </View>
                  <View style={styles.monthValues}>
                    <Text style={[styles.monthNet, { color: theme.ink }]}>{formatTryMinor(stmt.netMinor)}</Text>
                    <Text style={{ fontFamily: fonts.regular, color: theme.muted, fontSize: layout.type.caption }}>{stmt.workedDays} gün</Text>
                  </View>
                </View>
              );
            })}
          </Card>

          {statements.length < 3 ? (
            <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, textAlign: 'center' }}>
              Daha fazla veri girdikçe grafikler genişler
            </Text>
          ) : null}
          </>
          )}
        </>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingHorizontal: 4 }}>
        <Ionicons accessible={false} name="information-circle-outline" size={14} color={theme.muted} />
        <Text style={{ fontFamily: fonts.regular, color: theme.muted, fontSize: layout.type.caption, flex: 1, lineHeight: 18 }}>
          Tahmini hesaplamadır. Gerçek bordro değerlerinden farklılık gösterebilir.
        </Text>
      </View>

      <BottomSheet visible={infoSheetOpen} onClose={() => setInfoSheetOpen(false)}>
        <Text style={{ fontFamily: fonts.extraBold, fontSize: layout.type.heading, color: theme.ink, marginBottom: 4 }}>Kıdem Tazminatı</Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, lineHeight: 20, marginBottom: 12 }}>
          Her tam çalışma yılı için 30 günlük brüt ücret ödenir (4857 s. İş K. m.14). Yasal tavan aylıkla sınırlıdır; damga vergisi (‰7,59) kesilerek ödenir. Hak kazanma koşulları: en az 1 yıl hizmet, işveren feshi, emeklilik, askerlik veya kadın işçi için evlilik.
        </Text>
        <Text style={{ fontFamily: fonts.extraBold, fontSize: layout.type.heading, color: theme.ink, marginBottom: 4 }}>İhbar Tazminatı</Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, lineHeight: 20, marginBottom: 12 }}>
          4857 s. İş K. m.17 uyarınca ihbarsız işveren feshinde ödenir. Bildirim süreleri: 6 aydan az → 2 hafta, 6 ay–1,5 yıl → 4 hafta, 1,5–3 yıl → 6 hafta, 3 yıl ve üzeri → 8 hafta. Gelir vergisi ve damga vergisi uygulanır; SGK kesintisi yoktur.
        </Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: layout.type.caption, color: theme.muted, lineHeight: 20 }}>
          Bu tahmin güncel maaş ve hizmet süresine dayanır. Giydirilmiş brüt ücret (düzenli ikramiye, yemek, yol vb.) gerçek hesaplamada kullanılmalıdır.
        </Text>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  donutRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8 },
  stackedBar: { flexDirection: 'row', gap: 2, borderRadius: 4, overflow: 'hidden', height: 16 },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  monthLabel: { width: 32, fontFamily: fonts.bold, fontSize: layout.type.caption },
  barContainer: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(128,128,128,0.1)' },
  bar: { height: 8, borderRadius: 4 },
  monthValues: { alignItems: 'flex-end', minWidth: 80 },
  monthNet: { fontFamily: fonts.bold, fontSize: layout.type.caption },
  sepRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  noteBox: { flexDirection: 'row', gap: 6, backgroundColor: 'rgba(128,128,128,0.08)', borderRadius: 8, padding: 10 },
});
