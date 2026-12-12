export function totalSpend(parts) {
  let total = 0;
  for (const p of parts) {
    total = p.cumulative ? Math.max(total, p.spend) : total + p.spend;
  }
  return total;
}

export function computeOffer(card, cppByProgram, { includeAnniversary, includeSecondYearFee = true }) {
  const active = card.offer.filter((p) => !p.conditional);
  const hasAnniversary = active.some((p) => p.anniversary);
  const parts = active.filter((p) => includeAnniversary || !p.anniversary);

  const points = parts.reduce((sum, p) => sum + p.points, 0);
  const cpp = cppByProgram[card.program] ?? 0;
  const rewardValue = (points * cpp) / 100 + (card.cashCredits ?? 0);
  const fees =
    (card.firstYearFree ? 0 : card.annualFee) +
    (includeAnniversary && includeSecondYearFee && hasAnniversary && !card.secondYearFree ? card.annualFee : 0);
  const netValue = rewardValue - fees;
  const spend = totalSpend(parts);
  const months = Math.max(0, ...parts.map((p) => p.months));
  const pct = spend > 0 ? (netValue / spend) * 100 : null;

  return { points, rewardValue, fees, netValue, totalSpend: spend, months, pct, hasAnniversary };
}
