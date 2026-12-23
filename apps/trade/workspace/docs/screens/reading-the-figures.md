# Reading the figures

Every number on the Trade screens is printed by one set of rules and painted by
one pair of colours. This file is those rules. When a panel disagrees with this
file, the panel is what is wrong.

## One green for money made

`src/lib/trade/money-tone.ts` is the only place a figure of money is given a
colour, and every panel asks it.

- **Made money** is `text-emerald-600 dark:text-emerald-400`. It is the same
  green a rising candle is drawn in: `chart-theme.ts` reads that exact pair off
  the page and hands the result to the chart library, so a row that made money
  and a candle that went up are one colour rather than two that nearly match.
- **Lost money** is `text-destructive`. That is the theme's own token, and the
  theme already gives it a different value on a dark screen, so a call site
  cannot get the dark half wrong by forgetting it.
  The chart's own loss marks use it too: a Journal mark for a losing trade
  and the indicator layer's stop line. They used a fixed red, so changing the
  red in Settings → Styling moved every figure and left the chart behind.
- **A warning is one amber**, `WARNING` in the same file. The warning lines in
  the Grid order window, the Grid settings window and the Stop and target
  window used two different ambers and now share it.
- **Broke even is left alone.** Zero keeps whatever colour the text around it
  has. Zero is a real answer, and greying it out is how this app says "the
  exchange never told us", which it prints as a dash. A real $0.00 and an
  unknown figure must never look the same.

Three panels used to keep their own pairing. One was teal, one was emerald, and
the Positions tooltip had no dark-mode colour at all, so it stayed pale green on
a dark screen every night.

**Pills and badges are not money figures.** The market list's day's-move pill
and the "Long" badge wear green because of what they are, not because of what
they made, so they keep their own colours and do not call this helper.

**A stand-in figure is still never coloured** — see "Stand-in figures" in
`../screens/rules-everywhere.md`. Colour is what makes a made-up number look real.

## One spelling for every number

`src/lib/trade/format.ts` is the only place a number becomes a string. Nothing
else formats one.

- **A price** — `formatPrice`, five significant digits with a dollar sign:
  `$67,413`, `$142.38`, `$0.023411`. The market picker used to keep its own at
  six digits and no dollar sign, so the same coin read two ways in two panels
  that sit beside each other.
- **Money someone owns** — `formatUsd`, to the cent: `$9,999.78`.
- **A gain or a loss** — `formatSignedUsd`. The sign is always shown and the
  minus goes outside the dollar sign: `-$12.34`, never `$-12.34`.
  Live runs and their Stats, Trades and Coins panels use it too, so a live
  run's profit matches its P&L row to the cent. Backtests keep whole dollars
  through `signedUsd`, because their made-up totals run to six figures.
- **Whole dollars.** `formatWholeUsd` uses the same sign rule:
  `-$1,250`, never `$-1,250`. A loss that rounds to zero reads `$0`, not `-$0`.
- **A big figure** — `formatCompactUsd`, lower case: `$1.24b`, `$88.6m`,
  `$532k`. The picker used to print `$1.24B` beside the list's `$1.24b`.
- **How much of the coin** — `formatSize`, six decimals at most and grouped:
  `0.3`, `0.0125`, `1,500`. A row rarely carries a size somebody typed; it
  carries dollars divided by a price. $1,000 of a $68,069 bitcoin is
  0.0146910489320014 in full, where the exchange accepts five decimals and will
  fill 0.01469. Everything past the sixth is what dividing left behind.

**Leverage is written with `×`**, the multiplication sign, everywhere: `10×`,
`40×`. The tables already did; the market header and the picker wrote a letter
`x`.

**A missing figure is a single dash, `-`.** Trade's own screens never print the
long dash, in a figure or in a sentence (Tyler, 11 Oct 2026, on Pomoder: "I
dont like the em dashes. Scan the codes and replace it with a single dash.").
A sentence that used one is two sentences now. A loss still reads `-$12.34`,
so in a money column a bare `-` is "no figure" and a `-` with dollars after it
is a loss. Two things still carry the long dash and are meant to:

- The shell's own formatters, such as `src/lib/format/format-time.ts`, which
  Trade does not edit. `figure-rows.tsx` greys both marks for that reason.
- The hidden text between the server and the browser when an exchange will
  not answer, `EXCHANGE_BUSY:Lighter — detail`. The long dash there is a
  separator the code splits on, chosen because no exchange's own words hold
  it. Every place that shows the message rewrites it first, as "Lighter would
  not answer just now: detail."

## One spelling for how long

`formatDuration` in `src/lib/format/format-time.ts` writes every elapsed time.
The Journal, chart ruler, flow runs and backtests all use the same answer:
`20s`, `9m`, `3h 12m`, or `3d 4h`. The smaller part stays when it changes the
answer. A decimal such as `3.2h` makes the reader turn the fraction back into
minutes, and rounding the same stretch to `3h` loses twelve minutes.

A backtest span of zero still says `under one candle`. Zero has a specific
meaning there, and the shared formatter lets that screen name the meaning
without keeping a second set of duration rules.

## Fees beside profit

The trading overview's Made or lost figure stays net: settled trade money after
fees, plus current open profit. Settled is the banked part of that answer.
The small fee note beside Made or lost adds the exchange's stated charge on
every fill in the same window, even when the exchange did not state what a sale
made. Fees do not take their own headline figure or wallet column.

### What an open position has cost

The Positions row and the position's own window both say what the position has
been charged so far. A ladder that bought eight times on the way down and sold
four rungs back out has run up twelve fees, and without this the profit on the
screen is bigger than the profit in the account.

- **It is this app's count, and it says so.** No exchange reports "fees so far
  on this open position". What an exchange does report is every fill it charged
  for, and those are added up here. The Fees column heading carries a mark
  saying whose figure it is, and the position's window says it in a full
  sentence.
- **The count starts at the moment the position opened.** Which fill that was
  is found by walking back from the newest one until the sizes add up to what
  the exchange says is held. Everything from there on belongs to this
  position's life, including any part-close inside it.
- **A fill that flips the position is shared by size.** One row that shuts a
  long and opens a short carries one fee for the whole row, so only the part
  belonging to the position now held is counted.
- **A count that cannot reach the opening says so.** The window says where the
  count starts, and adds that the real total is bigger. KuCoin only answers for
  a day of fills at a time, and the panel holds the newest few thousand fills
  rather than an account's whole history. The row gets a mark for the same
  reason. A short total printed plain would be exactly the made-up figure the
  dash rule exists to prevent.
- **A dash and a zero are different answers.** A dash means no fill has been
  reported yet. `$0.00` means the venue charged nothing, which happens. A
  charge under a cent reads "under $0.01" rather than `-$0.00`, because
  dollars-and-cents rounding would print a real charge as nothing.
- **A practice position is the engine's own figure**, charged as it filled, so
  it has the whole total and nothing to qualify. It reads the same way on
  screen.

## Margin health on a wallet

An open wallet card adds two position figures after In trades. Margin used is
the total margin from every open position in that wallet. Nearest position says
how much the coin's current price can move, as a percentage, before the closest
position reaches its liquidation price. The coin name follows the percentage.

Live positions use the exchange's margin and liquidation price. Practice
positions use Trade's margin and liquidation formulas. A wallet with no open
positions shows dashes for both lines. A position without a liquidation price
still counts toward Margin used but cannot become the nearest position.

Margin used and In trades can match on a live wallet because both may come from
the exchange. They can differ on a practice wallet because In trades describes
the money currently held in positions while Margin used applies each
position's leverage.

Nearest position is not an account-level liquidation estimate. In a
cross-margin account, losses on one coin can use margin held for another coin,
and no exchange adapter supplies that combined answer.

## One text scale

Trade uses the app's type scale and nothing else. The smallest step it offers
is `text-xs`, which is 12px, and that is the floor for anything a person reads.

Places that typed a size in by hand, `text-[10px]` and `text-[11px]` mostly, are
why the bottom panel and the right panel never quite agreed about how small
"small" was, and why no setting could ever move them. Forty-four more were
found on 22 Dec 2026, in Bots, recipes, backtests, bot runs and the Trade
dashboard's panels, and went to `text-xs`.

**Three exceptions that are marks rather than words:**

- The letter inside a market's fallback circle (`market-icon.tsx`). One letter
  has to sit inside a 16px circle standing in for a coin's logo, and 12px fills
  it edge to edge.
- The count tucked into the corner of the Indicators button on a phone
  (`indicators-menu.tsx`). At 12px it lands on top of the icon it is marking.
- The same kind of count on a Filter button (`counted-filter-popover.tsx`).

**Four sizes Tyler asked for by name, which stay:**

- The right panel's Buys and sells table at 10.8px (11 Nov 2026: "Maybe try
  resize the font by 10%").
- The PnL Graph's badge on a phone at 10px (23 Nov 2026: "reduce the size of
  this on mobile by 20%"), and its row of figures at 11.2px (23 Sep 2026).
- The "% away" under a Manual order's price at 10px (14 Sep 2026).

Nothing else in Trade's own components types a size under 12px by hand.

**The chart's own labels are not on this scale** and are not meant to be. They
are drawn into the canvas or positioned as SVG by chart geometry
(`trade-lines-layer.tsx`, the overview's chart axes), so their size is a
drawing decision rather than a typographic one.

## One small badge

`src/components/trade/trade-badge.tsx` draws every short word beside a market:
Long, Short, Owned (a coin held outright on Solana, with how many, in place of
a leverage multiplier), Real, Testnet, Practice, Reduce only, and how a trade
ended. The
shape is fixed in that one file and a call site picks a tone and nothing else.

The tones and what each one means:

- `made` and `lost` — this went the way you wanted, or the other way.
- `real` — real money is involved. Amber, everywhere, so it is never missed.
- `testnet` — the practice network, pretend money on a real exchange.
- `neutral` — says what a row is without judging it.
- `alarm` — something happened TO the account. A liquidation, and nothing else.

**How a trade ended is coloured by the money, not by the word.** A stop that
followed the price up can close well above what the trade paid, so painting
every "Stopped out" red would call a good trade a failure. Only the exchange
taking the trade away is `alarm` whatever it made.
