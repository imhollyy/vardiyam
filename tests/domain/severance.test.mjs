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

// C: noticeDays eşikleri (B6: ay bazında)
{
  // <6 ay → 14 gün
  assert.equal(noticeDays({ years: 0, months: 0, days: 0, totalDays: 0 }), 14);
  assert.equal(noticeDays({ years: 0, months: 5, days: 29, totalDays: 179 }), 14);
  // 6 ay → 28 gün
  assert.equal(noticeDays({ years: 0, months: 6, days: 0, totalDays: 182 }), 28);
  assert.equal(noticeDays({ years: 1, months: 5, days: 0, totalDays: 395 }), 28);
  // 18 ay → 42 gün
  assert.equal(noticeDays({ years: 1, months: 6, days: 0, totalDays: 548 }), 42);
  assert.equal(noticeDays({ years: 2, months: 11, days: 0, totalDays: 1000 }), 42);
  // 36 ay → 56 gün
  assert.equal(noticeDays({ years: 3, months: 0, days: 0, totalDays: 1096 }), 56);
  assert.equal(noticeDays({ years: 10, months: 0, days: 0, totalDays: 3650 }), 56);
}

// D: calculateSeparation RESIGN → 0 kıdem
{
  const r = calculateSeparation({
    startDate: '2020-01-01',
    exitDate: '2026-01-01',
    grossMonthlyMinor: 5_000_000,
    separationType: 'RESIGN',
  });
  assert.equal(r.severance.net, 0);
  assert.equal(r.notice.net, 0);
  assert.equal(r.totalNet, 0);
}

// E: calculateSeparation < 1 yıl → 0 kıdem
{
  const r = calculateSeparation({
    startDate: '2026-01-01',
    exitDate: '2026-06-15',
    grossMonthlyMinor: 5_000_000,
    separationType: 'EMPLOYER_NO_NOTICE',
  });
  assert.equal(r.severance.net, 0);
  assert.ok(r.notice.net > 0, 'ihbar tazminati olmali');
}

// F: calculateSeparation EMPLOYER_NO_NOTICE → ihbar tazminatı var
{
  const r = calculateSeparation({
    startDate: '2020-01-01',
    exitDate: '2026-06-15',
    grossMonthlyMinor: 3_000_000,
    separationType: 'EMPLOYER_NO_NOTICE',
  });
  assert.ok(r.severance.net > 0, 'kidem tazminati > 0');
  assert.ok(r.notice.net > 0, 'ihbar tazminati > 0 (EMPLOYER_NO_NOTICE)');
  assert.equal(r.notice.days, 56, '6+ yil: 8 hafta ihbar');
}

// G: calculateSeparation ENTITLED_EXIT → ihbar tazminatı yok
{
  const r = calculateSeparation({
    startDate: '2020-01-01',
    exitDate: '2026-06-15',
    grossMonthlyMinor: 3_000_000,
    separationType: 'ENTITLED_EXIT',
  });
  assert.ok(r.severance.net > 0, 'kidem tazminati > 0');
  assert.equal(r.notice.net, 0, 'ENTITLED_EXIT: ihbar yok');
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
  assert.ok(r.severance.net < 20_000_000 * 3, 'tavan limitledi');
}

// I: nextSeveranceMilestone gün kaldı hesabı
{
  const m = nextSeveranceMilestone('2020-06-15', '2026-06-01');
  assert.ok(m !== null);
  assert.ok(m.remainingDays > 0 && m.remainingDays <= 20);
  assert.ok(m.progressRatio > 0.9 && m.progressRatio <= 1);
}

// J: B5 kümülatif gelir vergisi — ihbar tazminatı
{
  // cumul 380.000 TL = 38.000.000 kuruş; aylık brüt 30.000 TL = 3.000.000
  // ihbar: 56 gün → 3.000.000×56/30 = 5.600.000
  // matrah 5.600.000, cumul 38.000.000:
  //   dilim2 (38M→40M): 2.000.000 × %20 = 400.000
  //   dilim3 (40M→150M): 3.600.000 × %27 = 972.000
  //   toplam = 1.372.000 kuruş = 13.720 TL
  const r = calculateSeparation({
    startDate: '2020-01-01',
    exitDate: '2026-07-27',
    grossMonthlyMinor: 3_000_000,
    separationType: 'EMPLOYER_NO_NOTICE',
    cumulativeTaxableMinor: 38_000_000,
  });
  assert.equal(r.notice.days, 56, 'ihbar günü 56 olmali');
  assert.equal(r.notice.incomeTax, 1_372_000, 'kümülatif 380k → ihbar GV 13.720 TL');
}

console.log('severance tests: PASS');
