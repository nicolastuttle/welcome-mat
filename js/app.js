import { computeOffer, DAYS_PER_MONTH } from './calc.js';
import { filterRows, sortRows, limitRows, parseHash, toHash, loadSettings, saveSettings, FIXED_PROGRAMS } from './view.js';

const $ = (id) => document.getElementById(id);
const money = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-CA');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

let cards = [];
let valuations;
let defaults;
let settings;
let state;

const sign = (n) => (n > 0 ? ' pos' : n < 0 ? ' neg' : '');
const fmtMonths = (m) => (m === 0 ? '—' : Number.isInteger(m) ? `${m} mo` : `${Math.round(m * DAYS_PER_MONTH)} days`);

function persist() {
  try { saveSettings(localStorage, settings, defaults); } catch { /* storage unavailable */ }
}

function partText(card, p) {
  const reward = card.program === 'cash' ? `${money.format(p.points / 100)} cash back` : `${num.format(p.points)} pts`;
  // inMonth: the spend must fall within that one month (e.g. month 13), not across the whole span.
  const spend = p.spend > 0 ? `${money.format(p.spend)} in ${p.inMonth ? `month ${p.months}` : fmtMonths(p.months).replace(' ', ' ')}` : '';
  const inlineNote = p.note && (p.spend === 0 || p.conditional) ? p.note : '';
  return [p.points > 0 ? reward : '', spend, inlineNote].filter(Boolean).join(' · ');
}

const ANNIV_NOTE = 'Requires keeping the card past its first anniversary; the second-year fee applies';

// The anniversary explanation opens on tap rather than as a hover tooltip, which touch screens can't open.
// Notes on spend tiers mostly repeat the spend and months already on the line, so only those
// flagged showNote (monthly structures, account conditions) get a line of their own.
function offerCell(card, calc) {
  return card.offer.map((p) => {
    const off = !calc.parts.includes(p);
    const anniv = p.anniversary
      ? ' <button type="button" class="toggle anniv" aria-expanded="false">anniversary</button>' +
        `<div class="muted note" hidden>${esc(ANNIV_NOTE)}</div>`
      : '';
    const note = p.showNote && p.note && p.spend > 0 && !p.conditional ? `<div class="muted note">${esc(p.note)}</div>` : '';
    return `<div class="offer-line${off ? ' off' : ''}">${esc(partText(card, p))}${anniv}${note}</div>`;
  }).join('');
}

function cardCell(card) {
  // Bank and network repeat for Amex-issued cards; show each name once.
  const sub = [...new Set([card.bank, card.network, card.tier].filter(Boolean))].join(' · ');
  // "more" is unhidden by fitPerks() only when the text overflows its two lines.
  const perks = card.perks ? `<div class="perks"><div class="muted clamp">${esc(card.perks)}</div>` +
    `<button type="button" class="toggle more" aria-expanded="false" hidden>more</button></div>` : '';
  const extra = [card.unverified ? 'unverified' : '', card.expires ? `ends ${card.expires}` : ''].filter(Boolean);
  return `<a href="${esc(card.url)}">${esc(card.name)}</a><div class="muted">${esc(sub)}</div>${perks}` +
    extra.map((t) => `<div class="muted">${esc(t)}</div>`).join('');
}

// Only needed when a second year's fee can be involved.
function feeBreakdown(card, calc) {
  if (!card.annualFee || !settings.includeSecondYearFee || !calc.anniversaryCounted) return '';
  const amount = money.format(card.annualFee);
  return `<div class="muted">yr 1 ${card.firstYearFree ? 'waived' : amount}</div>` +
    `<div class="muted">yr 2 ${card.secondYearFree ? 'waived' : amount}</div>`;
}

function rowHtml({ card, calc }) {
  const fee = `${money.format(calc.fees)}${feeBreakdown(card, calc)}`;
  const programName = valuations.programs[card.program]?.name ?? card.program;
  // data-label names each figure when narrow screens stack the row instead of showing the header.
  return `<tr><td class="c-card">${cardCell(card)}</td><td class="c-program">${esc(programName)}</td><td class="c-offer">${offerCell(card, calc)}</td>` +
    `<td class="num c-spend" data-label="Min spend">${money.format(calc.totalSpend)}</td>` +
    `<td class="num c-window" data-label="Months">${calc.months === 0 ? '—' : esc(fmtMonths(calc.months).replace(/ mo$/, ''))}</td>` +
    `<td class="num c-fee" data-label="Fees">${fee}</td><td class="num c-value" data-label="Value">${money.format(calc.rewardValue)}</td>` +
    `<td class="num c-net${sign(calc.netValue)}" data-label="Net">${money.format(calc.netValue)}</td>` +
    `<td class="num c-pct${sign(calc.pct)}" data-label="Return">${calc.pct == null ? '—' : `${calc.pct.toFixed(1)}%`}</td></tr>`;
}

function render() {
  state = parseHash(location.hash);
  const { filters, sort, dir, top } = state;
  const all = cards.map((card) => ({ card, calc: computeOffer(card, settings.cpp, { ...settings, ...filters }) }));
  const matched = sortRows(filterRows(all, filters), sort, dir);
  const rows = limitRows(matched, top);

  $('f-spend').value = filters.oneOff ?? '';
  $('f-monthly').value = filters.monthly ?? '';
  $('f-months').value = filters.maxMonths == null ? '' : String(filters.maxMonths);
  $('f-type').value = filters.type ?? '';
  $('f-sort').value = sort;
  $('f-top').value = top == null ? '' : String(top);
  $('f-anniv').checked = settings.includeAnniversary;
  $('f-fee2').checked = settings.includeSecondYearFee;
  $('f-fee2-label').hidden = !settings.includeAnniversary;
  for (const [id, key] of [['f-program', 'programs'], ['f-bank', 'banks'], ['f-network', 'networks']]) {
    const el = $(id);
    for (const box of el.querySelectorAll('input')) box.checked = filters[key].includes(box.value);
    const n = filters[key].length;
    el.querySelector('summary').textContent = el.dataset.label + (n ? ` (${n})` : '');
  }
  for (const b of document.querySelectorAll('th button')) {
    const th = b.closest('th');
    const active = b.dataset.sort === sort;
    if (active) th.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : 'descending');
    else th.removeAttribute('aria-sort');
    b.textContent = b.dataset.label + (active ? (dir === 'asc' ? ' \u25B2' : ' \u25BC') : '');
  }
  $('count').textContent = top == null
    ? `${rows.length} of ${cards.length} cards`
    : `Showing ${rows.length} of ${matched.length} matching cards (${cards.length} total)`;
  $('rows').innerHTML = rows.length ? rows.map(rowHtml).join('') : '<tr><td colspan="9" class="empty">No cards match these filters.</td></tr>';
  fitPerks();
}

// Show "more" only on perks that are cut off; expanded ones keep their button so they can collapse.
function fitPerks() {
  for (const box of $('rows').querySelectorAll('.perks')) {
    const text = box.firstElementChild;
    const btn = box.querySelector('.more');
    if (btn.getAttribute('aria-expanded') === 'true') continue;
    btn.hidden = text.scrollHeight <= text.clientHeight;
  }
}

// A menu opened near the right edge would run off the screen: shift its panel left to fit.
function keepOnScreen(panel) {
  panel.style.left = '';
  const margin = 8;
  const over = panel.getBoundingClientRect().right - (document.documentElement.clientWidth - margin);
  if (over > 0) panel.style.left = `${-over}px`;
}

function setState(next) {
  const hash = toHash(next);
  if (hash !== location.hash.slice(1)) {
    history.replaceState(null, '', hash ? `#${hash}` : location.pathname + location.search);
  }
  render();
}

function readFilters() {
  const checked = (id) => [...$(id).querySelectorAll('input:checked')].map((b) => b.value);
  const spend = Number($('f-spend').value);
  const monthly = Number($('f-monthly').value);
  const months = Number($('f-months').value);
  return {
    oneOff: spend > 0 ? spend : null,
    monthly: monthly > 0 ? monthly : null,
    maxMonths: months > 0 ? months : null,
    type: $('f-type').value || null,
    programs: checked('f-program'),
    banks: checked('f-bank'),
    networks: checked('f-network'),
  };
}

function buildMulti(id, label, options) {
  const el = $(id);
  el.dataset.label = label;
  el.querySelector('.options').innerHTML = options.map(([value, text]) =>
    `<label><input type="checkbox" value="${esc(value)}"> ${esc(text)}</label>`).join('');
}

function buildValuations() {
  const editable = Object.entries(valuations.programs).filter(([id]) => !FIXED_PROGRAMS.includes(id));
  $('val-rows').innerHTML = editable.map(([id, p]) =>
    `<label class="val-row"><span>${esc(p.name)}</span>` +
    `<input type="number" min="0" step="0.1" data-program="${esc(id)}" placeholder="${p.cpp}"></label>`).join('');
  syncValuationInputs();
}

function syncValuationInputs() {
  for (const input of $('val-rows').querySelectorAll('input')) {
    const id = input.dataset.program;
    input.value = settings.cpp[id] === defaults[id] ? '' : settings.cpp[id];
  }
}

function bind() {
  const onFilter = (e) => !['f-anniv', 'f-fee2', 'f-sort'].includes(e.target.id) && setState({ ...state, filters: readFilters(), top: Number($('f-top').value) || null });
  $('filters').addEventListener('input', onFilter);
  $('f-anniv').addEventListener('change', (e) => {
    settings.includeAnniversary = e.target.checked;
    persist();
    render();
  });
  $('f-fee2').addEventListener('change', (e) => {
    settings.includeSecondYearFee = e.target.checked;
    persist();
    render();
  });
  // Narrow screens hide the header, so sorting moves to a menu: amounts to spend or pay sort lowest first.
  $('f-sort').addEventListener('change', (e) => {
    const key = e.target.value;
    setState({ ...state, sort: key, dir: ['spend', 'fee'].includes(key) ? 'asc' : 'desc' });
  });
  $('reset').addEventListener('click', (e) => {
    e.preventDefault();
    setState({ filters: parseHash('').filters, sort: 'net', dir: 'desc', top: null });
  });
  for (const b of document.querySelectorAll('th button')) {
    b.dataset.label = b.textContent;
    b.addEventListener('click', () => {
      const key = b.dataset.sort;
      const dir = state.sort === key && state.dir === 'desc' ? 'asc' : 'desc';
      setState({ ...state, sort: key, dir });
    });
  }
  const dlg = $('val-dialog');
  let downOnBackdrop = false;
  const onBackdrop = (e) => e.target === dlg;
  $('open-val').addEventListener('click', () => dlg.showModal());
  dlg.addEventListener('mousedown', (e) => { downOnBackdrop = onBackdrop(e); });
  dlg.addEventListener('click', (e) => {
    if (!downOnBackdrop || !onBackdrop(e)) return;
    const r = dlg.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) dlg.close();
  });
  $('val-rows').addEventListener('input', (e) => {
    const id = e.target.dataset.program;
    const v = e.target.value === '' ? NaN : Number(e.target.value);
    settings.cpp[id] = Number.isFinite(v) && v >= 0 ? v : defaults[id];
    persist();
    render();
  });
  $('val-reset').addEventListener('click', () => {
    settings.cpp = { ...defaults };
    persist();
    syncValuationInputs();
    render();
  });
  window.addEventListener('hashchange', render);
  window.addEventListener('resize', fitPerks);
  $('rows').addEventListener('click', (e) => {
    const btn = e.target.closest('button.toggle');
    if (!btn) return;
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    if (btn.classList.contains('more')) {
      btn.previousElementSibling.classList.toggle('clamp', !open);
      btn.textContent = open ? 'less' : 'more';
    } else {
      btn.nextElementSibling.hidden = !open;
    }
  });

  const menus = [...document.querySelectorAll('details.multi')];
  for (const d of menus) {
    d.addEventListener('toggle', () => {
      if (!d.open) return;
      for (const o of menus) if (o !== d) o.open = false;
      keepOnScreen(d.querySelector('.options'));
    });
  }
  document.addEventListener('click', (e) => {
    for (const d of menus) if (d.open && !d.contains(e.target)) d.open = false;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    for (const d of menus) {
      if (!d.open) continue;
      d.open = false;
      if (d.contains(document.activeElement)) d.querySelector('summary').focus();
    }
  });
}

function footer() {
  const checked = cards.map((c) => c.lastChecked).filter(Boolean).sort().pop();
  $('foot-dates').innerHTML = `Offers last checked ${esc(checked)}. Default valuations: ` +
    `<a href="${esc(valuations.sourceUrl)}">${esc(valuations.source)}</a>, ${esc(valuations.asOf)}.`;
}

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} returned HTTP ${res.status}`);
  return res.json();
}

async function init() {
  [cards, valuations] = await Promise.all([getJson('data/cards.json'), getJson('data/valuations.json')]);
  defaults = Object.fromEntries(Object.entries(valuations.programs).map(([id, p]) => [id, p.cpp]));
  settings = loadSettings(localStorage, defaults);

  const names = (key) => [...new Set(cards.map((card) => card[key]))].sort();
  buildMulti('f-program', 'Program', Object.entries(valuations.programs).map(([id, p]) => [id, p.name]));
  buildMulti('f-bank', 'Bank', names('bank').map((b) => [b, b]));
  buildMulti('f-network', 'Network', names('network').map((n) => [n, n]));
  buildValuations();
  footer();
  bind();
  render();
}

init().catch((err) => {
  $('count').textContent = `Could not load data: ${err.message}`;
});
