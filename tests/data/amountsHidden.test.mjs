import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { initializeDatabase } from '../../src/data/database.ts';
import { getAmountsHidden, saveAmountsHidden } from '../../src/data/appPreferencesRepository.ts';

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

test('maaş gizleme tercihi: varsayılan görünür, kaydedilince kalıcı', async () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    const db = adapter(sqlite);
    await initializeDatabase(db);
    assert.equal(await getAmountsHidden(db), false);
    await saveAmountsHidden(db, true);
    assert.equal(await getAmountsHidden(db), true);
    await saveAmountsHidden(db, false);
    assert.equal(await getAmountsHidden(db), false);
  } finally { sqlite.close(); }
});
