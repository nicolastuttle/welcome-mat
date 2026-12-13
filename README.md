# Welcome Mat

Welcome Mat lists the current welcome offers on Canadian credit cards and ranks them by what you actually come out ahead after the annual fee.

Open it at **https://wm.tuttle.dev**.

## Reading the table

Each row is one card. By default the best net value is at the top.

| Column | What it shows |
| --- | --- |
| Card | The card name (linked to the bank's offer page), bank, network, tier and perks. "unverified" means a figure could not be confirmed on the bank's own page; "ends" gives the date the offer expires. |
| Program | The rewards program the points go to. |
| Offer | The bonus, broken into its parts: how many points, and the spend and time needed for each. |
| Min spend | The total you need to spend on the card to earn the whole bonus. |
| Window (months) | How long you have to reach that spend. |
| Fees | Annual fees counted against the offer: $0 when the first year is free. |
| Value | What the points are worth in dollars, plus any cash or statement credits. |
| Net | Value minus fees. This is what you gain. |
| Return % | Net divided by minimum spend: how much each dollar of required spending earns you. |

Click **Min spend**, **Fees**, **Value**, **Net** or **Return %** to sort by that column. Click again to reverse the order. An offer that needs no spending has no return %; when its net is positive it sorts above offers with a negative return.

### Parts of an offer

- **anniversary**: this part is paid only if you keep the card past its first year, so the second year's fee would apply. These are left out unless you turn on **Include anniversary bonuses**. When they are included, Fees shows year 1 and year 2 separately.
- **Greyed out**: this part needs something other than spending, such as buying payment insurance or opening a bank account. It is shown for reference but not counted in the value.
- Some parts carry a note, shown beside or under the part. Tap **anniversary** for what it means, and **more** to read a card's full perks.

## Filters

- **One-off spend ($)**: spending you can put on a card beyond your regular spending, such as an upcoming large purchase. Used alone, it is the most you are willing to spend.
- **Monthly spend ($)**: what you usually put on a card each month. A part of an offer counts if the spend due by its deadline fits within your one-off spend plus your monthly spend over that many months. For spend required in a single month (such as month 13), only that month's spending and any one-off spend not already needed count.
- **Max months**: hide cards whose spend window is longer than this. Offers a few days over still count (a 110-day offer passes "3").
- **Card type**: show only personal or only business cards.
- **Show**: limit the list to the top 5, 10 or 20.
- **Program**, **Bank**, **Network**: show only the ones you pick.
- **Include anniversary bonuses**: count bonuses paid after the first year, along with the second-year fee.
- **Include second-year fee**: shown when anniversary bonuses are included. Turn it off to count those bonuses without the second year's fee.
- **Reset filters**: go back to the full list.

Filters and sorting are kept in the page address, so you can bookmark or share a filtered view.

## Valuations

Points are turned into dollars using a value per point for each program, in cents. The defaults come from Prince of Travel's published valuations; the footer says when they were taken.

If you value a program differently, click **Valuations**, change the numbers and click **Done**. Cash back is always worth its face value, so it is not listed. Every card updates. Your values are saved in your browser only. **Reset to defaults** restores the published ones.

## Where the offers come from

Offer details are taken from each bank's own offer page, and each card links to it. The footer shows when offers were last checked. Offers change often: always confirm the terms on the bank's page before you apply. Welcome Mat is not affiliated with any bank.

---

## For maintainers

### Card records

Cards are in `data/cards.json` and program valuations in `data/valuations.json`. Both are edited by hand.

Each card:

| Field | Meaning |
| --- | --- |
| `id` | Unique, kebab-case. |
| `bank` | One of American Express, CIBC, TD, BMO, RBC, Scotiabank, National Bank. |
| `name`, `tier` | Card name and tier, such as "Infinite". Do not repeat the network in the tier. |
| `business` | `true` for a business card, `false` for a personal one. |
| `network` | Visa, Mastercard or American Express. |
| `program` | A key in `data/valuations.json` `programs`. |
| `annualFee` | CAD dollars. |
| `firstYearFree` | The first year's fee is waived. |
| `secondYearFree` | The second year's fee is also waived. Only used when anniversary bonuses are included. |
| `offer` | Array of bonus parts, in order. See below. |
| `cashCredits` | Cash or statement credits in dollars, added to the value. |
| `perks` | Text only. Not valued. |
| `url` | Official offer page. Must start with `https://`. |
| `lastChecked` | YYYY-MM-DD. |
| `unverified` | `true` if a figure could not be confirmed on the official page. |
| `expires` | YYYY-MM-DD when the offer ends, or `null`. |

Each part of `offer`:

| Field | Meaning |
| --- | --- |
| `points` | Points in this part. For cash back, dollars x 100 (so $200 is `20000`). |
| `spend` | CAD dollars of spend needed. 0 if none. |
| `months` | Spend window in months. 0 if none. For days, use days / 30.4 to two decimals (110 days is 3.62). |
| `cumulative` | The `spend` target includes spend from earlier parts, such as "$7,500 total in 6 months". |
| `anniversary` | The part needs the card held past 12 months. |
| `inMonth` | The spend must happen within month `months` itself, such as "$3,500 in month 13", not over the whole period. |
| `conditional` | The part depends on something other than spending. Shown greyed out and not valued. |
| `note` | Short text shown with the part when it needs no spend or is greyed out; otherwise kept for reference only. |
| `showNote` | Show the `note` under a spend part too, for details the spend and months don't cover, such as a monthly bonus structure or a condition like keeping the account open. |

### Add or edit a card

1. To edit, change the fields in place. To add, copy an existing entry and give it a new unique `id`.
2. Fill in the fields from the bank's official page. Set `unverified` to `true` if you could not confirm a figure.
3. If the card uses a new program, add it to `data/valuations.json`.
4. Run `npm test` (Node 22, nothing to install), then commit. The tests also check both data files against the rules above.

To preview locally, serve the folder (for example `python -m http.server`) and open the address it prints; the page does not load from `file://`.
