# The trade details panel

The Trade dashboard has a right panel whenever an exchange is picked. It shows
one trade in full: its money, every buy and sell, and for a grid or DCA ladder
its settings, its levels or steps, and every sale it has made. Overview has no
right panel.

## Tyler's words (10 Nov 2026)

- "I want to add a right panel in the positions and journal tab. Clicking on
  the trade open the right panel to show more details. For example a grid
  trade will show all the grid sales."
- "Any chart should have a right panel to show its previous trade history",
  and "currant trade also have a right panel too that shows currant trade and
  if its a grid trade then list its grid sales so far".
- "Add right click ability for journal to delete and mass select".
- What the panel holds came from his picks: every buy and sell, a money
  summary at the top, grid levels, grid or DCA settings, DCA steps and sales,
  footer buttons, who placed it, rules you skipped, what the stop and target
  would make, earlier trades on the same coin, the coin's money over time, and
  sharing a trade as a picture. On 11 Nov 2026 he took out the Stop and target
  and Grid levels cards.

His 8 Nov "I dont want a right panel" still holds for Overview
(`dashboard-blocks.md`).

## What each tab opens

- **Positions:** the position you clicked. A click on a row also charts its
  coin, as it always did.
- **Journal:** the trade you clicked. The click also opens the big window with
  the list and the trade's chart (`trade-window.md`). When it shuts, this panel
  has the last trade you looked at in it. The tab stays on the Journal, and the
  trade is drawn on the chart underneath. Show on chart, in the panel's
  footer, is the press that goes to the chart tab. An "Open, history
  incomplete" row opens too: it is where a grid that has never sold down to
  nothing lives, so it opens that grid's position.
- **The chart and Open orders:** the coin on the chart. Its open position
  first, if you hold one, then its earlier trades. With nothing held it says
  so above the earlier trades.

The panel never sits empty while a list has rows. Each tab opens the row it
had open last, kept in this browser, or the first row when that one has gone.
There is no ×. The button at the panel's edge folds it away, and the same
button at the end of the middle header brings it back. Folding or opening
either side panel slides over 240ms instead of snapping and then jumping a
further 7px a frame later as the gap closed (Tyler, 11 Nov 2026: "too jaggy
like it bounces a bit on collapsing and uncollpasing, make it smooth"). A
dragged divider still follows the pointer at once, and with less motion
asked for the fold is instant. The panel carries the left page's cover on
behind its header ("the right panel is also not wired to the background
theme"), and every card has an icon ("The right panel cards are missing
icons"). The ⋮ in its header, like the middle header's, reaches 6px into the
gap on each side, so there are 24px between every icon in both headers
("the icon spacing of the right panel has to match with the spacing from the
middle panel"). It opens at the Side
panels right width, the narrowest it drags to. On a screen under 1280px wide
it is the bottom bar's Right panel, and opening a row slides it up
(`dashboard-on-a-phone.md`). Its first card follows Settings → Styling →
Panel cards → Opacity, as every side panel's does.

The panel is the site's one record frame (`RecordFrame` in
`src/components/shared/three-panel/`), the same one Directory, the CRM, Bots
and Copy trade use, since 1 Jan 2027 ("We need all 3 panels dashboard to share
the Ui so one change for one changes for all").

## The dot after the name

- **Green, Open:** you hold it.
- **Grey:** a finished trade, or a coin with nothing held. A coin with nothing
  held says so on its Status line. Until 1 Jan 2027 that was a sentence in the
  footer.
- **Orange, Open:** the trade has no stop, so nothing closes it if the price
  goes the wrong way. Clicking the dot says so. Three things never turn it
  orange: a coin you own outright, a grid or a DCA ladder with its own stop,
  and a wallet still being read.
- **The rule is the Positions table's own** (`positionStopPx` in
  `src/lib/trade/position-stop.ts`), so the dot and the row's "No position
  stop" always agree.

## What the panel shows

Two folding blocks, each with a row of tabs (Tyler, 1 Jan 2027: "Combine relevant
blocks into one big block with horizontal tabs", "max 3 tabs"). Open or folded, and
the tab picked last, are remembered in this browser.

- **Details:** General, Summary, and a third only where there is one: DCA steps on an
  open ladder, Rules you skipped on a finished trade.
- **Trades:** Sales (or Grid sales), Buys and sells, then Earlier, each with its count.
  A coin with nothing held has earlier trades alone, so its block is named for them
  and has no tabs.

What each holds:

- **General.** What the trade is: its status, side and leverage, wallet, who
  placed it, and for a finished trade when it opened and closed.
- **Summary.** For a position: what it is making or losing now, its value,
  fees and slippage. For a finished trade: made or lost, return, how it ended,
  how long it was held, entry, exit, size, what was put in, fees and slippage. A grid's settings are a Grid group at the foot of the Summary:
  which way it starts, how many levels, the spacing, the share of the wallet,
  leverage and when it started (Tyler, 11 Nov 2026: "Combine grid settings
  into summary"). An open position shows no Price now, Size or Entry, and the
  Grid group no Range, Take profit or Times the whole grid sold (Tyler, 11 Nov
  2026: "Remove all these datas ... theyre not useful"). The Stop and target
  card and the Grid levels card were taken out the same day ("Remove stop and
  target, grid levels").
- **DCA steps.** Leverage, take profit and when it started, then each step's
  price, dollars, and whether it has bought.
- **Sales.** Every sale the grid or ladder has made since it was placed, with
  the level that sold and what the sale made, and the total.
- **Grid sales.** A finished trade a grid made lists the sales inside it.
- **Rules you skipped.** The trading rules the entry went out against.
- **Buys and sells.** Every fill as a table, newest first, with headings
  that sort: Trade (a green dot for a buy, a red one for a sell, then how much
  of the coin), Date ("11/10/26 9:27 PM"), Value (what the coins cost or
  fetched) and Fee in grey, blank under a cent (Tyler, 11 Nov 2026: "revamp
  the buy and sales card", then "remove the under 0.01 label. replace the buy
  and sell chip with just a red or green dot. Use this format for the date
  01/23/26 5:12 AM" and "Maybe try resize the font by 10%"). The text is
  10.8px. In a panel under 18rem wide Fee drops out, and under 13rem the coin
  amount too, so nothing is cut short. The table reaches the block's edges.
  The newest hundred show first, with Show all and the count under them
  ("Show all 240"). Once every row is showing the button reads Show fewer,
  which folds the list back to the newest hundred and brings its top back
  into view.
- **Earlier trades on the coin.** What they made together, how many out of
  how many made money, a small line of the money added up trade by trade, and
  the newest fifty. With more than fifty, Show all and the count sit under them
  ("Show all 73"), and Show fewer folds the list back, as on Buys and sells.
  Clicking a trade opens it in the Journal.

### Every sale, not the newest few

The page only holds your newest 4,000 fills across every wallet, so a grid
that has run for weeks has sales older than any of them. Opening a grid or a
ladder asks the server for every fill on that wallet's coin since it was
placed (`src/server/trade/coin-fills.ts`, up to 20,000). Until that answer
lands, the card lists what the page already holds and says "Made by the sales
so far". After it lands it says "Made by every sale". A sale made while the
panel is open joins the list on the next poll. If the read fails the card says
so and offers Try again. Past 20,000 fills it says the oldest sales are not
there.

A sale is counted the same way the Grid block's popover counts it
(`src/lib/trade/smart-order-sales.ts`): a grid's sale is worth what its own
level made, and a sale the exchange gave no figure for is left out of the
total and named under it.

### Who placed it

Each fill carries the smart order, and the bot when a bot placed it
(`src/server/trade/fill-owners.ts`). A bot's order is matched exactly by its
order id. Anything else is matched on when: one smart order works a coin per
wallet, so a fill on that coin while a grid or ladder was working is that
order's. A trade then reads Copied, Bot, Grid, DCA, Signal or By hand, in that
order (`src/lib/trade/trade-maker.ts`). A watched price is a plain order, so
its fill reads By hand. Bot links to the bot on the Bots dashboard, and Copied
to the trader's page.

## The buttons

- **Every action is in the footer,** in the order and shape the rest of the
  site uses. The footer's ⋮ lists them all, and an eye beside each one shows or
  hides its button. What you pick is kept for that kind of trade.
- **A position starts with** Close trade (Sell all for a coin owned outright)
  and Close all trades. Add to position, Stop and exit, and Share as a picture
  are in the ⋮ until you show them. Close trade is the filled button. Close
  trade, Close all trades, and Stop and exit each open as a dropdown at the
  button you clicked.
- **A Journal trade starts with** Show on chart and Delete, which asks first.
  Share as a picture is in the ⋮.
- **A greyed action says why.** One order at a time goes to the exchange, so
  while one is on its way every action that sends one is greyed and says
  "Waiting on the exchange.", the same words the Positions row uses.
- **A coin with nothing held has no footer.**
- **Before your first trade** the panel says "No trade open yet."
- **Share as a picture** downloads a 1200 by 630 picture of the coin, its
  side, the money and the dates. With the hide-profit switch on, the money is
  left off the picture.

## Right-click, Select and the Journal filter

- **Right-click a Positions row:** Select, then the same actions as the
  footer. Both lists come from one place
  (`src/components/trade/trade-actions.tsx`).
- **Right-click an Open orders row:** Select, Resume when the order is
  paused, then Cancel order in red.
- **Right-click a Journal row:** Select, Show on chart, Share as a
  picture, then Delete in red, which asks first. A still-open row offers only
  Select.
- **Select** is also an icon in the middle header on Positions, Open
  orders and the Journal (Tyler, 15 Nov 2026: "add mass select here"). One press shows the
  tick boxes, which are hidden otherwise, and the icon stays pressed. The
  same press hides them again and clears the ticks. While Select is on,
  a press on a row, or its coin's name, ticks it. With something ticked, the
  header shows Close (n) on Positions, Cancel (n) on Open orders or Delete (n)
  on the Journal, left of Browse market. Each asks first. Close (n) closes only
  the ticked positions, the real ones in one request. Cancel (n) calls off the
  ticked orders one after another and leaves what you hold alone.
- **Filter** is an icon in the Journal's middle header, with a dot counting
  the filters set, as Indicators counts its own (Tyler, 15 Nov 2026: "for
  journal, move the filter button here"). It opens Placed by, with a count
  beside each choice, and a Hide practice trades switch. Both are kept on the
  account.
- **The header's icons** on the three tables: Select, Filter (Journal
  only), View options, then the ⋮. The timeframe and Indicators show only on
  the chart, because neither one changes a table. These are icons rather than
  the shell's worded `MassSelectButton` because they sit in a row of icons.
- **The keyboard, the columns' ⋮ and which columns drop out** are in
  `bottom-panel-tables.md`.

## One name for each action

Ending an open trade is **Close trade** everywhere, and taking a finished trade
out of the Journal is **Delete** everywhere (Tyler, 1 Jan 2027). Before that the
table said Close position and the panel said Remove. Sell all stays for a coin
owned outright.

## Where the code is

- The panel: `src/components/trade/details/trade-details-panel.tsx`, drawn by
  the middle panel (`activity-panel.tsx`) into the dashboard's third panel
  (`trade-workspace.tsx`) through a portal.
- The panel widths' key: `trade-workspace-horizontal-6` in
  `src/lib/trade/panel-keys.ts`, moved from 5 when the panel came in.
