import assert from 'node:assert/strict';
import { simulateRaise, parsePercentBp } from '../../src/domain/payroll/raiseSimulation.ts';
import { computeNetFromGross } from '../../src/domain/payroll/index.ts';

// Brüt maaşa %20 zam: brüt ve mesai ücreti %20 artar, net fark pozitif
{
  const r = simulateRaise({ salaryMinor: 5_000_000, salaryType: 'GROSS', year: 2026, weekdayExtraBp: 5000, raise: { kind: 'PERCENT', percentBp: 2000 } });
  assert.ok(r);
  assert.equal(r.next.grossMinor, 6_000_000);
  assert.equal(r.raiseBp, 2000);
  assert.equal(r.current.januaryNetMinor, computeNetFromGross(5_000_000, 2026, 1, 0).netMinor);
  assert.ok(r.current.decemberNetMinor <= r.current.januaryNetMinor, 'yıl sonunda dilim artar');
  assert.ok(r.averageNetDiffMinor > 0);
  assert.equal(r.yearlyNetDiffMinor, r.next.yearlyNetMinor - r.current.yearlyNetMinor);
  // 50.000 / 225 = 222,22 → 22.222 kuruş × 1,5 = 33.333
  assert.equal(r.current.overtimeHourMinor, 33_333);
  assert.equal(r.next.overtimeHourMinor, Math.round(Math.round(6_000_000 / 225) * 1.5));
}

// Yeni maaş tutarı girme
{
  const r = simulateRaise({ salaryMinor: 4_000_000, salaryType: 'GROSS', year: 2027, weekdayExtraBp: 5000, raise: { kind: 'NEW_SALARY', newSalaryMinor: 5_000_000 } });
  assert.equal(r.raiseBp, 2500);
  assert.equal(r.next.grossMinor, 5_000_000);
}

// Net maaş: zam nete uygulanır, Ocak neti girilen nete çok yakın olur
{
  const r = simulateRaise({ salaryMinor: 3_000_000, salaryType: 'NET', year: 2026, weekdayExtraBp: 5000, raise: { kind: 'PERCENT', percentBp: 1000 } });
  assert.ok(Math.abs(r.current.januaryNetMinor - 3_000_000) <= 2);
  assert.ok(Math.abs(r.next.januaryNetMinor - 3_300_000) <= 2);
  assert.ok(r.next.grossMinor > r.current.grossMinor);
  assert.equal(r.current.overtimeHourMinor, Math.round(Math.round(3_000_000 / 225) * 1.5));
}

// Asgari ücrette net değişmez yıl boyunca (istisna)
{
  const r = simulateRaise({ salaryMinor: 3_303_000, salaryType: 'GROSS', year: 2026, weekdayExtraBp: 5000, raise: { kind: 'PERCENT', percentBp: 0 } });
  assert.equal(r.current.januaryNetMinor, r.current.decemberNetMinor);
  assert.equal(r.averageNetDiffMinor, 0);
}

// Geçersiz girişler
assert.equal(simulateRaise({ salaryMinor: 0, salaryType: 'GROSS', year: 2026, weekdayExtraBp: 5000, raise: { kind: 'PERCENT', percentBp: 1000 } }), null);
assert.equal(simulateRaise({ salaryMinor: 100, salaryType: 'GROSS', year: 2026, weekdayExtraBp: 5000, raise: { kind: 'NEW_SALARY', newSalaryMinor: 0 } }), null);

assert.equal(parsePercentBp('35'), 3500);
assert.equal(parsePercentBp('%27,5'), 2750);
assert.equal(parsePercentBp(''), null);
assert.equal(parsePercentBp('abc'), null);
assert.equal(parsePercentBp('2000'), null);
