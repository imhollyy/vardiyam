import assert from 'node:assert/strict';
import test from 'node:test';

import {
  parseRatePercent,
  formatRate,
  isPresetRate,
} from '../../src/features/settings/overtimeRateInput.ts';
import { calculateOvertime } from '../../src/domain/payroll/index.ts';

// --- parseRatePercent ---

test('parseRatePercent: "60" → 6000', () => {
  const r = parseRatePercent('60');
  assert.ok(r.ok);
  assert.equal(r.ok ? r.bp : null, 6000);
});

test('parseRatePercent: "0" → 0', () => {
  const r = parseRatePercent('0');
  assert.ok(r.ok);
  assert.equal(r.ok ? r.bp : null, 0);
});

test('parseRatePercent: "500" → 50000', () => {
  const r = parseRatePercent('500');
  assert.ok(r.ok);
  assert.equal(r.ok ? r.bp : null, 50000);
});

test('parseRatePercent: "501" → error', () => {
  assert.ok(!parseRatePercent('501').ok);
});

test('parseRatePercent: "-5" → error (non-digit)', () => {
  assert.ok(!parseRatePercent('-5').ok);
});

test('parseRatePercent: "" → error', () => {
  assert.ok(!parseRatePercent('').ok);
});

test('parseRatePercent: "abc" → error', () => {
  assert.ok(!parseRatePercent('abc').ok);
});

test('parseRatePercent: "12,5" → error (decimal)', () => {
  assert.ok(!parseRatePercent('12,5').ok);
});

test('parseRatePercent: "12.5" → error (decimal)', () => {
  assert.ok(!parseRatePercent('12.5').ok);
});

// --- formatRate ---

test('formatRate: 5000 → "%50 (1,5×)"', () => {
  assert.equal(formatRate(5000), '%50 (1,5×)');
});

test('formatRate: 6000 → "%60 (1,6×)"', () => {
  assert.equal(formatRate(6000), '%60 (1,6×)');
});

test('formatRate: 10000 → "%100 (2×)"', () => {
  assert.equal(formatRate(10000), '%100 (2×)');
});

test('formatRate: 2500 → "%25 (1,25×)"', () => {
  assert.equal(formatRate(2500), '%25 (1,25×)');
});

// --- isPresetRate ---

test('isPresetRate: matches preset', () => {
  assert.ok(isPresetRate(5000, [2500, 5000, 7500, 10000]));
});

test('isPresetRate: does not match preset', () => {
  assert.ok(!isPresetRate(6000, [2500, 5000, 7500, 10000]));
});

test('isPresetRate: empty presets', () => {
  assert.ok(!isPresetRate(5000, []));
});

// --- Özel %60 ile mesai hesabı (30.000 ₺ net maaş) ---
// Net 30.000 ₺ = 3.000.000 kuruş; saatlik = round(3.000.000 / 225) = 13333 kuruş/h
// 2h × 13333 × (10000+6000)/10000 = round(13333 × 2 × 1.6) = round(42665.6) = 42666 kuruş

test('calculateOvertime: özel %60 (6000 bp), 2 sa, net 30.000 ₺ → 42666 kuruş', () => {
  const MONTHLY = 3_000_000;
  const HOURLY = Math.round(MONTHLY / 225); // 13333
  const result = calculateOvertime(120, MONTHLY, 6000);
  const expected = Math.round(HOURLY * 2 * 16000 / 10000);
  assert.equal(result, expected); // 42666
});

// --- Hazır olmayan kayıtlı değer "Özel" olarak tanınıyor ---

test('isPresetRate: custom %60 NOT in weekday presets', () => {
  const WEEKDAY_PRESETS = [2500, 5000, 7500, 10000];
  assert.ok(!isPresetRate(6000, WEEKDAY_PRESETS));
});

test('isPresetRate: %50 IS in weekday presets', () => {
  const WEEKDAY_PRESETS = [2500, 5000, 7500, 10000];
  assert.ok(isPresetRate(5000, WEEKDAY_PRESETS));
});
