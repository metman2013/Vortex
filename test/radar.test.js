import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickRadarProvider, inNexradCoverage } from '../web/js/radar.js';

test('auto picks NEXRAD inside the contiguous US', () => {
  assert.equal(pickRadarProvider('auto', 43.31, -73.64), 'nexrad'); // Glens Falls, NY
  assert.equal(pickRadarProvider(undefined, 34.05, -118.24), 'nexrad'); // Los Angeles
});

test('auto picks RainViewer outside NEXRAD coverage or without a location', () => {
  assert.equal(pickRadarProvider('auto', 51.5, -0.13), 'rainviewer'); // London
  assert.equal(pickRadarProvider('auto', undefined, undefined), 'rainviewer');
  assert.equal(inNexradCoverage(61.2, -149.9), false); // Anchorage: not in the CONUS composite
});

test('an explicit provider is kept', () => {
  assert.equal(pickRadarProvider('RAINVIEWER', 43.31, -73.64), 'rainviewer');
  assert.equal(pickRadarProvider('nexrad', 51.5, -0.13), 'nexrad');
});
