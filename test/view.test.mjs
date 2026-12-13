import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterRows, sortRows, limitRows, parseHash, toHash, loadSettings, saveSettings, FIXED_PROGRAMS } from '../js/view.js';

const row = (id, program, bank, network, annualFee, totalSpend, months, netValue, pct) => ({
  card: { id, program, bank, network, annualFee },
  calc: { totalSpend, months, netValue, pct, fees: annualFee, parts: [{ points: 0, spend: totalSpend, months }] },
});
const rows = [
  row('a', 'aeroplan', 'TD', 'visa', 139, 5000, 4, 900, 18),
  row('b', 'scene-plus', 'Scotiabank', 'visa', 0, 1000, 3, 300, 30),
  row('c', 'aeroplan', 'RBC', 'mastercard', 599, 15000, 12, 1500, null),
  row('d', 'amex-mr', 'Amex', 'amex', 250, 3000, 3, 500, 16),
];
const ids = (rs) => rs.map((r) => r.card.id);
const noFilters = { oneOff: null, monthly: null, maxMonths: null, type: null, programs: [], banks: [], networks: [] };
const f = (o) => ({ ...noFilters, ...o });

test('filters individually', () => {
  assert.deepEqual(ids(filterRows(rows, noFilters)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(filterRows(rows, f({ oneOff: 5000 }))), ['a', 'b', 'd']);
  assert.deepEqual(ids(filterRows(rows, f({ maxMonths: 3 }))), ['b', 'd']);
  assert.deepEqual(ids(filterRows(rows, f({ programs: ['aeroplan'] }))), ['a', 'c']);
  assert.deepEqual(ids(filterRows(rows, f({ banks: ['Amex', 'TD'] }))), ['a', 'd']);
  assert.deepEqual(ids(filterRows(rows, f({ networks: ['visa'] }))), ['a', 'b']);
});

test('filters combined', () => {
  assert.deepEqual(ids(filterRows(rows, f({ oneOff: 5000, programs: ['aeroplan'], networks: ['visa'] }))), ['a']);
  assert.deepEqual(ids(filterRows(rows, f({ maxMonths: 3, banks: ['TD'] }))), []);
});

test('sort pct desc: a no-spend offer with a positive net sorts as 0, above negative returns', () => {
  assert.deepEqual(ids(sortRows(rows, 'pct', 'desc')), ['b', 'a', 'd', 'c']);
  const neg = row('n', 'p', 'b', 'v', 0, 1000, 3, -100, -10);
  const free = row('f', 'p', 'b', 'v', 0, 0, 0, 200, null);
  const none = row('z', 'p', 'b', 'v', 0, 0, 0, 0, null);
  assert.deepEqual(ids(sortRows([none, neg, free, rows[1]], 'pct', 'desc')), ['b', 'f', 'n', 'z']);
  assert.deepEqual(ids(sortRows([none, neg, free, rows[1]], 'pct', 'asc')), ['n', 'f', 'b', 'z']);
});
test('sort value uses the reward value', () => {
  const v = (id, rewardValue) => ({ card: { id }, calc: { rewardValue } });
  assert.deepEqual(ids(sortRows([v('a', 500), v('b', 900), v('c', 100)], 'value', 'desc')), ['b', 'a', 'c']);
  assert.equal(parseHash('#sort=value').sort, 'value');
});
test('card type filter', () => {
  const p = { ...rows[0], card: { ...rows[0].card, id: 'p', business: false } };
  const b = { ...rows[0], card: { ...rows[0].card, id: 'b', business: true } };
  const u = { ...rows[0], card: { ...rows[0].card, id: 'u' } };
  assert.deepEqual(ids(filterRows([p, b, u], f({ type: 'business' }))), ['b']);
  assert.deepEqual(ids(filterRows([p, b, u], f({ type: 'personal' }))), ['p', 'u']);
  assert.deepEqual(ids(filterRows([p, b, u], f({}))), ['p', 'b', 'u']);
  assert.equal(parseHash('#type=other').filters.type, null);
});
test('sort net desc, spend and fee, without mutating', () => {
  const copy = [...rows];
  assert.deepEqual(ids(sortRows(rows, 'net', 'desc')), ['c', 'a', 'd', 'b']);
  assert.deepEqual(ids(sortRows(rows, 'spend', 'asc')), ['b', 'd', 'a', 'c']);
  assert.deepEqual(ids(sortRows(rows, 'fee', 'desc')), ['c', 'd', 'a', 'b']);
  assert.deepEqual(rows, copy);
});

const defaults = { filters: noFilters, sort: 'net', dir: 'desc', top: null };
test('hash round trip', () => {
  const s = {
    filters: { oneOff: 5000, monthly: 1500, maxMonths: 6, type: 'business', programs: ['aeroplan', 'scene-plus'], banks: ['TD'], networks: ['visa', 'amex'] },
    sort: 'pct',
    dir: 'asc',
    top: 10,
  };
  assert.deepEqual(parseHash(toHash(s)), s);
  assert.deepEqual(parseHash('#' + toHash(s)), s);
});
test('garbage and empty hash give defaults', () => {
  assert.deepEqual(parseHash('#garbage&&='), defaults);
  assert.deepEqual(parseHash(''), defaults);
  assert.deepEqual(parseHash('#sort=bogus&dir=up&spend=abc'), defaults);
});
test('top: garbage gives null, valid round-trips, null is omitted', () => {
  for (const bad of ['', 'abc', '0', '-3', '2.5', 'NaN']) assert.equal(parseHash('#top=' + bad).top, null);
  assert.equal(parseHash('#top=5').top, 5);
  assert.equal(toHash({ ...defaults, top: 20 }), 'top=20');
  assert.equal(toHash({ ...defaults, top: null }), '');
  assert.deepEqual(parseHash(toHash({ ...defaults, top: 20 })), { ...defaults, top: 20 });
});
test('limitRows keeps the first N, null means all, no mutation', () => {
  assert.deepEqual(ids(limitRows(rows, 2)), ['a', 'b']);
  assert.deepEqual(ids(limitRows(rows, null)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(limitRows(rows, 10)), ['a', 'b', 'c', 'd']);
  assert.equal(rows.length, 4);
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
  assert.deepEqual(loadSettings(fakeStorage({ 'welcome-mat:settings': '{not json' }), defs), { cpp: defs, includeAnniversary: true, includeSecondYearFee: true });
  assert.deepEqual(loadSettings(fakeStorage(), defs), { cpp: defs, includeAnniversary: true, includeSecondYearFee: true });
});
test('invalid stored values fall back per program', () => {
  const st = fakeStorage({ 'welcome-mat:settings': JSON.stringify({ cpp: { aeroplan: 'x', 'scene-plus': 0.9 } }) });
  assert.deepEqual(loadSettings(st, defs), { cpp: { aeroplan: 2, 'scene-plus': 0.9 }, includeAnniversary: true, includeSecondYearFee: true });
});
test('save then load round trips', () => {
  const st = fakeStorage();
  const s = { cpp: { aeroplan: 2.5, 'scene-plus': 0 }, includeAnniversary: false, includeSecondYearFee: false };
  saveSettings(st, s, defs);
  assert.deepEqual(loadSettings(st, defs), s);
});
test('only overrides are stored, so new defaults show through', () => {
  const st = fakeStorage();
  saveSettings(st, { cpp: { aeroplan: 2.5, 'scene-plus': 1 }, includeAnniversary: true, includeSecondYearFee: true }, defs);
  assert.deepEqual(JSON.parse(st.getItem('welcome-mat:settings')), { cpp: { aeroplan: 2.5 }, includeAnniversary: true, includeSecondYearFee: true });
  const loaded = loadSettings(st, { aeroplan: 2, 'scene-plus': 1.2 });
  assert.deepEqual(loaded.cpp, { aeroplan: 2.5, 'scene-plus': 1.2 });
});

test('cash back value cannot be overridden', () => {
  assert.ok(FIXED_PROGRAMS.includes('cash'));
  const st = fakeStorage({ 'welcome-mat:settings': JSON.stringify({ cpp: { cash: 0.5, aeroplan: 2.5 } }) });
  assert.deepEqual(loadSettings(st, { cash: 1, aeroplan: 2 }).cpp, { cash: 1, aeroplan: 2.5 });
});

test('maxMonths tolerates about 20 days but not a whole extra month', () => {
  const m = (months) => [row('x', 'p', 'b', 'n', 0, 1000, months, 0, 0)];
  assert.equal(filterRows(m(3.62), f({ maxMonths: 3 })).length, 1);
  assert.equal(filterRows(m(13), f({ maxMonths: 12 })).length, 0);
  assert.equal(filterRows(m(6), f({ maxMonths: 6 })).length, 1);
});

test('fee sort uses the fees counted in the calculation', () => {
  const a = { card: { id: 'a', annualFee: 100 }, calc: { fees: 200 } };
  const b = { card: { id: 'b', annualFee: 150 }, calc: { fees: 150 } };
  assert.deepEqual(sortRows([b, a], 'fee', 'desc').map((r) => r.card.id), ['a', 'b']);
});

test('filterRows applies the monthly budget to counted tiers', () => {
  assert.deepEqual(ids(filterRows(rows, f({ monthly: 1000 }))), ['b', 'd']);
});
test('old spend bookmarks keep their meaning; bad monthly is ignored', () => {
  assert.equal(parseHash('#spend=5000').filters.oneOff, 5000);
  assert.equal(parseHash('#monthly=abc').filters.monthly, null);
  assert.equal(parseHash('#monthly=-5').filters.monthly, null);
  assert.equal(toHash({ ...defaults, filters: f({ monthly: 1500 }) }), 'monthly=1500');
});
