import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { PRO_PRODUCT_ID, isAnalysisUnlocked, reconcileProFlag } from '../../src/features/premium/premium.ts';
import { AD_FALLBACK_MESSAGE, runRewardedFlow } from '../../src/features/premium/rewardedAd.ts';
import { clearProUnlocked, getProUnlocked, saveProUnlocked } from '../../src/data/appPreferencesRepository.ts';
import { resetAllData } from '../../src/data/resetRepository.ts';
import { initializeDatabase } from '../../src/data/database.ts';

function adapter(sqlite) {
  return {
    async execAsync(sql) { sqlite.exec(sql); },
    async getFirstAsync(sql, ...params) { return sqlite.prepare(sql).get(...params) ?? null; },
    async getAllAsync(sql, ...params) { return sqlite.prepare(sql).all(...params); },
    async runAsync(sql, ...params) { return sqlite.prepare(sql).run(...params); },
    async withTransactionAsync(callback) {
      sqlite.exec('BEGIN;');
      try { await callback(); sqlite.exec('COMMIT;'); } catch (error) { sqlite.exec('ROLLBACK;'); throw error; }
    },
  };
}

function memoryStorage(initial) {
  let flag = initial;
  return {
    storage: { get: async () => flag, set: async () => { flag = true; }, clear: async () => { flag = false; } },
    read: () => flag,
  };
}

test('isAnalysisUnlocked: Pro / oturum kombinasyonları', () => {
  assert.equal(isAnalysisUnlocked({ isPro: false, sessionUnlocked: false }), false);
  assert.equal(isAnalysisUnlocked({ isPro: false, sessionUnlocked: true }), true);
  assert.equal(isAnalysisUnlocked({ isPro: true, sessionUnlocked: false }), true);
  assert.equal(isAnalysisUnlocked({ isPro: true, sessionUnlocked: true }), true);
});

test('reconcileProFlag: ürün bulundu → bayrak açık', async () => {
  const { storage, read } = memoryStorage(false);
  assert.equal(await reconcileProFlag({ ok: true, productIds: ['x', PRO_PRODUCT_ID] }, storage), true);
  assert.equal(read(), true);
});

test('reconcileProFlag: başarılı sorgu, ürün yok → bayrak silinir (iade)', async () => {
  const { storage, read } = memoryStorage(true);
  assert.equal(await reconcileProFlag({ ok: true, productIds: ['x'] }, storage), false);
  assert.equal(read(), false);
});

test('reconcileProFlag: ağ hatası → bayrak değişmez', async () => {
  for (const initial of [true, false]) {
    const { storage, read } = memoryStorage(initial);
    assert.equal(await reconcileProFlag({ ok: false }, storage), initial);
    assert.equal(read(), initial);
  }
});

test('Sıfırlama pro_unlocked bayrağını siler; açılış geri yüklemesi Pro’yu geri getirir', async () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    const db = adapter(sqlite);
    await initializeDatabase(db);
    await saveProUnlocked(db);
    assert.equal(await getProUnlocked(db), true);

    await resetAllData(db);
    assert.equal(await getProUnlocked(db), false);

    const storage = { get: () => getProUnlocked(db), set: () => saveProUnlocked(db), clear: () => clearProUnlocked(db) };
    assert.equal(await reconcileProFlag({ ok: true, productIds: [PRO_PRODUCT_ID] }, storage), true);
    assert.equal(await getProUnlocked(db), true);
  } finally {
    sqlite.close();
  }
});

const handle = (result) => ({ show: async () => result });

test('runRewardedFlow: ödül kazanılırsa earned', async () => {
  const outcome = await runRewardedFlow({
    prepare: async () => ({ nonPersonalized: false }),
    load: async () => handle('earned'),
  });
  assert.deepEqual(outcome, { status: 'earned' });
});

test('runRewardedFlow: ödülsüz kapatma kilidi açmaz (dismissed)', async () => {
  const outcome = await runRewardedFlow({
    prepare: async () => ({ nonPersonalized: true }),
    load: async () => handle('dismissed'),
  });
  assert.deepEqual(outcome, { status: 'dismissed' });
});

test('runRewardedFlow: iki yükleme hatası → fallback mesajıyla açar', async () => {
  let attempts = 0;
  const outcome = await runRewardedFlow({
    prepare: async () => ({ nonPersonalized: true }),
    load: async () => { attempts++; throw new Error('no fill'); },
  });
  assert.equal(attempts, 2);
  assert.deepEqual(outcome, { status: 'fallback', message: AD_FALLBACK_MESSAGE });
});

test('runRewardedFlow: ilk yükleme hatası, ikincisi başarılı → earned', async () => {
  let attempts = 0;
  const outcome = await runRewardedFlow({
    prepare: async () => ({ nonPersonalized: false }),
    load: async () => { if (++attempts === 1) throw new Error('timeout'); return handle('earned'); },
  });
  assert.equal(attempts, 2);
  assert.deepEqual(outcome, { status: 'earned' });
});

test('runRewardedFlow: onay/ön hazırlık hatası (çevrimdışı) → fallback', async () => {
  const outcome = await runRewardedFlow({
    prepare: async () => { throw new Error('offline'); },
    load: async () => handle('earned'),
  });
  assert.equal(outcome.status, 'fallback');
});
