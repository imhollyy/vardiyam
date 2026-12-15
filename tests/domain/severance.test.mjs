import assert from 'node:assert/strict';
import { serviceDuration, noticeDays, calculateSeparation, nextSeveranceMilestone } from '../../src/domain/payroll/severance.ts';

// A: serviceDuration temel hesap
{
  const d = serviceDuration('2020-01-15', '2026-06-15');
  assert.equal(d.years, 6);
  assert.equal(d.months, 5);
  assert.equal(d.days, 0);
  assert.ok(d.totalDays > 2300, 'totalDays expected > 2300');
}

// B: serviceDuration ay taşması
{
  const d = serviceDuration('2022-03-31', '2023-04-01');
  assert.equal(d.years, 1);
  assert.equal(d.months, 0);
  assert.equal(d.days, 1);
}

// C: noticeDays eşikleri
{
  assert.equal(noticeDays(0), 14);
  assert.equal(noticeDays(179), 14);
  assert.equal(noticeDays(180), 28);
  assert.equal(noticeDays(547), 28);
  assert.equal(noticeDays(548), 42);
  assert.equal(noticeDays(1095), 42);
  assert.equal(noticeDays(1096), 56);
  assert.equal(noticeDays(3000), 56);
}

// D: calculateSeparation RESIGN → 0 kıdem
{
  const r = calculateSeparation({
    startDate: '2020-01-01',
    exitDate: '2026-01-01',
    grossMonthlyMinor: 5_000_000,
    separationType: 'RESIGN',
  });
  assert.equal(r.severancePay, 0);
  assert.equal(r.noticePay, 0);
}

// E: calculateSeparation < 1 yıl → 0 kıdem
{
  const r = calculateSeparation({
    startDate: '2026-01-01',
    exitDate: '2026-06-15',
    grossMonthlyMinor: 5_000_000,
    separationType: 'EMPLOYER_NO_NOTICE',
  });
  assert.equal(r.severancePay, 0);
  assert.ok(r.noticePay > 0, 'ihbar tazminati olmali');
}

// F: calculateSeparation EMPLOYER_NO_NOTICE → ihbar tazminatı var
{
  const r = calculateSeparation({
    startDate: '2020-01-01',
    exitDate: '2026-06-15',
    grossMonthlyMinor: 3_000_000,
    separationType: 'EMPLOYER_NO_NOTICE',
  });
  assert.ok(r.severancePay > 0, 'kidem tazminati > 0');
  assert.ok(r.noticePay > 0, 'ihbar tazminati > 0 (EMPLOYER_NO_NOTICE)');
  assert.equal(r.noticeDays, 56, '6+ yil: 8 hafta ihbar');
}

// G: calculateSeparation ENTITLED_EXIT → ihbar tazminatı yok
{
  const r = calculateSeparation({
    startDate: '2020-01-01',
    exitDate: '2026-06-15',
    grossMonthlyMinor: 3_000_000,
    separationType: 'ENTITLED_EXIT',
  });
  assert.ok(r.severancePay > 0, 'kidem tazminati > 0');
  assert.equal(r.noticePay, 0, 'ENTITLED_EXIT: ihbar yok');
}

// H: tavan uygulanır
{
  const r = calculateSeparation({
    startDate: '2023-01-01',
    exitDate: '2026-01-01',
    grossMonthlyMinor: 20_000_000,
    separationType: 'ENTITLED_EXIT',
  });
  assert.ok(r.ceilingApplied, 'tavan uygulandi olmali');
  assert.ok(r.severancePay < 20_000_000 * 3, 'tavan limitledi');
}

// I: nextSeveranceMilestone gün kaldı hesabı
{
  const m = nextSeveranceMilestone('2020-06-15', '2026-06-01');
  assert.ok(m !== null);
  assert.ok(m.remainingDays > 0 && m.remainingDays <= 20);
  assert.ok(m.progressRatio > 0.9 && m.progressRatio <= 1);
}

console.log('severance tests: PASS');
