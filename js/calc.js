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

// The tiers, in order, that can be earned within the limits: each is kept if the spend of
// the tiers kept so far plus its own, and its timeframe, still fit. Zero-spend tiers (on
// approval, first purchase, anniversary) always fit on spend. Null when no tier fits.
export function fittingTiers(parts, { maxSpend = null, maxMonths = null } = {}) {
  const kept = [];
  for (const p of parts) {
    const spendOk = maxSpend == null || totalSpend([...kept, p]) <= maxSpend;
    const monthsOk = maxMonths == null || p.months <= maxMonths + MONTHS_TOLERANCE;
    if (spendOk && monthsOk) kept.push(p);
  }
  return kept.length || parts.length === 0 ? kept : null;
}

export function computeOffer(card, cppByProgram, { includeAnniversary, includeSecondYearFee = true, maxSpend = null, maxMonths = null }) {
  const active = card.offer.filter((p) => !p.conditional);
  const eligible = active.filter((p) => includeAnniversary || !p.anniversary);
  // No fitting tier: count the whole offer, which the filters then reject.
  const parts = fittingTiers(eligible, { maxSpend, maxMonths }) ?? eligible;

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
