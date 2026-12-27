import assert from 'node:assert/strict';
import { trUpper, weekdayOfLocalDate } from '../../src/utils/text.ts';
assert.equal(trUpper('Tahmini net'), 'TAHMİNİ NET');
assert.equal(trUpper('Yıllık izin'), 'YILLIK İZİN');
assert.equal(trUpper('Zam gelirse ne olur?'), 'ZAM GELİRSE NE OLUR?');
assert.equal(weekdayOfLocalDate('2026-12-27'), 0);
assert.equal(weekdayOfLocalDate('2026-12-28'), 1);
