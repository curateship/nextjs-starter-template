# Trade notices in the bell and the inbox

The app tells the wallet's owner when something happened with their money while
they were not looking. Every notice goes through one helper,
`src/server/trade/notices.ts`, which writes an inbox row and nudges the bell in
the open browser at once. A notice that cannot be written is a log line and
nothing more — the trade, the stop or the flow pass it belongs to always
finishes first.

## Clicking a notice opens where it came from

Every notice above points at the page it happened on, and pressing it goes
there.

- **A fill, a stop, a target, a price alert or a liquidation warning opens that coin's chart**
  on the exchange it happened on. The chart, not the Journal: a stop that fired
  at 3am is a thing to look at and decide about, and the Journal is where it is
  read back later. The market key carries its own exchange and network, so a
  practice fill opens the practice chart rather than the real one wearing the
  same coin's name.
- **A fill a copy made opens that copy**, not the chart, since 1 Jan 2027. So does a
  copy that can't buy.
- **A flow notice opens that run's own page**, where the reason and the coins it
  watched are already written down. A flow a trigger could not start has no run
  to open, so that one opens the flow's canvas instead.
- **A notice with no page behind it still opens nothing**, and the tray stays up
  rather than shutting on the words somebody just clicked. A coin on an exchange
  with no dashboard here is one of those.

**How it is stored.** A trade notice is one row in the shell's `notifications`
table, typed `app_activity`, carrying its own words in `message` and `detail`.
It belongs to one account and only that account ever sees it.

Until 10 September 2026 each notice was also written as an announcement,
because that looked like the only way to put a sentence in somebody's inbox. It
was not: the notifications table has columns for a notice's own words. The old
shape left 4,000 fills sitting in the Announcements dashboard, which is for
things a person announces. The migration
`drizzle/0173_trade_notices_leave_announcements.sql` moved every existing notice
into its own row and deleted the stand-ins.

**One cleanup is owed on the live database, and until it is done some notices
open nothing.** The migration ran before the new engine shipped, so the engine
still running the old code was writing a column that no longer existed and
every notice it tried to write failed. A temporary column and trigger,
`trade_notice_links_old_writer`, accept the old shape and map it onto the new
one. Once the engine, worker and website are all on this code, drop both, and
move any notices the old engine wrote in the meantime with the same steps the
migration uses.

What that looks like on screen, and the reason not to go looking for a bug in
the bell: a notice the old engine wrote is still typed `announcement`, and an
announcement is a notice whose own words are the whole message, so the bell
opens nothing for it. Its page is written into `trade_notice_links` all the
same, by the trigger, so the straggler move is all it needs — the row becomes
an `app_activity` notice and starts opening its coin's chart like every other.
Measured on 11 September 2026: clicking a trade notice the new code wrote
opened the right coin on the right exchange, including one on an exchange other
than the one the tray was opened from; every notice that opened nothing was one
of the old engine's.

The shell's bell knows what the shell's own notices are about and opens each
one. It cannot know what a trade notice is about, so everything it needs is
written into `trade_notice_links` at the same moment the notice is, and the
bell asks for it through the shell's notification app options: `describe`
answers on the spot from the notice's own words, so a row is never drawn twice,
and `detailsFor` fetches the address and the saved pieces.
That row holds the page, the notice's sound, how loud it is meant to be, and
the pieces the bell draws.

## How a trade notice is drawn in the bell

The bell draws a notice in pieces: a tile on the left, a heading, a line of
figures under it, and the time on the right. Tyler asked for this on 4 October
2026.

- **The heading is short.** "Entered $49.91 of CHIP", not the whole sentence.
  It has to fit on one line beside the time.
- **The figures are one fact each**, joined with a middle dot and drawn in a
  fixed-width font: "@ 0.04932 · HL1 Grid · filled". One fact per slot is the
  whole point, because the price then sits in the same place on every row and a
  column of twenty fills reads straight down.
- **The sentence is not repeated.** A notice with its pieces saved says
  "filled" or "made $8.12" in the figures, so the prose line is left off. A
  notice written before 4 October 2026 has no pieces, and its sentence is drawn
  as it always was.
- **No button on a row.** The whole row is already a click through to the
  coin's chart, so a button saying the same thing was only a taller list.
  Tyler, 4 October 2026.

The sentences in `message` and `detail` are still written, unchanged. The admin
notifications table and the home activity card read those, and the pieces are
the same event arranged for a list.

### The tabs

The bell has Unread and All from the shell, then Trades, Alerts and System from
this app. Which tab a notice sits under comes from its `kind`:

| `kind` | Tab | Tile |
| --- | --- | --- |
| `entered` | Trades | arrow in, green |
| `exited` | Trades | arrow out, green, or amber when it lost money |
| `liquidated` | Trades | warning triangle, red |
| `alert` | Alerts | trend arrow, amber |
| `system` | System | power, grey |

The colour comes from the notice's `level` and nothing else, because the level
is already the judgement the words made — a close that ended up losing is a
warning even when its first piece looked ordinary. Reading the money again in
the tile would be the same call made twice and two places for it to drift.

A notice with no `kind` saved counts as System, which is the honest home for
"something the app did". Every notice written before 4 October 2026 is one of
those.

### An old notice reads its own sentence back

**Every notice in the bell draws the new shape, not just the ones written since
the pieces existed.** `src/lib/trade/notice-sentences.ts` reads a notice's own
sentence back into a heading, a set of figures, a kind and a level.

It is safe to read these back because this app wrote every one of them, in
`trade-notice-words.ts` and `engine-health.ts`. The shapes are finite and they
are in this repo, so "Entered a trade: $431 of XBT at $86,194 (Ku1)" becomes
"Entered $431 of XBT" over "@ $86,194 · Ku1 · filled". A sentence matching none
of the shapes falls through, and the bell draws it exactly as it drew it before
any of this existed — a flow's stop is one of those.

A test builds sentences with the real writer and reads them straight back, so a
change to the wording that the reader cannot follow fails there rather than
quietly turning half the bell into prose again.

**Saved pieces always win.** The read-back is only consulted for a notice that
has none. Backfilling the columns instead would have meant rebuilding every
fill, alert and grid sale from the tables they came off, for rows nobody will
write to again.

### Where the pieces are stored

`drizzle/0202_trade_notice_pieces.sql` adds `headline`, `meta` and `kind` to
`trade_notice_links`. All three are nullable, and a notice from before the
migration keeps its sentences and falls back to them. `src/lib/trade/trade-notice-words.ts`
builds the pieces beside the sentences, so one place decides both and they can
never say different things. `src/lib/trade/notice-appearance.ts` turns a saved
row into the tile, the tab and the button; it is browser-safe and pure, because
the figures come off the server and the icon is a React component that cannot
travel through a server function.

The bell asks **once per page of notices, while the tray is being read**, not
once per click. The database is a second away, and a second of nothing between
pressing a notice and the page moving reads as a dead button.

**Addresses are checked, not trusted.** These strings come out of a database, so
the browser follows one only when it is plainly a path inside this app.
`isOwnAppHref` is that check, and it does two things: the address has to start
with a slash, and it has to still be on the same site once the browser has
resolved it.

The second half is the one that matters, and reading the text cannot replace it.
A browser treats a backslash as a slash, so `/\example.com` is `//example.com`
wearing a disguise: one leading slash by eye, another site in fact. Resolving
the address and comparing the site it lands on catches that, and catches the
next disguise nobody has thought of yet. Anything that fails is dropped and the
notice opens nothing.

Asking for somebody else's notice comes back empty. The read joins through the
notice's own recipient, so a guessed id is not that reader's notice and is not
in the answer.

## When a price alert fires

A price alert writes one `info` notice when a fresh pushed price reaches or
passes its line. The title names the coin, saved price and original direction,
for example, "ETH reached $3,600 (was rising)." Pressing the notice opens that
coin's chart.

The engine first changes the alert from active to fired with a conditional
database update. Only the engine process that changed the row writes the
notice, so another process checking the same price cannot announce it again.
A stale or missing price writes nothing and leaves the alert waiting.

## When an order fills

Stop and target notices also keep one identity per wallet and exchange order.
Later pieces update the same notice with the combined money and price.
Learning that an order was a stop after its fill uses that same identity.
The normal exit notice and the stop explanation remain separate notices.
Existing duplicate notices are historical rows and are not deleted by this change.

One order makes one entry or exit notice. An exchange may split that order
into several fill rows as the order meets several prices. The first piece
creates the notice. Later pieces update its total dollars and average price,
even when separate socket messages deliver them or they arrive seconds apart.
Larger pieces count more toward the average price. One coin at $100 and three
coins at $200 produce one notice for $700 at an average price of $175.

The dollars are added, not averaged. Closing pieces also add their realized
profit or loss. The separate fill rows stay in the Journal.

The grouping stays within one owner, wallet, order, coin, side and exchange
direction. Liquidations stay separate from ordinary fills. A fill without an
order id stays on its own. Different orders are never combined, including
separate orders for the same coin at the same moment.

The notice keeps its original time and read status. Updating the words does
not increase the unread count or replay the fill sound. The bell refreshes
after the update commits. The words come from `src/lib/trade/trade-notice-words.ts` and
always carry the dollars, the price and the wallet's own label:

- **A fill:** "Entered a trade: $500 of ETH at $90 (Hyperliquid main)".
  Level `info`.
- **A closing fill:** "Exited a trade: $500 of ETH at $90 (Hyperliquid
  main)", with what it banked in the body — "Lost $55.00
  on this close. That is measured against the whole position's average entry
  of $95.00, not the last buy." A loss is level `warning`.
- **A grid's sale:** measured against its own rung, never the position's
  average. Tyler's rule, 22 Sep 2026: "It should measure against its own
  rung." The body reads "Made $5.00 on this close, after fees. Measured
  against rung 2, which bought these coins at $0.9." The dollars are the
  same figure the chart arrow, the overview and the month grid show
  (`gridRoundTrips`). A sale whose buy is not in the stored fills keeps the
  exchange's wording above.
- **The dollars in the headline are the coins the money was worked out on.**
  An exchange hands one sale over in pieces, and the two halves of the notice
  used to be read a moment apart: on 29 September 2026 a USELESS notice said
  "$262 of USELESS … made $8.12" when $8.12 was 815 of the 1,086 coins that
  $262 counted. Both halves are now read under the same lock, and a grid
  sale's size and price come from the pieces its money covers. A piece taken
  out of the history is in neither figure.
- **The sale that ends a grid run:** the whole run's total, never the sale
  alone. Tyler's rule, 24 Sep 2026. The title reads "USELESS grid run ended:
  lost $16.43 (HL1 - GRID)" and the body "Sold the last $963 at $0.28735. That
  is the whole run, after fees, the same as its Journal row." A run ends when a
  sale leaves no coins, whether the last rung sold or the grid was closed by
  hand, as long as a grid bought or sold something in the run. The figure is
  worked out the way the Journal works out a row (`buildLiveTrades`), so the
  two always match. Before this, closing that USELESS grid said "Lost $87.36",
  measured against the rungs still holding, which were the dearest ones. A
  selling grid ends on a buy, so its body says "Bought back the last …".
- **A liquidation:** "The exchange liquidated ETH: exited $500 at $90 …".
  Level `critical`. Hyperliquid marks both sides of one, so it counts only when
  this wallet is the one named on it, here and in the Journal. Until 1 Jan 2027
  an ordinary order filled by somebody else's liquidation said it too, and the
  fills saved before then still do.
- **A practice wallet** says so in the label: "(Test wallet, practice)".
- **A copied fill** has "Copied from" and the trader's name among its figures (Tyler,
  1 Jan 2027: "Name the trader, practice too"). The wallet goes last there, because a
  narrow bell cuts the line off at the end: "@ $42.40 · made $3.10 · Copied from Stock
  guy · HL1". A liquidation, a grid's sale and the separate stop or target notice read
  as before. A real order can fill before Trade has written down that a copy sent it. The same notice is then
  rewritten with the trader's name, and it does not ring twice.
- **A practice copy's fill** sends these notices only with Bell for practice trades on
  (`../copy-trade/copying.md`). It plays no sound, and no other practice fill rings.

**The bell says entered or exited, never bought, sold, long or short.** Tyler's
rule, 4 September 2026: closing a long is not "shorting", and opening one is
not "buying"; you entered a trade or you exited one. The venue's own words for
the fill ("Close Long", "Open Short") decide which. A venue that gives none is
read from the money, because only an exit banks anything. A stop or target is
always an exit. An add to a running position reads as "Entered a trade",
because more money went in.

Phemex's closed size and KuCoin's close fee decide when their fills are exits.
Those fields still identify a short exit when it made exactly $0, so its buy
fill says "Exited a trade" rather than being mistaken for a new long entry.

Hyperliquid, Phemex and KuCoin now send new fills through their private socket
connections. Hyperliquid and Phemex carry a complete fill in the message.
KuCoin's match message omits the fee and the money made or lost, so Trade reads
that named execution from KuCoin's low-latency recent-fill history before it
writes the fill. All three paths call the same `recordLiveFills` function as the
REST recovery sweep. The `trade_live_fills` primary key decides which process
inserted the fill, and only that process creates or updates its order notice.
If KuCoin publishes a close before its final profit or loss is ready, the later
recovery fills in that money on the existing row and rewrites the close's
notice from it. KuCoin's sale carries no profit at all, only its closed
position does, so the first notice can only say "filled". The rewrite uses the
same notice key, so it is the same row in the bell: its time, its read dot and
its sound stay as they were, and "filled" becomes "lost $38.02". A stop or
target behind the close gets its own notice at that moment, because that
notice waits for the money too. A close older than the bell's fifteen-minute
news window keeps its first words.

Polling remains the safety net. Hyperliquid asks for history at startup and
after a reconnect. Phemex and KuCoin also reconcile against REST every two
minutes while their sockets are healthy. If a private socket is down, the
existing 30-second watched cadence and two-minute unwatched cadence take over.
A socket event that arrives while a recovery request is running leaves another
recovery due, because the older response cannot prove what happened after it
started.

**The money on a close is the exchange's own figure, and it is measured
against the whole position's average entry.** On 2 September 2026 Tyler bought
782 ENA at 0.14737, sold them an hour later at 0.15105, and the bell said
"Lost $3.81". Hyperliquid was right: the position also held 1,734 coins bought
near 0.16, and an exchange never pairs a sale with one particular buy. The
notice now says the average entry beside the figure, so the number can be
checked against the position row. The entry is worked back from the
exchange's own two numbers (the fill's price and what it banked, per coin) in
`averageEntryOf` in `src/server/trade/live-fills.ts`.

**An exchange that does not price every sale gets no entry beside the money.**
The arithmetic only holds when the money on a fill belongs to that fill.
KuCoin and Lighter pay out the whole position's figure and land it on one
sale, so an entry worked back from it would be a number nobody could check,
and the notice stops at the dollars. The notice never asks which exchange it
is holding: it asks whether that exchange prices every sale, which is written
once beside the exchange itself in the registry.

A ladder with twenty rungs filling in a cascade is one fill notice for that
ladder during each 60-second window. The notice names the rung count and the
dollars that went in. Each
rung is its own order. The pieces of one rung share a notice.

The order total comes from saved fills, so replaying a socket event or recovery
read cannot add the same money twice. Notice writers lock that wallet's row
while reading totals and updating the notice. A web process and an engine
process cannot overwrite a newer total with an older one. A failed notice
rolls back only that order's notice writes. Other orders keep their notices.
A notice failure never removes the recorded fills.

The notice's id is derived from the owner and the order grouping, so every
piece of one fill lands on the same row. Updating it rewrites only the words:
the arrival time and the read dot belong to the notice the reader has already
seen. Older notices have random ids and no saved order association, so the app
does not guess which historical alerts to merge.

## When a stop or a target fires

A second notice, after the fill's own: "Stop hit on ETH: exited at $80, lost
$55.00 (Hyperliquid main)". Two notices for one stop is the honest shape,
because the app learns the two facts at two different moments — the fill
arrives first, and which order caused it can arrive seconds or minutes later,
from `resolveClosingOrders` asking the exchange. When the stop was already
written down while it rested on the position, the second notice goes out with
the first.

A stop that closed at a loss is `warning`; a target is `info`.

The fill announcer reads the known stop and target rows for the whole fresh
fill batch before it writes the notices. It asks in groups of 500 order ids, so
a large catch-up cannot exceed the database's parameter limit. The same rule
applies when the app has just learnt several old order types from the exchange:
their recent fills are read together and then matched in memory.

Measured in the database test on 28 August 2026, 501 closing fills used two
trigger queries instead of 501 and still produced 1,002 notices, one fill notice
and one stop notice each. Two newly learnt triggers used one fill query instead
of two. An empty or old batch asks nothing.

## What keeps repeats out

- The fill's row in `trade_live_fills` is the one source of truth. Whichever
  process inserted the row sends the notice; a process whose insert conflicted
  sends nothing. Reloading the page, or a recovery read after a reconnect,
  re-inserts nothing and so announces nothing.
- **Only news is announced.** A fill more than 15 minutes old goes into the
  Journal silently. A wallet's first sweep pulls months of history, and three
  hundred notices about last spring would bury the one that matters.

## The engine keeps the record now

The fills record used to be written only when a browser polled, so a 3am stop
was recorded — and announced — whenever somebody next opened the page. The
engine now runs the same sweep from its own pass
(`reconcileLiveLaddersOnce` in `live-smart-orders.ts`), for every real wallet
with working orders, with the same saved key the browser read uses. With no
page open anywhere, the notice is already in the inbox when the page reopens.

## When a flow stops on its own

A flow that stopped quietly looks exactly like a flow that found nothing to
buy, so every stop a person did not ask for is a notice, level `warning`:

- **The engine stopped it** — the wallet was switched off or deleted. Title
  "Flow ⟨name⟩ stopped", body the same sentence written into the run's
  `stoppedReason`, so the bell and the history can never disagree.
- **Pressing Stop is silent.** The person pressing the button already knows.
  The Stop button passes `byHand: true` to `stopFlowRun`; nothing else does.
- **It went quiet** — the same refusal came back three times running and the
  flow entered its hold. One notice at the moment the hold begins, naming the
  reason in the same words the canvas uses (`flowWaitWords`) and how many
  minutes it waits. The hold doubles while the strikes rise; those doublings
  send nothing. A hold that clears and later begins again sends again
  (`flowHoldJustBegan` in `src/lib/trade/flow-waiting.ts`).
- **A trigger's start was refused.** A flow a Time or event trigger tried to
  start has nobody watching the step, so the refusal goes to the bell too, in
  the `flowStartProblem` words. A start refused while somebody pressed Run
  stays where it was: a sentence on the step in front of them.

Switching one wallet off and on repeatedly is one stop — and one notice — per
off. Correct, and a little loud.

## When one smart order keeps getting refused

A live ladder, grid or watched order pauses after five order-specific refusals
in a row. The pause belongs to that one strategy. Other strategies on the same
wallet keep working, and any position or stop already on the exchange stays
untouched.

The fifth refusal sends one warning notice. Its title names the coin and the
kind of smart order, its body carries the exchange's plain explanation, and
pressing it opens that coin's chart. Later engine passes send nothing for the
paused strategy and no more notices. A paused ladder or grid shows the same
reason and a Resume button in the Smart orders panel; a paused watched price
shows "Paused" and Resume on its Open orders row instead, because a watched
price is never listed in that panel (`../orders/watched-orders.md`). Resume
clears the count, but it never happens on its own.

A copy's buy that pauses this way says "Copying Stock guy can't buy TSLA" and opens
the copy, in place of this notice (`../copy-trade/copying.md`). A copy's sale that
pauses keeps this one.

One accepted order resets the count to zero. A rate limit, timeout or exchange
outage neither adds to the count nor clears it, because those problems belong
to the exchange-wide request limits and engine health. The default of five can
be changed with `TRADE_SMART_ORDER_REFUSAL_LIMIT`; values are kept between two
and twenty.

## When a grid skips a rung for money

A real-money grid rung that price reaches buys only when the wallet's free
money covers its margin (the rung's dollars divided by its leverage). When it
does not, the rung stays waiting and the engine tries again on the next pass.
That used to say nothing at all, so a rung price went straight through looked
broken: on 15 Oct 2026 CHIP's Rung 11 ($0.044601) and Rung 12 ($0.043203) were
reached while HL1 - GRID had no money free, and neither bought.

Now the moment a rung starts being skipped sends one warning notice, titled
"CHIP grid skipped Rung 11" (or "skipped 2 rungs" when several start in the
same pass). The body names each rung, its price and what it needs, the wallet
and how much it had free, and says the rung stays waiting. Pressing it opens
the coin's chart.

- **Once per rung, not once a minute.** A rung still being skipped on the next
  pass sends nothing. It is announced again only after it bought or price left
  it and then came back while money was short.
- **A restart can repeat one.** The engine keeps the list of skipped rungs in
  memory (`cashSkipping` in `src/server/trade/smart-grids.ts`), so a rung
  still being skipped after a restart is announced once more.
- **Real money only.** Practice grids and backtests send nothing.
- **No notice when the exchange did not answer.** If the engine cannot read
  the wallet's money on a pass (a refused key, a timeout, a busy exchange), it
  counts the money as zero so nothing buys, but it sends no notice and does not
  record the skip (`cashUnknown` in `src/server/trade/smart-engine.ts`). That
  zero is a guess, not the exchange's answer. Before 7 Dec 2026 such a pass
  sent "had $0.00 free" like a real shortage. The likely example is "TSLA grid
  skipped Rung 2 ... Ku1 had $0.00 free" on 7 Dec, after which Rung 2 bought
  $48.89 anyway.
- **What "free" means** is in `../orders/smart-orders.md`: the exchange's own
  available figure.

The notice is written by `cashSkipped` in `src/server/trade/live-smart-orders.ts`.

## What sends nothing

Resting orders being placed or cancelled, per-coin waiting reasons ("no base
yet" across four hundred coins is the strategy working), paper-only ladders
that never touch the exchange, and email anything.
