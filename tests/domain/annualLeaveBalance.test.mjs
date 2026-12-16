import assert from 'node:assert/strict';
import test from 'node:test';

import {
  anniversaryDate,
  calculateAnnualLeaveBalance,
  formatLeaveDays,
  leaveUseDays,
  legalEntitlementDays,
  parseLeaveDays,
} from '../../src/domain/leave/annualLeaveBalance.ts';

const base = { openingDays: null, openingAsOf: null, minimum20: false, workSchedule: 'MON_FRI' };

test('yasal hak: 1–5 yıl 14, 6–14 yıl 20, 15+ yıl 26 gün', () => {
  assert.deepEqual([1, 5, 6, 14, 15, 30].map((n) => legalEntitlementDays(n)), [14, 14, 20, 20, 26, 26]);
  assert.equal(legalEntitlementDays(0), 0);
});

test('18 yaş altı / 50 yaş üstü: en az 20 gün', () => {
  assert.deepEqual([1, 5, 6, 15].map((n) => legalEntitlementDays(n, true)), [20, 20, 20, 26]);
});

test('29 Şubat başlangıcı artık olmayan yılda 28 Şubat yıldönümü', () => {
  assert.equal(anniversaryDate('2024-02-29', 1), '2025-02-28');
  assert.equal(anniversaryDate('2024-02-29', 4), '2028-02-29');
});

test('resmî tatil düşmez, arife en fazla yarım gün; hafta sonu işaretlendiyse düşer (vardiyalı)', () => {
  assert.equal(leaveUseDays({ localDate: '2025-08-16', halfDay: false }, 'MON_FRI'), 1); // cumartesi
  assert.equal(leaveUseDays({ localDate: '2025-08-17', halfDay: false }, 'EVERY_DAY'), 1); // pazar, her gün çalışan
  assert.equal(leaveUseDays({ localDate: '2025-10-29', halfDay: false }, 'MON_FRI'), 0);
  assert.equal(leaveUseDays({ localDate: '2025-10-28', halfDay: false }, 'MON_FRI'), 0.5);
  assert.equal(leaveUseDays({ localDate: '2025-08-15', halfDay: true }, 'MON_FRI'), 0.5);
});

test('yasal hesap: işe başlamadan bugüne hak − kullanılan, planlanan ayrı', () => {
  const r = calculateAnnualLeaveBalance({
    ...base,
    startDate: '2023-04-03',
    today: '2026-12-16',
    uses: [
      { localDate: '2023-03-01', halfDay: false }, // işe başlamadan önce → sayılmaz
      { localDate: '2024-07-01', halfDay: false },
      { localDate: '2025-08-15', halfDay: true },
      { localDate: '2025-08-16', halfDay: false }, // cumartesi, işaretlendiyse düşer
      { localDate: '2025-10-29', halfDay: false },
      { localDate: '2025-10-28', halfDay: false },
      { localDate: '2027-01-04', halfDay: false },
    ],
  });
  assert.equal(r.mode, 'LEGAL');
  assert.deepEqual(r.accruals.map((a) => a.date), ['2024-04-03', '2025-04-03', '2026-04-03']);
  assert.equal(r.accruedDays, 42);
  assert.equal(r.usedDays, 3);
  assert.equal(r.remainingDays, 39);
  assert.equal(r.plannedDays, 1);
  assert.equal(r.remainingAfterPlannedDays, 38);
  assert.equal(r.fromTodayDays, 1);
  assert.deepEqual(r.nextAccrual, { date: '2027-04-03', serviceYears: 4, days: 14 });
});

test('açılış bakiyesi: girilen bakiye + sonraki yıldönümleri − o gün ve sonrasındaki izinler', () => {
  const r = calculateAnnualLeaveBalance({
    ...base,
    startDate: '2023-04-03',
    openingDays: 10,
    openingAsOf: '2026-12-16',
    today: '2027-04-10',
    uses: [
      { localDate: '2026-12-10', halfDay: false }, // bakiyeye zaten yansımış
      { localDate: '2026-12-16', halfDay: false }, // bakiyenin girildiği gün işaretlenen izin düşer
      { localDate: '2027-01-05', halfDay: false },
      { localDate: '2027-01-06', halfDay: true },
    ],
  });
  assert.equal(r.mode, 'OPENING');
  assert.deepEqual(r.accruals, [{ date: '2027-04-03', serviceYears: 4, days: 14 }]);
  assert.equal(r.usedDays, 2.5);
  assert.equal(r.remainingDays, 21.5);
  assert.deepEqual(r.nextAccrual, { date: '2028-04-03', serviceYears: 5, days: 14 });
});

test('açılış günündeki yıldönümü bakiyeye dahil sayılır, tekrar eklenmez', () => {
  const r = calculateAnnualLeaveBalance({
    ...base, startDate: '2023-04-03', openingDays: 5, openingAsOf: '2026-04-03', today: '2026-12-16', uses: [],
  });
  assert.equal(r.accruals.length, 0);
  assert.equal(r.remainingDays, 5);
});

test('5. yıldan sonra 20 güne geçer (6. hizmet yılı)', () => {
  const r = calculateAnnualLeaveBalance({
    ...base, startDate: '2020-01-02', openingDays: 0, openingAsOf: '2024-06-01', today: '2026-02-01', uses: [],
  });
  assert.deepEqual(r.accruals.map((a) => [a.serviceYears, a.days]), [[5, 14], [6, 20]]);
  assert.equal(r.remainingDays, 34);
});

test('bakiye eksiye düşebilir (avans izin)', () => {
  const r = calculateAnnualLeaveBalance({
    ...base, startDate: null, openingDays: 1, openingAsOf: '2026-12-01', today: '2026-12-16',
    uses: ['2026-12-02', '2026-12-03', '2026-12-04'].map((localDate) => ({ localDate, halfDay: false })),
  });
  assert.equal(r.remainingDays, -2);
  assert.equal(r.nextAccrual, null);
});

test('ne bakiye ne işe başlama tarihi varsa hesap yok', () => {
  assert.equal(calculateAnnualLeaveBalance({ ...base, startDate: null, today: '2026-12-16', uses: [] }), null);
});

test('bakiye girişi ayrıştırma', () => {
  assert.equal(parseLeaveDays('12'), 12);
  assert.equal(parseLeaveDays(' 12,5 '), 12.5);
  assert.equal(parseLeaveDays('-3'), -3);
  assert.equal(parseLeaveDays('−2,5'), -2.5);
  assert.equal(parseLeaveDays('12,3'), 12.5);
  assert.equal(parseLeaveDays(''), null);
  assert.equal(parseLeaveDays('abc'), null);
  assert.equal(parseLeaveDays('1000'), null);
});

test('gün biçimi', () => {
  assert.equal(formatLeaveDays(12), '12 gün');
  assert.equal(formatLeaveDays(12.5), '12,5 gün');
  assert.equal(formatLeaveDays(-3), '−3 gün');
});

test('bakiye girildikten SONRA geçmiş tarihe işaretlenen izin düşer; önce işaretlenmiş olan düşmez', () => {
  const r = calculateAnnualLeaveBalance({
    ...base,
    startDate: '2023-04-03',
    openingDays: 10,
    openingAsOf: '2026-12-16',
    openingSetAt: '2026-12-16T15:00:00.000Z',
    today: '2026-12-16',
    uses: [
      { localDate: '2026-12-01', halfDay: false, markedAt: '2026-12-02T08:00:00.000Z' }, // bakiyeden önce işaretlendi → dahil sayılır
      { localDate: '2026-12-08', halfDay: false, markedAt: '2026-12-16T19:00:00.000Z' }, // bakiyeden sonra işaretlendi → düşer
      { localDate: '2026-12-09', halfDay: true, markedAt: '2026-12-16T19:01:00.000Z' },
      { localDate: '2026-12-10', halfDay: false, markedAt: null }, // eski kayıt → düşmez
    ],
  });
  assert.equal(r.usedDays, 1.5);
  assert.equal(r.remainingAfterPlannedDays, 8.5);
  assert.equal(r.fromTodayDays, 0);
});
