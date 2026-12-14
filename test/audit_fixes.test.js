import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as math from '../src/power_math.js';

const store = {};
global.localStorage = {
  getItem: (k) => store[k] ?? null,
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

test('readPowerWatts keeps milliwatts and megawatts apart', () => {
  const hass = {
    states: {
      'sensor.milli': { state: '500', attributes: { unit_of_measurement: 'mW' } },
      'sensor.mega': { state: '0.002', attributes: { unit_of_measurement: 'MW' } },
      'sensor.giga': { state: '0.000001', attributes: { unit_of_measurement: 'GW' } },
      'sensor.lower_kw': { state: '2', attributes: { unit_of_measurement: 'kw' } },
    },
  };
  assert.equal(math.readPowerWatts(hass, 'sensor.milli'), 0.5);
  assert.equal(math.readPowerWatts(hass, 'sensor.mega'), 2000);
  assert.equal(math.readPowerWatts(hass, 'sensor.giga'), 1000);
  assert.equal(math.readPowerWatts(hass, 'sensor.lower_kw'), 2000);
});

test('recordRollingSample ignores bursts of hass updates', () => {
  localStorage.removeItem('lpd_rolling_burst');
  const now = 1_700_000_000_000;
  for (let i = 0; i < 50; i += 1) math.recordRollingSample('burst', 1000 + i, now + i * 100);
  const window = math.recordRollingSample('burst', 2000, now + 60_000);
  assert.equal(window.length, 2);
  assert.equal(window[0].w, 1000);
  assert.equal(window[1].w, 2000);
  assert.equal(JSON.parse(localStorage.getItem('lpd_rolling_burst')).length, 2);
});

test('recordRollingSample starts fresh when stored data is not a list', () => {
  localStorage.setItem('lpd_rolling_bad', JSON.stringify({ t: 1 }));
  const window = math.recordRollingSample('bad', 500, 1_700_000_000_000);
  assert.deepEqual(window, [{ t: 1_700_000_000_000, w: 500 }]);
});

test('presetApi goes through hass.callApi so requests are authenticated', async () => {
  const calls = [];
  const hass = { callApi: async (...args) => { calls.push(args); return { dashboards: [] }; } };
  assert.equal(typeof math.presetApi, 'function');
  assert.deepEqual(await math.presetApi(hass, 'GET'), { dashboards: [] });
  await math.presetApi(hass, 'POST', { id: 'home' });
  assert.deepEqual(calls, [
    ['GET', 'live_power_dashboard/config', undefined],
    ['POST', 'live_power_dashboard/config', { id: 'home' }],
  ]);
});
