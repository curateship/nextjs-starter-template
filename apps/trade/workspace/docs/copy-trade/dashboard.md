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
- **What it ranks by since 1 Jan 2027:** the Rating, a number out of 100, in
  `the-list-of-traders.md`.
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
- **Winners is always the best Ratings for that period**, 500 of them unless The
  list says otherwise. A click on another heading only puts those same rows in
  another order.
- **Win rate** reads "62 of 100". Made / lost and Worst stretch are percentages. Win
  / loss is the average win beside the average loss, and sorts by how many times the
  loss the win is.
- **Columns** drop out as the middle narrows, so nothing is ever cut: Folder first,
  then Style, Account size, Worst stretch, Win / loss, Made / lost, Account age,
  Average trade, Status, Trades and, on the smallest phones, Win rate. Trader and Rating
  always show. The ⋮ at the end of the headings hides, shows and moves them.
- **A grey Copying chip** is beside a trader you have a running or paused copy of.
- **Filter** also has Copying, Added by you, Vaults, Hidden, each folder, each style
  label with Trades stocks among them, a lowest win rate and a lowest number of
  trades, and the saved views. Copying in the All tab lists every trader you copy,
  ranked or not.
- **Status says whether a trader's trades are in Trade yet** (Tyler, 1 Jan 2027: "if
  its being downloaded then show its running status"), and its words say more when
  pointed at:
  - **Downloaded:** every trade Hyperliquid keeps of the wallet is here. That is every
    trader you opened, added or made a favorite.
  - **Downloading 4,000:** it is being read now, and 4,000 buys and sells are in. Pointing
    at it says how far back it has come. There is no percent, because Hyperliquid never
    says how many there are.
  - **Waiting:** its read has not started yet.
  - **Totals only:** read for the figures in this table, without keeping the trades. They
    are downloaded once you open the trader.
  - **Failed:** the last read failed, and why. Trade tries again by itself.
  - **Not downloaded:** never read.

  The column asks Trade's own database every 3 seconds while a trader in the table is on
  its way, and every 15 seconds otherwise. It asks Hyperliquid nothing. When a download
  ends, the list is read again for its figures, at most every 30 seconds.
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
is a back arrow and two tabs, Trades and Account (Tyler, 1 Jan 2027: "remove wallet name,
just back arrow is enough"). The name is on the right. The cog shows the trader on the right and leaves the table
where it is.

- **A click on a trade** opens the big window, in `../screens/trade-window.md`.
- **The trades come in pages**, 50 rows unless you pick another number (Tyler, 1 Jan
  2027: "Dont use infinite scroll ... use standard pagination"). Another order or
  another day starts at the first page.
- **One day's trades:** a click on a day in Months lists the trades that finished that
  day, and the day shows beside the tabs with an × that lists them all again. From the
  Traders table the click opens the trader with that day picked. The day is in the
  address (`?day=`), so a reload and a pasted link keep it.
- **Account** is the whole account as a line, in percent made since the period began,
  with the worst stretch shaded and its dates said. The period is picked in the header
  and is the table's own, so the right panel and the table follow it. The line ends on
  the Made / lost the table shows. Linked wallets are counted together.
- **Hyperliquid keeps old points far apart.** Past about a month there is one every
  week or two, so a fall and a recovery in between don't show, and the tab says from
  which day. With no history at all there is a sentence in place of a line.
- **The right panel** has Details, If you had copied, Open positions, Other wallets,
  Months and Notes, and one footer. Details has three tabs: General, Results and
  Warning signs, which shows how many there are (Tyler, 1 Jan 2027: "Combine relevant
  blocks into one big block with horizontal tabs", "max 3 tabs").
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
  banked that day. They go back to the trader's first trade that Hyperliquid had kept
  when you first opened them: the last 100 days come from the wallet's saved totals, and
  the days before those are added up from the trades themselves. Until 1 Jan 2027 the
  calendar stopped at the 100 days. A trader you never opened still has only those.
- **A day can have a result and no trades**, when Trade saved the day before you opened
  the trader and Hyperliquid had dropped the trades by then. The list says so.
- **Notes** are the shell's editor: select words for bold, headings, lists and links, or
  type "/" for blocks (Tyler, 1 Jan 2027: "replace with standard tip tap editor"). They
  save as you type, and the line under them says Saved, or why not. Notes written as
  plain text before that open with their lines as they were.

## One copy

A click on a row in Copying opens the copy in the middle, with Copied and Skipped. The
right panel has its details, Result, Months and Choices, and one footer.

- **Months** is the calendar of what the copy banked each day. A click on a day lists
  that day's trades in the Copied tab, and from the Copying table it opens the copy with
  that day picked. `copying.md` says how a day is counted.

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
- Tables: migrations 0264 to 0270, 0272, and 0274 to 0278. Migration 0271 is the clean-up after
  public profiles, in `copying.md`.
