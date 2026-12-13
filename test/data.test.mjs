// Checks data/cards.json and data/valuations.json against the rules in the README.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
const cards = load('cards.json');
const valuations = load('valuations.json');

const BANKS = ['American Express', 'CIBC', 'TD', 'BMO', 'RBC', 'Scotiabank', 'National Bank'];
const NETWORKS = ['Visa', 'Mastercard', 'American Express'];

const isNum = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const isBool = (x) => typeof x === 'boolean';
const isDate = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;

// Runs check on every card and fails once, listing every card that broke the rule.
function eachCard(check) {
  const errors = [];
  for (const card of cards) {
    const err = (msg) => errors.push(`${card.id}: ${msg}`);
    check(card, err);
  }
  assert.deepEqual(errors, []);
}

test('cards is a non-empty array', () => {
  assert.ok(Array.isArray(cards) && cards.length > 0);
});

test('ids are kebab-case and unique', () => {
  const seen = new Set();
  eachCard((c, err) => {
    if (typeof c.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.id)) err('id must be kebab-case');
    if (seen.has(c.id)) err('duplicate id');
    seen.add(c.id);
  });
});

test('bank, network and program are known', () => {
  eachCard((c, err) => {
    if (!BANKS.includes(c.bank)) err(`unknown bank ${c.bank}`);
    if (!NETWORKS.includes(c.network)) err(`unknown network ${c.network}`);
    if (!Object.hasOwn(valuations.programs, c.program)) err(`program ${c.program} is not in valuations.json`);
  });
});

test('name is set and tier does not repeat the network', () => {
  eachCard((c, err) => {
    if (typeof c.name !== 'string' || !c.name) err('name must be a non-empty string');
    if (typeof c.tier !== 'string') err('tier must be a string');
    else if (/visa|mastercard|american express|amex/i.test(c.tier)) err(`tier "${c.tier}" repeats the network`);
  });
});

test('fees, credits and flags have the right types', () => {
  eachCard((c, err) => {
    if (!isNum(c.annualFee)) err('annualFee must be a number >= 0');
    if (!isNum(c.cashCredits)) err('cashCredits must be a number >= 0');
    for (const f of ['business', 'firstYearFree', 'unverified']) if (!isBool(c[f])) err(`${f} must be true or false`);
    if (c.secondYearFree !== undefined && !isBool(c.secondYearFree)) err('secondYearFree must be true or false');
    if (c.perks !== undefined && typeof c.perks !== 'string') err('perks must be a string');
  });
});

test('url is https and dates are real YYYY-MM-DD dates', () => {
  eachCard((c, err) => {
    if (typeof c.url !== 'string' || !c.url.startsWith('https://')) err('url must start with https://');
    if (!isDate(c.lastChecked)) err(`lastChecked ${c.lastChecked} is not a YYYY-MM-DD date`);
    if (c.expires !== null && !isDate(c.expires)) err(`expires ${c.expires} must be null or a YYYY-MM-DD date`);
  });
});

test('perks mention a fee change only once', () => {
  eachCard((c, err) => {
    if ((String(c.perks ?? '').match(/fee rises/gi) ?? []).length > 1) err('perks repeat the fee change');
  });
});

test('offer parts are well formed', () => {
  eachCard((c, err) => {
    if (!Array.isArray(c.offer) || c.offer.length === 0) { err('offer must be a non-empty array'); return; }
    c.offer.forEach((p, i) => {
      const at = (msg) => err(`offer[${i}] ${msg}`);
      for (const f of ['points', 'spend', 'months']) if (!isNum(p[f])) at(`${f} must be a number >= 0`);
      for (const f of ['cumulative', 'anniversary', 'inMonth', 'conditional', 'showNote']) {
        if (p[f] !== undefined && !isBool(p[f])) at(`${f} must be true or false`);
      }
      if (p.note !== undefined && typeof p.note !== 'string') at('note must be a string');
      if (p.showNote && !p.note) at('showNote needs a note');
      if (p.inMonth && !(p.months > 0)) at('inMonth needs months');
      if (p.spend > 0 && !(p.months > 0)) at('a spend needs a window in months');
      if (Math.round(p.months * 100) !== p.months * 100) at('months has more than two decimals');
    });
  });
});

test('valuations: every program has a name and a cpp, and cash is 1', () => {
  for (const f of ['source', 'sourceUrl', 'asOf']) assert.equal(typeof valuations[f], 'string', `${f} must be a string`);
  const errors = [];
  for (const [id, p] of Object.entries(valuations.programs)) {
    if (typeof p.name !== 'string' || !p.name) errors.push(`${id}: name must be a non-empty string`);
    if (!isNum(p.cpp)) errors.push(`${id}: cpp must be a number >= 0`);
  }
  assert.deepEqual(errors, []);
  assert.equal(valuations.programs.cash?.cpp, 1);
});
