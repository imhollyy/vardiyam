import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { initializeDatabase } from '../../src/data/database.ts';
import { getSettings, updateSettings } from '../../src/data/settingsRepository.ts';
import { getAnnualLeaveUses, upsertDayEntry } from '../../src/data/dayEntryRepository.ts';
import { loadAnnualLeaveBalance } from '../../src/features/leave/loadAnnualLeaveBalance.ts';

function adapter(sqlite) {
  const args = (p) => (p.length === 1 && Array.isArray(p[0]) ? p[0] : p);
  return {
    async execAsync(sql) { sqlite.exec(sql); },
    async getFirstAsync(sql, ...p) { return sqlite.prepare(sql).get(...args(p)) ?? null; },
    async getAllAsync(sql, ...p) { return sqlite.prepare(sql).all(...args(p)); },
    async runAsync(sql, ...p) { return sqlite.prepare(sql).run(...args(p)); },
    async withTransactionAsync(cb) { sqlite.exec('BEGIN;'); try { await cb(); sqlite.exec('COMMIT;'); } catch (e) { sqlite.exec('ROLLBACK;'); throw e; } },
  };
}

test('v110: yıllık izin ayarları kaydedilir ve okunur; varsayılan boş', async () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    const db = adapter(sqlite);
    await initializeDatabase(db);
    let s = await getSettings(db);
    assert.equal(s.annualLeaveOpeningDays, null);
    assert.equal(s.annualLeaveOpeningAsOf, null);
    assert.equal(s.annualLeaveMinimum20, false);
    await updateSettings(db, { annualLeaveOpeningDays: -2.5, annualLeaveOpeningAsOf: '2026-12-16', annualLeaveMinimum20: true });
    s = await getSettings(db);
    assert.equal(s.annualLeaveOpeningDays, -2.5);
    assert.equal(s.annualLeaveOpeningAsOf, '2026-12-16');
    assert.equal(s.annualLeaveMinimum20, true);
    await updateSettings(db, { annualLeaveOpeningDays: null, annualLeaveOpeningAsOf: null });
    s = await getSettings(db);
    assert.equal(s.annualLeaveOpeningDays, null);
  } finally { sqlite.close(); }
});

test('bakiye: takvimdeki yıllık izinler veritabanından okunup düşülür', async () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    const db = adapter(sqlite);
    await initializeDatabase(db);
    await updateSettings(db, { workSchedule: 'MON_FRI', startDate: '2023-04-03', annualLeaveOpeningDays: 10, annualLeaveOpeningAsOf: '2026-12-01' });
    const leave = { shiftOverrideId: null, overtimeMinutes: 0, lateEarlyMinutes: 0, leaveType: 'ANNUAL', leaveHalfDay: false, leaveHours: 0, deductOverride: null, note: null };
    await upsertDayEntry(db, '2026-11-30', leave); // bakiyeden önce
    await upsertDayEntry(db, '2026-12-02', leave);
    await upsertDayEntry(db, '2026-12-03', { ...leave, leaveHalfDay: true });
    await upsertDayEntry(db, '2026-12-04', { ...leave, leaveType: 'SICK' }); // yıllık değil
    const uses = await getAnnualLeaveUses(db, '2026-12-01');
    assert.deepEqual(uses.map((u) => u.localDate), ['2026-12-02', '2026-12-03']);
    const b = await loadAnnualLeaveBalance(db, await getSettings(db), '2026-12-16');
    assert.equal(b.usedDays, 1.5);
    assert.equal(b.remainingDays, 8.5);
  } finally { sqlite.close(); }
});

test('geçmiş tarihe sonradan işaretlenen yıllık izin veritabanından okunup düşülür', async () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    const db = adapter(sqlite);
    await initializeDatabase(db);
    await updateSettings(db, {
      workSchedule: 'MON_FRI', startDate: '2023-04-03',
      annualLeaveOpeningDays: 10, annualLeaveOpeningAsOf: '2026-12-16', annualLeaveOpeningSetAt: '2000-01-01T00:00:00.000Z',
    });
    const leave = { shiftOverrideId: null, overtimeMinutes: 0, lateEarlyMinutes: 0, leaveType: 'ANNUAL', leaveHalfDay: false, leaveHours: 0, deductOverride: null, note: null };
    await upsertDayEntry(db, '2026-12-01', leave); // yeni kayıt (INSERT)
    await upsertDayEntry(db, '2026-12-02', { ...leave, leaveType: null }); // önce başka kayıt
    await upsertDayEntry(db, '2026-12-02', { leaveType: 'ANNUAL' }); // sonra izne çevrildi (UPDATE)
    const s = await getSettings(db);
    assert.equal(s.annualLeaveOpeningSetAt, '2000-01-01T00:00:00.000Z');
    const b = await loadAnnualLeaveBalance(db, s, '2026-12-16');
    assert.equal(b.usedDays, 2);
    assert.equal(b.remainingAfterPlannedDays, 8);
    await upsertDayEntry(db, '2026-12-02', { leaveType: null }); // izin kaldırıldı
    const b2 = await loadAnnualLeaveBalance(db, await getSettings(db), '2026-12-16');
    assert.equal(b2.remainingAfterPlannedDays, 9);
  } finally { sqlite.close(); }
});
