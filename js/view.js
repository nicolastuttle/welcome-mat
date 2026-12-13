const SETTINGS_KEY = 'welcome-mat:settings';
const SORT_KEYS = ['net', 'pct', 'spend', 'fee', 'value'];
const CARD_TYPES = ['personal', 'business'];
// A dollar of cash back is worth a dollar: not user-editable.
export const FIXED_PROGRAMS = ['cash'];
const LIST_FILTERS = [
  ['program', 'programs', 'program'],
  ['bank', 'banks', 'bank'],
  ['network', 'networks', 'network'],
];

import { MONTHS_TOLERANCE, spendFits } from './calc.js';

export { MONTHS_TOLERANCE };

const inList = (list, v) => list.length === 0 || list.includes(v);

export function filterRows(rows, f) {
  return rows.filter(({ card, calc }) =>
    spendFits(calc.parts, f) &&
    (f.maxMonths == null || calc.months <= f.maxMonths + MONTHS_TOLERANCE) &&
    inList(f.programs, card.program) &&
    inList(f.banks, card.bank) &&
    inList(f.networks, card.network) &&
    (f.type == null || (f.type === 'business') === Boolean(card.business)));
}

const sortValue = {
  net: (r) => r.calc.netValue,
  // No-spend offers have no return %; a positive one sorts as 0, above negative returns.
  pct: (r) => r.calc.pct ?? (r.calc.netValue > 0 ? 0 : null),
  spend: (r) => r.calc.totalSpend,
  fee: (r) => r.calc.fees,
  value: (r) => r.calc.rewardValue,
};

export function sortRows(rows, key, dir) {
  const get = sortValue[key];
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return (x - y) * sign;
  });
}

export function limitRows(rows, top) {
  return top == null ? rows : rows.slice(0, top);
}

const positive = (s) => {
  const n = s === null || s === '' ? NaN : Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function parseHash(hash) {
  const p = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  const filters = {
    oneOff: positive(p.get('spend')),
    monthly: positive(p.get('monthly')),
    maxMonths: positive(p.get('months')),
    type: CARD_TYPES.includes(p.get('type')) ? p.get('type') : null,
  };
  for (const [param, name] of LIST_FILTERS) {
    filters[name] = (p.get(param) ?? '').split(',').filter(Boolean);
  }
  const sort = SORT_KEYS.includes(p.get('sort')) ? p.get('sort') : 'net';
  const dir = p.get('dir') === 'asc' || p.get('dir') === 'desc' ? p.get('dir') : 'desc';
  const topN = positive(p.get('top'));
  return { filters, sort, dir, top: Number.isInteger(topN) ? topN : null };
}

export function toHash({ filters, sort, dir, top = null }) {
  const p = new URLSearchParams();
  if (filters.oneOff != null) p.set('spend', String(filters.oneOff));
  if (filters.monthly != null) p.set('monthly', String(filters.monthly));
  if (filters.maxMonths != null) p.set('months', String(filters.maxMonths));
  if (filters.type != null) p.set('type', filters.type);
  for (const [param, name] of LIST_FILTERS) {
    if (filters[name].length) p.set(param, filters[name].join(','));
  }
  if (sort !== 'net') p.set('sort', sort);
  if (dir !== 'desc') p.set('dir', dir);
  if (top != null) p.set('top', String(top));
  return p.toString();
}

export function loadSettings(storage, defaults) {
  let stored = {};
  try {
    const parsed = JSON.parse(storage.getItem(SETTINGS_KEY));
    if (parsed && typeof parsed === 'object') stored = parsed;
  } catch { /* fall back to defaults */ }
  const storedCpp = stored.cpp && typeof stored.cpp === 'object' ? stored.cpp : {};
  const cpp = {};
  for (const [program, def] of Object.entries(defaults)) {
    const v = FIXED_PROGRAMS.includes(program) ? undefined : storedCpp[program];
    cpp[program] = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : def;
  }
  const bool = (v) => (typeof v === 'boolean' ? v : true);
  return { cpp, includeAnniversary: bool(stored.includeAnniversary), includeSecondYearFee: bool(stored.includeSecondYearFee) };
}

export function saveSettings(storage, settings, defaults) {
  const cpp = {};
  for (const [program, v] of Object.entries(settings.cpp)) {
    if (v !== defaults[program]) cpp[program] = v;
  }
  storage.setItem(SETTINGS_KEY, JSON.stringify({ cpp, includeAnniversary: settings.includeAnniversary, includeSecondYearFee: settings.includeSecondYearFee }));
}
