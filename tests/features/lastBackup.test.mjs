import assert from 'node:assert/strict';
import { describeLastBackup, backupFileName, BACKUP_STALE_DAYS } from '../../src/features/backup/lastBackup.ts';

const now = Date.parse('2026-12-25T15:00:00Z');
assert.deepEqual(describeLastBackup(null, now), { label: 'Henüz yedek almadın', stale: true, days: null });
assert.equal(describeLastBackup('bozuk', now).stale, true);
assert.equal(describeLastBackup('2026-12-25T10:00:00Z', now).label, 'Son yedek: bugün');
assert.equal(describeLastBackup('2026-12-24T10:00:00Z', now).label, 'Son yedek: dün');
const old = describeLastBackup('2026-11-20T10:00:00Z', now);
assert.equal(old.days, 35);
assert.equal(old.stale, true);
assert.equal(describeLastBackup(new Date(now - (BACKUP_STALE_DAYS - 1) * 86_400_000).toISOString(), now).stale, false);
// Gelecek tarih (saat farkı) negatif gün üretmez
assert.equal(describeLastBackup('2026-12-26T10:00:00Z', now).days, 0);

assert.equal(backupFileName(new Date(2026, 11, 5, 9, 7)), 'mesai-pusulasi-2026-12-05-0907.vdybackup');
