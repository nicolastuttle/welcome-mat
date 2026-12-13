import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totalSpend, computeOffer, spendFits, fittingTiers } from '../js/calc.js';

const cpp = { aeroplan: 2.1 };

const td = (over = {}) => ({
  id: 'td-aeroplan-visa-infinite',
  program: 'aeroplan',
  annualFee: 139,
  firstYearFree: true,
  secondYearFree: false,
  cashCredits: 0,
  offer: [
    { points: 10000, spend: 0, months: 0, note: 'first purchase' },
    { points: 20000, spend: 7500, months: 6, cumulative: true },
    { points: 20000, spend: 12000, months: 12, cumulative: true, anniversary: true },
  ],
  ...over,
});

test('totalSpend: cumulative parts take the max', () => {
  assert.equal(totalSpend([{ spend: 0 }, { spend: 7500, cumulative: true }, { spend: 12000, cumulative: true }]), 12000);
});

test('totalSpend: non-cumulative parts add', () => {
  assert.equal(totalSpend([{ spend: 1000 }, { spend: 500 }]), 1500);
});

test('toggle on includes anniversary parts and the second-year fee', () => {
  const r = computeOffer(td(), cpp, { includeAnniversary: true });
  assert.equal(r.points, 50000);
  assert.equal(r.rewardValue, 1050);
  assert.equal(r.fees, 139);
  assert.equal(r.netValue, 911);
  assert.equal(r.totalSpend, 12000);
  assert.equal(r.months, 12);
  assert.ok(Math.abs(r.pct - 7.5917) < 0.001);
});

test('toggle off drops anniversary parts and fee', () => {
  const r = computeOffer(td(), cpp, { includeAnniversary: false });
  assert.equal(r.points, 30000);
  assert.equal(r.fees, 0);
  assert.equal(r.netValue, 630);
  assert.equal(r.totalSpend, 7500);
  assert.equal(r.months, 6);
});

test('secondYearFree removes the anniversary fee', () => {
  const r = computeOffer(td({ secondYearFree: true }), cpp, { includeAnniversary: true });
  assert.equal(r.fees, 0);
});

test('only anniversary parts with toggle off, fee charged', () => {
  const card = td({
    annualFee: 120,
    firstYearFree: false,
    offer: [{ points: 20000, spend: 5000, months: 12, anniversary: true }],
  });
  const r = computeOffer(card, cpp, { includeAnniversary: false });
  assert.equal(r.points, 0);
  assert.equal(r.fees, 120);
  assert.equal(r.netValue, -120);
});

test('zero spend gives null pct', () => {
  const card = td({ offer: [{ points: 5000, spend: 0, months: 0 }] });
  assert.equal(computeOffer(card, cpp, { includeAnniversary: true }).pct, null);
});

test('unknown program values points at zero, no NaN', () => {
  const r = computeOffer(td({ program: 'nope', cashCredits: 50 }), cpp, { includeAnniversary: true });
  assert.equal(r.rewardValue, 50);
  assert.ok(!Number.isNaN(r.netValue));
});

test('missing cashCredits counts as 0', () => {
  const card = td();
  delete card.cashCredits;
  assert.equal(computeOffer(card, cpp, { includeAnniversary: true }).rewardValue, 1050);
});

test('conditional parts are excluded from points, spend and months', () => {
  const card = td({
    offer: [
      { points: 20000, spend: 3000, months: 3 },
      { points: 10000, spend: 9000, months: 24, conditional: true },
    ],
  });
  const r = computeOffer(card, cpp, { includeAnniversary: true });
  assert.equal(r.points, 20000);
  assert.equal(r.totalSpend, 3000);
  assert.equal(r.months, 3);
});

test('conditional-only anniversary part does not add a fee', () => {
  const card = td({
    offer: [
      { points: 20000, spend: 3000, months: 3 },
      { points: 10000, spend: 9000, months: 12, anniversary: true, conditional: true },
    ],
  });
  const r = computeOffer(card, cpp, { includeAnniversary: true });
  assert.equal(r.anniversaryCounted, false);
  assert.equal(r.fees, 0);
});


test('first year not free with anniversary part and toggle on: two annual fees', () => {
  const r = computeOffer(td({ firstYearFree: false }), cpp, { includeAnniversary: true });
  assert.equal(r.fees, 278);
});

test('second-year fee toggle off: anniversary parts counted without the second fee', () => {
  const r = computeOffer(td({ firstYearFree: false }), cpp, { includeAnniversary: true, includeSecondYearFee: false });
  assert.equal(r.fees, 139);
  assert.equal(r.points, computeOffer(td(), cpp, { includeAnniversary: true }).points);
});

const bmo = (over = {}) => ({
  program: 'aeroplan',
  annualFee: 150,
  firstYearFree: true,
  secondYearFree: false,
  offer: [
    { points: 10000, spend: 5000, months: 3.6 },
    { points: 10000, spend: 10000, months: 6, cumulative: true },
    { points: 20000, spend: 20000, months: 12, cumulative: true, anniversary: true },
  ],
  ...over,
});
const on = { includeAnniversary: true };

test('max spend counts only the tiers that fit, and drops the second-year fee', () => {
  const r = computeOffer(bmo(), cpp, { ...on, oneOff: 12000 });
  assert.equal(r.points, 20000);
  assert.equal(r.totalSpend, 10000);
  assert.equal(r.months, 6);
  assert.equal(r.fees, 0);
  assert.equal(r.anniversaryCounted, false);
  assert.equal(r.parts.length, 2);
});

test('max months counts only the tiers that fit, within tolerance', () => {
  const r = computeOffer(bmo(), cpp, { ...on, maxMonths: 3 });
  assert.equal(r.points, 10000);
  assert.equal(r.totalSpend, 5000);
});

test('only the first-purchase tier fits: card kept on it alone', () => {
  const r = computeOffer(td(), cpp, { ...on, oneOff: 2000 });
  assert.equal(r.points, 10000);
  assert.equal(r.totalSpend, 0);
  assert.equal(r.fees, 0);
});

test('zero-spend anniversary tier after a skipped tier still counts, with its fee', () => {
  const avion = bmo({
    annualFee: 399,
    firstYearFree: false,
    offer: [
      { points: 35000, spend: 0, months: 0 },
      { points: 20000, spend: 5000, months: 6 },
      { points: 15000, spend: 0, months: 0, anniversary: true },
    ],
  });
  const r = computeOffer(avion, cpp, { ...on, oneOff: 3000 });
  assert.equal(r.points, 50000);
  assert.equal(r.parts.length, 2);
  assert.equal(r.fees, 798);
  assert.equal(r.totalSpend, 0);
});

test('no tier fits: whole offer counted, so the filter rejects it', () => {
  const r = computeOffer(bmo(), cpp, { ...on, oneOff: 2000 });
  assert.equal(r.totalSpend, 20000);
  assert.equal(r.parts.length, 3);
});

test('non-cumulative tiers add toward max spend; zero-spend late tiers respect months', () => {
  const card = bmo({
    offer: [
      { points: 60000, spend: 7500, months: 3 },
      { points: 25000, spend: 2500, months: 13, anniversary: true },
    ],
  });
  assert.equal(computeOffer(card, cpp, { ...on, oneOff: 9000 }).points, 60000);
  assert.equal(computeOffer(card, cpp, { ...on, oneOff: 3000 }).points, 25000);
  assert.equal(computeOffer(card, cpp, { ...on, oneOff: 10000 }).points, 85000);
  const plat = bmo({ offer: [{ points: 100000, spend: 10000, months: 3 }, { points: 50000, spend: 0, months: 17, anniversary: true }] });
  assert.equal(computeOffer(plat, cpp, { ...on, maxMonths: 6 }).points, 100000);
});

test('no limits leave the offer unchanged', () => {
  assert.deepEqual(computeOffer(td(), cpp, on), computeOffer(td(), cpp, { ...on, oneOff: null, maxMonths: null }));
});

const t = (spend, months, extra = {}) => ({ points: 1000, spend, months, ...extra });
test('spendFits: no limits always fits', () => {
  assert.equal(spendFits([t(50000, 3)], {}), true);
});
test('spendFits: one-off alone is a total cap (old Max spend)', () => {
  assert.equal(spendFits([t(3000, 3), t(9000, 12)], { oneOff: 12000 }), true);
  assert.equal(spendFits([t(3000, 3), t(9000, 12)], { oneOff: 11999 }), false);
});
test('spendFits: monthly alone checks each deadline', () => {
  assert.equal(spendFits([t(7500, 6)], { monthly: 1500 }), true);
  assert.equal(spendFits([t(7500, 3)], { monthly: 1500 }), false);
  assert.equal(spendFits([t(4500, 3), t(9000, 12)], { monthly: 1500 }), true);
});
test('spendFits: one-off and monthly add up', () => {
  assert.equal(spendFits([t(10500, 3)], { oneOff: 6000, monthly: 1500 }), true);
  assert.equal(spendFits([t(10501, 3)], { oneOff: 6000, monthly: 1500 }), false);
});
test('spendFits: cumulative tiers count once', () => {
  assert.equal(spendFits([t(3000, 3), t(7500, 6, { cumulative: true })], { monthly: 1250 }), true);
});
test('spendFits: in-month tier uses one month plus leftover one-off', () => {
  const inM = t(3500, 13, { inMonth: true, anniversary: true });
  assert.equal(spendFits([t(10500, 3), inM], { oneOff: 6000, monthly: 1500 }), false);
  assert.equal(spendFits([t(4500, 3), inM], { oneOff: 6000, monthly: 1500 }), true);
  assert.equal(spendFits([inM], { oneOff: 2000 }), false);
});
test('fittingTiers: one-off below the first tier keeps the month-13 tier', () => {
  const parts = [t(7500, 6), t(1000, 13, { inMonth: true, anniversary: true })];
  assert.deepEqual(fittingTiers(parts, { oneOff: 2000 }), [parts[1]]);
});
