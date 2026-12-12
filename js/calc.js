// Offers within this many months of the filter still match (110-day offers pass "3 months").
export const MONTHS_TOLERANCE = 0.7;

export function totalSpend(parts) {
  let total = 0;
  for (const p of parts) {
    total = p.cumulative ? Math.max(total, p.spend) : total + p.spend;
  }
  return total;
}

// The leading tiers whose combined spend and timeframe fit the limits. Null when no
// spend tier fits, unless every tier does (e.g. an offer with no spend requirement).
export function fittingTiers(parts, { maxSpend = null, maxMonths = null } = {}) {
  const fits = (p, i) =>
    (maxSpend == null || totalSpend(parts.slice(0, i + 1)) <= maxSpend) &&
    (maxMonths == null || p.months <= maxMonths + MONTHS_TOLERANCE);
  const n = parts.findIndex((p, i) => !fits(p, i));
  if (n === -1) return parts;
  const kept = parts.slice(0, n);
  return kept.some((p) => p.spend > 0) ? kept : null;
}

export function computeOffer(card, cppByProgram, { includeAnniversary, includeSecondYearFee = true, maxSpend = null, maxMonths = null }) {
  const active = card.offer.filter((p) => !p.conditional);
  const hasAnniversary = active.some((p) => p.anniversary);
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

  return { points, rewardValue, fees, netValue, totalSpend: spend, months, pct, hasAnniversary, anniversaryCounted, parts };
}
