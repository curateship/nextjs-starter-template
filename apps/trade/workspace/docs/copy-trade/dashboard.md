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

A first visit opens Traders. The + in the left header adds a wallet. The ⋮ beside
it holds Copy trade's settings (`../screens/where-trades-settings-live.md`).

The left page has a Dashboards block with Overview, Traders and Copying. The
page is each admin's own, and "/" offers a Trader scanner block beside the
shell's blocks.

- **Overview** holds four widgets. Needs you counts the copies that paused
  themselves. Best today is the ranked traders who made
  the most percent today. Your copies is each running copy with today's result.
  Latest trades is the newest opens and closes of your favorites.
- **Traders** is the ranked list. `the-list-of-traders.md` says who is in it.
- **Copying** is every copy, running or stopped. `copying.md` covers it.

## The Traders table

- **Three tabs: Winners, All and Favorites** (Tyler, 1 Jan 2027: "Add 3 tabs
  here", "all is to show all traders"). Winners are the traders who pass every
  rule of The list. All is every trader Trade has read. Favorites are the ones
  with a star.
- **The period** is in Filter: Last 30 days, Last 90 days or All. It opens on 90
  days.
- **Winners is always the highest win rates for that period**, 500 of them unless
  The list says otherwise. A click on another heading only puts those same rows in
  another order.
- **Win rate** reads "62 of 100". Made / lost and Worst stretch are percentages.
- **Columns** drop out as the middle narrows, so nothing is ever cut: Folder first,
  then Style, Account size, Worst stretch, Made / lost, Account age, Average trade
  and Trades. Trader and Win rate always show. The ⋮ at the end of the headings
  hides, shows and moves them.
- **Filter** also has Added by you, Vaults, Hidden, each folder, each style label, a
  lowest win rate and a lowest number of trades, and the saved views.
- **A row that is not ranked says why**, such as "Account is 40 days old.
  Ranking needs 180."
- **Hide this wallet** takes it out of the table for every admin. It is under
  Filter, Hidden, with Show this wallet again. Favorites, folders and notes
  belong to the account that made them.
- **Add wallet** takes any Hyperliquid address, reads it at once and opens it.
- **A scan is a saved view of this table** plus a note of who had passed when it
  was last opened. The Trader scanner block counts the new ones.

## One trader

A click on a row opens the trader in the middle, with every finished trade. The header
is a back arrow and "Trades" (Tyler, 1 Jan 2027: "remove wallet name, just back arrow is
enough"). The name is on the right. The cog shows the trader on the right and leaves the table
where it is.

- **A click on a trade** opens the big window, in `../screens/trade-window.md`.
- **The right panel** has Details, Results, If you had copied, Warning signs,
  Open positions, Other wallets, Months and Notes, and one footer.
- **A figure is said shorter while the panel is at its narrowest**, in place of
  being cut: "76%" for "76 of 100", "456d" for "456 days". Pointing at it says the
  whole.
- **The dot after the name** is green for a trader in Winners and grey for one who
  isn't. It is orange when you copy a trader who no longer passes, and a click says
  why.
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
