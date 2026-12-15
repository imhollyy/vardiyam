import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { initializeDatabase } from '../../src/data/database.ts';
import { getSalaryHistory, setCurrentSalary, upsertSalaryEntry } from '../../src/data/salaryHistoryRepository.ts';
import { salaryOn } from '../../src/domain/payroll/salaryHistory.ts';

function adapter(sqlite) {
  return {
    async execAsync(sql) { sqlite.exec(sql); },
    async getFirstAsync(sql, ...p) { return sqlite.prepare(sql).get(...p) ?? null; },
    async getAllAsync(sql, ...p) { return sqlite.prepare(sql).all(...p); },
    async runAsync(sql, ...p) { return sqlite.prepare(sql).run(...p); },
    async withTransactionAsync(cb) { sqlite.exec('BEGIN;'); try { await cb(); sqlite.exec('COMMIT;'); } catch (e) { sqlite.exec('ROLLBACK;'); throw e; } },
  };
}
let n = 0;
const id = () => `id-${++n}`;
async function fresh() {
  const sqlite = new DatabaseSync(':memory:');
  const db = adapter(sqlite);
  await initializeDatabase(db);
  return { sqlite, db };
}

test('setCurrentSalary: geçmiş boşsa başlangıç kaydı oluşturur', async () => {
  const { sqlite, db } = await fresh();
  try {
    await setCurrentSalary(db, 3_000_000, '2025-03-01', id);
    const h = await getSalaryHistory(db);
    assert.equal(h.length, 1);
    assert.equal(h[0].effectiveFrom, '2025-03-01');
    assert.equal(salaryOn('2026-12-01', h), 3_000_000);
  } finally { sqlite.close(); }
});

test('setCurrentSalary: tek kayıt varsa maaşı ve tarihi günceller (ayarlardan maaş değişikliği etkili olur)', async () => {
  const { sqlite, db } = await fresh();
  try {
    await upsertSalaryEntry(db, { id: 'a', effectiveFrom: '2020-01-01', salaryMinor: 2_000_000, createdAt: 'x' });
    await setCurrentSalary(db, 3_500_000, '2024-06-01', id);
    const h = await getSalaryHistory(db);
    assert.equal(h.length, 1);
    assert.equal(h[0].salaryMinor, 3_500_000);
    assert.equal(h[0].effectiveFrom, '2024-06-01');
    assert.equal(salaryOn('2026-12-01', h), 3_500_000);
  } finally { sqlite.close(); }
});

test('setCurrentSalary: zam kayıtları korunur, yalnız en son maaş düzeltilir', async () => {
  const { sqlite, db } = await fresh();
  try {
    await upsertSalaryEntry(db, { id: 'a', effectiveFrom: '2024-01-01', salaryMinor: 2_000_000, createdAt: 'x' });
    await upsertSalaryEntry(db, { id: 'b', effectiveFrom: '2026-01-01', salaryMinor: 2_500_000, createdAt: 'x' });
    await setCurrentSalary(db, 2_700_000, '2024-01-01', id);
    const h = await getSalaryHistory(db);
    assert.equal(h.length, 2);
    assert.equal(salaryOn('2025-06-01', h), 2_000_000);
    assert.equal(salaryOn('2026-06-01', h), 2_700_000);
  } finally { sqlite.close(); }
});
