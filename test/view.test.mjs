import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterRows, sortRows, parseHash, toHash, loadSettings, saveSettings } from '../js/view.js';

const row = (id, program, bank, network, annualFee, totalSpend, months, netValue, pct) => ({
  card: { id, program, bank, network, annualFee },
  calc: { totalSpend, months, netValue, pct },
});
const rows = [
  row('a', 'aeroplan', 'TD', 'visa', 139, 5000, 4, 900, 18),
  row('b', 'scene-plus', 'Scotiabank', 'visa', 0, 1000, 3, 300, 30),
  row('c', 'aeroplan', 'RBC', 'mastercard', 599, 15000, 12, 1500, null),
  row('d', 'amex-mr', 'Amex', 'amex', 250, 3000, 3, 500, 16),
];
const ids = (rs) => rs.map((r) => r.card.id);
const noFilters = { maxSpend: null, maxMonths: null, programs: [], banks: [], networks: [] };
const f = (o) => ({ ...noFilters, ...o });

test('filters individually', () => {
  assert.deepEqual(ids(filterRows(rows, noFilters)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(filterRows(rows, f({ maxSpend: 5000 }))), ['a', 'b', 'd']);
  assert.deepEqual(ids(filterRows(rows, f({ maxMonths: 3 }))), ['b', 'd']);
  assert.deepEqual(ids(filterRows(rows, f({ programs: ['aeroplan'] }))), ['a', 'c']);
  assert.deepEqual(ids(filterRows(rows, f({ banks: ['Amex', 'TD'] }))), ['a', 'd']);
  assert.deepEqual(ids(filterRows(rows, f({ networks: ['visa'] }))), ['a', 'b']);
});

test('filters combined', () => {
  assert.deepEqual(ids(filterRows(rows, f({ maxSpend: 5000, programs: ['aeroplan'], networks: ['visa'] }))), ['a']);
  assert.deepEqual(ids(filterRows(rows, f({ maxMonths: 3, banks: ['TD'] }))), []);
});

test('sort pct desc puts null last', () => {
  assert.deepEqual(ids(sortRows(rows, 'pct', 'desc')), ['b', 'a', 'd', 'c']);
});
test('sort pct asc keeps null last', () => {
  assert.deepEqual(ids(sortRows(rows, 'pct', 'asc')), ['d', 'a', 'b', 'c']);
});
test('sort net desc, spend and fee, without mutating', () => {
  const copy = [...rows];
  assert.deepEqual(ids(sortRows(rows, 'net', 'desc')), ['c', 'a', 'd', 'b']);
  assert.deepEqual(ids(sortRows(rows, 'spend', 'asc')), ['b', 'd', 'a', 'c']);
  assert.deepEqual(ids(sortRows(rows, 'fee', 'desc')), ['c', 'd', 'a', 'b']);
  assert.deepEqual(rows, copy);
});

const defaults = { filters: noFilters, sort: 'net', dir: 'desc' };
test('hash round trip', () => {
  const s = {
    filters: { maxSpend: 5000, maxMonths: 6, programs: ['aeroplan', 'scene-plus'], banks: ['TD'], networks: ['visa', 'amex'] },
    sort: 'pct',
    dir: 'asc',
  };
  assert.deepEqual(parseHash(toHash(s)), s);
  assert.deepEqual(parseHash('#' + toHash(s)), s);
});
test('garbage and empty hash give defaults', () => {
  assert.deepEqual(parseHash('#garbage&&='), defaults);
  assert.deepEqual(parseHash(''), defaults);
  assert.deepEqual(parseHash('#sort=bogus&dir=up&spend=abc'), defaults);
});
test('toHash omits defaults', () => {
  assert.equal(toHash(defaults), '');
});

const fakeStorage = (init) => {
  const m = new Map(Object.entries(init ?? {}));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const defs = { aeroplan: 2, 'scene-plus': 1 };
test('invalid JSON gives defaults', () => {
  assert.deepEqual(loadSettings(fakeStorage({ 'welcome-mat:settings': '{not json' }), defs), { cpp: defs, includeAnniversary: true });
  assert.deepEqual(loadSettings(fakeStorage(), defs), { cpp: defs, includeAnniversary: true });
});
test('invalid stored values fall back per program', () => {
  const st = fakeStorage({ 'welcome-mat:settings': JSON.stringify({ cpp: { aeroplan: 'x', 'scene-plus': 0.9 } }) });
  assert.deepEqual(loadSettings(st, defs), { cpp: { aeroplan: 2, 'scene-plus': 0.9 }, includeAnniversary: true });
});
test('save then load round trips', () => {
  const st = fakeStorage();
  const s = { cpp: { aeroplan: 2.5, 'scene-plus': 0 }, includeAnniversary: false };
  saveSettings(st, s, defs);
  assert.deepEqual(loadSettings(st, defs), s);
});
test('only overrides are stored, so new defaults show through', () => {
  const st = fakeStorage();
  saveSettings(st, { cpp: { aeroplan: 2.5, 'scene-plus': 1 }, includeAnniversary: true }, defs);
  assert.deepEqual(JSON.parse(st.getItem('welcome-mat:settings')), { cpp: { aeroplan: 2.5 }, includeAnniversary: true });
  const loaded = loadSettings(st, { aeroplan: 2, 'scene-plus': 1.2 });
  assert.deepEqual(loaded.cpp, { aeroplan: 2.5, 'scene-plus': 1.2 });
});

test('maxMonths tolerates about 20 days but not a whole extra month', () => {
  const m = (months) => [row('x', 'p', 'b', 'n', 0, 1000, months, 0, 0)];
  assert.equal(filterRows(m(3.6), f({ maxMonths: 3 })).length, 1);
  assert.equal(filterRows(m(13), f({ maxMonths: 12 })).length, 0);
  assert.equal(filterRows(m(6), f({ maxMonths: 6 })).length, 1);
});
