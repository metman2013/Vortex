import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, photoFor, clearSkySolar } from '../web/js/conditions.js';

const base = { tempf: 60, humidity: 60, dewPoint: 46, windspeedmph: 4, hourlyrainin: 0 };

test('rain from the gauge, snow when cold', () => {
  assert.equal(classify({ ...base, hourlyrainin: 0.12 }).scene, 'rain');
  assert.equal(classify({ ...base, hourlyrainin: 0.5 }).label, 'Heavy rain');
  assert.equal(classify({ ...base, tempf: 30, hourlyrainin: 0.05 }).scene, 'snow');
});

test('model snow overrides a dry tipping bucket', () => {
  assert.equal(classify({ ...base, tempf: 31 }, { sky: { weather_code: 73, cloud_cover: 100 } }).scene, 'snow');
  // but model rain does not override a gauge reading zero
  assert.equal(classify(base, { sky: { weather_code: 63, cloud_cover: 100 } }).scene, 'cloudy');
  // and does apply when the station has no gauge
  assert.equal(classify({ tempf: 60 }, { sky: { weather_code: 63, cloud_cover: 100 } }).scene, 'rain');
});

test('storms from lightning or model code', () => {
  assert.equal(classify({ ...base, lightning_hour: 3 }).scene, 'storm');
  assert.equal(classify(base, { sky: { weather_code: 95 } }).scene, 'storm');
});

test('fog from saturation or model', () => {
  assert.equal(classify({ ...base, humidity: 99, dewPoint: 59.5, windspeedmph: 1 }).scene, 'fog');
  assert.equal(classify(base, { sky: { weather_code: 45, cloud_cover: 100 } }).scene, 'fog');
});

test('cloud cover from the model, or from the solar sensor', () => {
  assert.equal(classify(base, { day: true, sky: { cloud_cover: 5 } }).scene, 'clear-day');
  assert.equal(classify(base, { day: false, sky: { cloud_cover: 50 } }).scene, 'partly-night');
  assert.equal(classify(base, { day: true, sky: { cloud_cover: 95 } }).label, 'Overcast');
  const clear = clearSkySolar(50);
  assert.equal(classify({ ...base, solarradiation: clear * 0.95 }, { day: true, sunElevation: 50 }).scene, 'clear-day');
  assert.equal(classify({ ...base, solarradiation: clear * 0.15 }, { day: true, sunElevation: 50 }).scene, 'cloudy');
});

test('windy', () => {
  assert.equal(classify({ ...base, windspeedmph: 25 }, { sky: { cloud_cover: 10 } }).scene, 'wind');
});

test('custom photo fallbacks', () => {
  const photos = { rain: 'r.jpg', 'clear-day': 'cd.jpg', default: 'd.jpg' };
  assert.equal(photoFor({ scene: 'rain', day: true }, photos), 'r.jpg');
  assert.equal(photoFor({ scene: 'partly-day', day: true }, photos), 'cd.jpg');
  assert.equal(photoFor({ scene: 'snow', day: true }, photos), 'd.jpg');
  assert.equal(photoFor({ scene: 'snow', day: true }, {}), null);
});
