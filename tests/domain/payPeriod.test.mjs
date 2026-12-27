import assert from 'node:assert/strict';
import test from 'node:test';

import { getPayPeriodForDate, getPayPeriod, daysUntilPayday, nextPayment, paymentDateForPeriod } from '../../src/domain/payroll/index.ts';

test('dönem her zaman takvim ayı: maaş günü dönemi değiştirmez', () => {
  for (const payday of ['1', '5', '15', '16', '28', 'LAST']) {
    assert.deepEqual(getPayPeriod(2026, 12, payday), { start: '2026-12-01', end: '2026-12-31' });
  }
  assert.deepEqual(getPayPeriod(2026, 2, '5'), { start: '2026-02-01', end: '2026-02-28' });
  assert.deepEqual(getPayPeriod(2028, 2, 'LAST'), { start: '2028-02-01', end: '2028-02-29' });
});

test('getPayPeriodForDate: içinde bulunulan ay, etiket "Aralık 2026"', () => {
  const p = getPayPeriodForDate('2026-12-27', '5');
  assert.deepEqual(p, { start: '2026-12-01', end: '2026-12-31', label: 'Aralık 2026' });
  assert.equal(getPayPeriodForDate('2026-01-01', '15').start, '2026-01-01');
});

test('ödeme tarihi: ilk 15 gün → önceki ayın maaşı, sonrası → o ayın maaşı', () => {
  assert.equal(paymentDateForPeriod(2026, 12, '5'), '2027-01-05');
  assert.equal(paymentDateForPeriod(2026, 11, '15'), '2026-12-15');
  assert.equal(paymentDateForPeriod(2026, 11, '16'), '2026-11-16');
  assert.equal(paymentDateForPeriod(2026, 11, '28'), '2026-11-28');
  assert.equal(paymentDateForPeriod(2026, 2, 'LAST'), '2026-02-28');
  assert.equal(paymentDateForPeriod(2026, 2, '31'), '2026-02-28');
  assert.equal(paymentDateForPeriod(2026, 12, '1'), '2027-01-01');
});

test('nextPayment: maaş günü 5, 27 Aralık → 5 Ocak, Aralık maaşı', () => {
  assert.deepEqual(nextPayment('2026-12-27', '5'), { date: '2027-01-05', days: 9, periodYear: 2026, periodMonth: 12 });
});

test('nextPayment: maaş günü 5, 3 Aralık → 5 Aralık, Kasım maaşı', () => {
  assert.deepEqual(nextPayment('2026-12-03', '5'), { date: '2026-12-05', days: 2, periodYear: 2026, periodMonth: 11 });
});

test('nextPayment: maaş günü bugün → 0 gün', () => {
  assert.equal(daysUntilPayday('2026-12-05', '5'), 0);
  assert.equal(nextPayment('2026-12-05', '5').periodMonth, 11);
});

test('nextPayment: ay sonu ödemesi o ayın maaşı', () => {
  assert.deepEqual(nextPayment('2026-11-10', 'LAST'), { date: '2026-11-30', days: 20, periodYear: 2026, periodMonth: 11 });
  assert.deepEqual(nextPayment('2026-11-25', '20'), { date: '2026-12-20', days: 25, periodYear: 2026, periodMonth: 12 });
});

test('nextPayment: yıl dönümü', () => {
  assert.deepEqual(nextPayment('2026-12-31', '1'), { date: '2027-01-01', days: 1, periodYear: 2026, periodMonth: 12 });
});
