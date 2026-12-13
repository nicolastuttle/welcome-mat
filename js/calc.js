// Offers within this many months of the filter still match (110-day offers pass "3 months").
export const MONTHS_TOLERANCE = 0.7;

// Windows given in days are stored as days / DAYS_PER_MONTH to two decimals (110 days is 3.62).
export const DAYS_PER_MONTH = 30.4;

export function totalSpend(parts) {
  let total = 0;
  for (const p of parts) {
    total = p.cumulative ? Math.max(total, p.spend) : total + p.spend;
  }
  return total;
}

// Whether the spend tiers in parts can all be reached with a one-off amount plus a monthly
// budget: by each tier's deadline of m months, the spend due must fit oneOff + monthly × m.
// A tier whose spend falls in one month (inMonth) gets that month's budget plus whatever of
// the one-off earlier deadlines did not use up. Both limits null means no spend limit.
export function spendFits(parts, { oneOff = null, monthly = null } = {}) {
  if (oneOff == null && monthly == null) return true;
  const lump = oneOff ?? 0;
  const pace = monthly ?? 0;
  const spendParts = parts.filter((p) => p.spend > 0);
  const dueBy = (m) => totalSpend(parts.filter((p) => p.months <= m));
  return spendParts.every((q) => {
    if (dueBy(q.months) > lump + pace * q.months) return false;
    if (!q.inMonth) return true;
    const shortfalls = spendParts.filter((d) => d !== q && d.months < q.months).map((d) => dueBy(d.months) - pace * d.months);
    const used = Math.min(lump, Math.max(0, ...shortfalls));
    return q.spend <= pace + (lump - used);
  });
}

// The tiers, in order, that can be earned within the limits: each is kept if, with it added,
// the spend still fits (see spendFits) and its own timeframe fits maxMonths. Zero-spend tiers
// (on approval, first purchase, anniversary) always fit on spend. Null when no tier fits.
export function fittingTiers(parts, { oneOff = null, monthly = null, maxMonths = null } = {}) {
  const kept = [];
  for (const p of parts) {
    const spendOk = spendFits([...kept, p], { oneOff, monthly });
    const monthsOk = maxMonths == null || p.months <= maxMonths + MONTHS_TOLERANCE;
    if (spendOk && monthsOk) kept.push(p);
  }
  return kept.length || parts.length === 0 ? kept : null;
}

export function computeOffer(card, cppByProgram, { includeAnniversary, includeSecondYearFee = true, oneOff = null, monthly = null, maxMonths = null }) {
  const active = card.offer.filter((p) => !p.conditional);
  const eligible = active.filter((p) => includeAnniversary || !p.anniversary);
  // No fitting tier: count the whole offer, which the filters then reject.
  const parts = fittingTiers(eligible, { oneOff, monthly, maxMonths }) ?? eligible;

  const points = parts.reduce((sum, p) => sum + p.points, 0);
  const cpp = cppByProgram[card.program] ?? 0;
  const rewardValue = (points * cpp) / 100 + (card.cashCredits ?? 0);
  const anniversaryCounted = parts.some((p) => p.anniversary);
  const fees =
    (card.firstYearFree ? 0 : card.annualFee) +
    (anniversaryCounted && includeSecondYearFee && !card.secondYearFree ? card.annualFee : 0);
  const netValue = rewardValue - fees;
  const spend = totalSpend(parts);
  const months = Math.max(0, ...parts.map((p) => p.months));
  const pct = spend > 0 ? (netValue / spend) * 100 : null;

  return { points, rewardValue, fees, netValue, totalSpend: spend, months, pct, anniversaryCounted, parts };
}
