// theme.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THEME_STATES, normalizeTheme, themeAttr } from './theme.js';

test('THEME_STATES is system → light → dark', () => {
  assert.deepEqual(THEME_STATES, ['system', 'light', 'dark']);
});

test('normalizeTheme passes valid states and falls back to system', () => {
  assert.equal(normalizeTheme('dark'), 'dark');
  assert.equal(normalizeTheme('light'), 'light');
  assert.equal(normalizeTheme('bogus'), 'system');
  assert.equal(normalizeTheme(undefined), 'system');
});

test('themeAttr returns the attribute value for explicit themes, null for system', () => {
  assert.equal(themeAttr('dark'), 'dark');
  assert.equal(themeAttr('light'), 'light');
  assert.equal(themeAttr('system'), null);
  assert.equal(themeAttr('bogus'), null); // normalized to system → null
});
