import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRecord, dewPointF, feelsLikeF } from '../server/lib/normalize.js';

test('dew point is close to the reference value', () => {
  assert.ok(Math.abs(dewPointF(68, 50) - 48.6) < 0.5);
});

test('wind chill and heat index apply in their ranges', () => {
  assert.ok(feelsLikeF(30, 50, 15) < 20);
  assert.ok(feelsLikeF(95, 60, 0) > 105);
  assert.equal(feelsLikeF(65, 50, 5), 65);
});

test('Ambient cloud record keeps fields and timestamp', () => {
  const r = normalizeRecord({ dateutc: 1700000000000, tempf: 50.1, humidity: 40, feelsLike: 49, tz: 'America/New_York' });
  assert.equal(r.dateutc, 1700000000000);
  assert.equal(r.feelsLike, 49);
  assert.equal(r.tz, 'America/New_York');
});

test('station upload: strips secrets, maps aliases, parses dates', () => {
  const r = normalizeRecord({ PASSKEY: 'AA:BB', stationtype: 'x', dateutc: '2023-11-14+22:13:20', tempf: '41', baromin: '30.01', rainratein: '0.2', indoortempf: '70' });
  assert.equal(r.PASSKEY, undefined);
  assert.equal(r.stationtype, undefined);
  assert.equal(r.dateutc, Date.UTC(2023, 10, 14, 22, 13, 20));
  assert.equal(r.baromrelin, 30.01);
  assert.equal(r.hourlyrainin, 0.2);
  assert.equal(r.tempinf, 70);
  assert.ok(r.dewPoint === undefined); // no humidity, no dew point
});

test('future timestamps are clamped to now', () => {
  const r = normalizeRecord({ dateutc: Date.now() + 3600e3, tempf: 1 });
  assert.ok(r.dateutc <= Date.now());
});
