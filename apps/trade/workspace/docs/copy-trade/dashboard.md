# The Copy trade dashboard

`/copy-trade` lists the best traders on Hyperliquid, shows how each one trades,
and copies their trades into one of your own wallets. Only admins can open it.

## Tyler's rules (30 and 31 Dec 2026)

- **What it is for:** "list all the best traders in hyperliquid and give detail
  stats and breakdown on their trades with an easy way to copy their trade".
- **Who opens it:** "Admins only for now".
- **What it ranks by:** "By moonth and by amount made doesnt tell us anything.
  We need to know something like top 500 traders with highest win rate, average
  amounts in trade and account age".
- **Names:** "Show Hyperliquid's name".
- **No public side:** "All these public profile, claims wallet is confusing. I
  think we should remove the public profile feature. I dont play to make this
  sass so its pointless to keep it".

## The three places on the left

The left page has a Dashboards block with Overview, Traders and Copying. The
page is each admin's own, and "/" offers a Trader scanner block beside the
shell's blocks.

- **Overview** holds three widgets. Best today is the ranked traders who made
  the most percent today. Your copies is each running copy with today's result.
  Latest trades is the newest opens and closes of traders you follow.
- **Traders** is the ranked list. `the-list-of-traders.md` says who is in it.
- **Copying** is every copy, running or stopped. `copying.md` covers it.

## The Traders table

- **The period** is in the header: Last 30 days, Last 90 days or All. It opens
  on 90 days.
- **The table is always the traders with the highest win rate for that period**,
  500 of them unless Settings says otherwise. A click on another heading only
  puts those same rows in another order.
- **Win rate** reads "62 of 100". Made and Worst stretch are percentages.
- **Columns** drop out as the middle narrows: Folder first, then Style, Account
  size, Worst stretch and Made. Win rate, Trades, Average trade and Account age
  always show, because the list is ranked on them. A column shows only when the
  row's cog and star still fit after it.
- **Filter** has Following, Added by you, Vaults, Not ranked, Hidden, each
  folder, each style label, a lowest win rate and a lowest number of trades.
- **A row that is not ranked says why**, such as "Account is 40 days old.
  Ranking needs 180."
- **Hide this wallet** takes it out of the table for every admin. It is under
  Filter, Hidden, with Show this wallet again. Following, folders and notes
  belong to the account that made them.
- **Add wallet** takes any Hyperliquid address, reads it at once and opens it.
- **A scan is a saved view of this table** plus a note of who had passed when it
  was last opened. The Trader scanner block counts the new ones.

## One trader

A click on a row opens the trader in the middle, with every finished trade and
the coin's chart. The cog shows the trader on the right and leaves the table
where it is.

- **A trade's chart** picks its candle size from how long the trade lasted, so a
  ten minute trade and a ten day one both fill the chart. Its clock is the
  Timezone picked under View options on the Trade chart, which is UTC until
  somebody picks another. The Trades table shows the browser's own time.
- **The right panel** has Details, Results, If you had copied, Warning signs,
  Open positions, Linked wallets, Months and Notes.
- **Open positions are asked for when the panel opens**, never on a clock. A
  market that another group hosts on Hyperliquid is asked for too, when the
  wallet was in one at its last read.
- **Months** come from days Trade saves itself. A day's result is the money
  banked that day.

## Ways in from the rest of Trade

- **The header search:** pasting a Hyperliquid address shows one row that opens
  it here. A member gets Check this wallet, which opens the wallet checker with
  the address filled in.
- **The left menu:** the admin menu has Copy trade after Bots. A menu with
  neither Bots nor Trade in it is left alone.
- **The Trade dashboard:** admins can add a Copies block from "/".
- **Positions and the Journal:** a copied trade says "Copied from" with a link
  to the trader.

## Where the code is

- Rules and sums, with tests: `src/lib/copy-trade/`.
- Reading, ranking, hearing and copying: `src/server/trade/copy-trade/`.
- Hyperliquid's answers: `leaderboard.ts`, `trader-reads.ts` and
  `trades-feed.ts` in `src/server/protocols/hyperliquid/`.
- Screens: `src/components/copy-trade/`. The address is read by
  `src/lib/copy-trade/copy-trade-search.ts`.
- Tables: migrations 0264 to 0270, and 0272. Migration 0271 is the clean-up after
  public profiles, in `copying.md`.
