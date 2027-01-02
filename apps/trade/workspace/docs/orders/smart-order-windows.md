# Smart order windows

## Smart orders on live wallets

The Smart order is the same ladder on practice, testnet, and real wallets. The
same state machine owns its base or clicked anchor, rung sizes, two-green entry,
targets, stops, step-down, reclaim, cancellation, and restart recovery. A live
ladder stores Hyperliquid's order IDs and reconciles exchange fills before it
takes another action. If only part of a new ladder is accepted, those orders
are cancelled and no ladder is saved.

The ladder's Position card includes Leverage, the same slider every order
window uses (see `leverage-control.md`). It starts at 1×, moves in whole
steps and remembers the last number placed. The chosen number sizes the
ladder on practice and real wallets as well as in a backtest. A market with a
lower maximum uses its own number. The Ladder card and its rung rows show the
amount of coin bought after borrowing, while the explanation says how much
account money backs it. On an automation, every rung shows that buy in dollars,
including when the flow names a saved wallet. Compound sizing reads the wallet's
current value. Fixed sizing reads the wallet's starting amount. If the wallet
cannot be read, the panel says the amounts are unavailable instead of replacing
the dollars with percentages.

**Neither window asks twice.** The ladder and the grid both place on the first
press, on every wallet including real money. There used to be a second,
confirming press on live wallets; Tyler had it removed. Two switches still
stand between a real-money order and the exchange. The server must allow
mainnet, and Real-money trading must be on in Trade's left ⋮, Trading engine.

Once an order or position window sends a change, every box, tick and choice in
that window locks while the answer is on its way. Cancel and Done lock too. The
save button shows its spinner for exactly the same time. A refusal unlocks the
window with every typed value still there, so the answer can be corrected and
sent again without guessing which version reached the exchange.

## The floating order frame

The quick order, DCA ladder and Grid forms use one floating frame on a wide
screen. Quick orders and grids open at the point that was pressed. The DCA form
opens to the left of that point so it does not cover the rung handles on the
right edge of the chart. The frame keeps an eight-pixel gap from every screen
edge while it opens and while it is dragged. Escape and a press outside close
it. A DCA rung handle counts as part of the open window, so dragging one does
not close the form.

The quick order stays 288 pixels wide and keeps its full form on screen. DCA
and Grid stay 304 pixels wide. Their fields scroll when the window gets short,
and their Place button remains visible because the frame never shrinks below
260 pixels. On a narrow screen all three use the existing bottom sheet instead
of dragging.

Every grab bar uses the same wallet line: the wallet name, followed by its free
cash and the word "free". The title and fields still belong to the order type.
Changing the frame does not change the order sent to the server.

## The DCA window and chart shape

DCA exit orders are red. Exit text, label borders and price lines use the
chart's sell color in previews and placed ladders, including individual rung
sells. Waiting exits retain their faded dashed appearance. Buy rungs and the
ladder summary keep the buy color.

The Ladder card shows the dollars each rung will order. It leaves out the coin
price because the preview line already marks that price on the chart. A
**Total** row under the last rung adds them up, in the same column: it is what
the ladder spends if every rung buys (Tyler, 6 Oct 2026). It totals the exact
amounts, so it can differ by a cent from adding the rounded rows by hand. In the
placement window, above 1× leverage, **From account** sits under the Total
and says what the wallet itself puts up: a $1,000 Total at 5× takes $200. A buy
rung's chart tag also shows its order dollars. An exit tag instead says **Exit
rung 3 for profit at +$…**, using that rung's buy price, coin size and exit
price to show the projected gross profit. The Position card puts Max position,
Size ramp and Leverage on separate rows. The window no longer repeats the line
saying where the ladder hangs.

The bin stops at 1 rung and **Add rung** at 20, and both say why when greyed
out. A ladder hung from the base cannot be placed until the base has been read.
When that takes more than a moment, Place shows a spinner and "Reading the
base", and pressing it does nothing. A ladder hung from the click never waits.

The Ladder card also has **Buy rung 1 at market now**. The choice starts off
every time because it spends money immediately and is not remembered with the
reusable ladder settings. When the choice is on, Place buys rung 1 at today's
price for the dollar amount shown on that row. The app
changes the coin amount to keep the dollars fixed. The deeper rungs stay at
their shown prices. If price has already passed one of those deeper prices,
that rung is skipped instead of being folded into the market buy. Two-green
confirmation still applies to the deeper rungs, not to the first buy requested
for now.

The first buy uses the same cash, market-minimum and exchange-refusal checks as
a rung reached later. If the buy cannot go through, the ladder stays saved and
rung 1 stays waiting rather than being recorded as filled. A practice-wallet
result says whether rung 1 bought or is still waiting.

On a real wallet, placement queues the first buy for the trading engine and the
result says it was queued. Before saving the ladder, the app checks that every
running engine copy understands this new instruction. An older engine makes
the placement fail before any ladder or exchange order exists. The web app and
engine must be deployed together before this choice can place real money.
An ordinary ladder does not store the new field, so it keeps working while the
engine versions are being changed.

With a rung-based exit and the market-buy choice on, **Rung 1 exit %** sets
the target above the actual purchase price. The field starts with the saved
exit percentage, or the first entry gap when none has been saved. The exit
percentage is separate from the entry gap and accepts values above zero up to
999%. A $100 market purchase with 10% exits at $110. Neither the base price nor
the extra exit gap adds to that target. The average-price mode already has its
own Exit % field and continues to use that field instead.

The market buy goes first. Its sell waits until the exchange shows the new
position. Previous-rung mode gives the first buy its own target. Nearest-rung
and mirrored-ladder modes use this target while only rung 1 has bought, then
follow their ordinary exit rules after deeper buys. A target the market has
already passed moves just above the market so the sell can rest. A sell that
cannot rest must never stop the requested buy from reaching the exchange.

Already placed ladders without this setting keep their derived entry-gap
target. New market-first placements require every running engine and standby
to support the separate exit setting. The percentage is stored in the ladder's
existing JSON plan and needs no database migration.

The chart draws a rung sell at the price of its actual resting order. The
planned anchor is only a fallback while that order is missing from a wallet
read. A market-first fill can move the sell away from the original anchor, so
using the planned price there would put the label on a price the exchange is
not working.

The free-cash figure names what the wallet has available now, but it never
blocks Place. A watched ladder spends nothing until a rung's price arrives, so
the window does not compare the complete ladder cost with today's free cash.
The engine checks the full rung's margin at that later moment, including its
chosen borrowing, and leaves it waiting when the wallet cannot afford it.

**The grid window warns when a wallet's grids promise more than it has.** It
adds up the margin every waiting rung still needs across the wallet's active
grids, plus the new grid's, and compares that with the free money in the
header. When it is more, an amber line above Place reads "Your grids on this
wallet would need $X to buy every waiting rung, this one included, and it has
$Y free. A rung price reaches while money is short is skipped until money frees
up." It is a warning only and never stops Place (Tyler, 15 Oct 2026). Ladders
on the same wallet are not counted. A rung that is skipped for money later
sends a bell notice (`../screens/notices.md`).

Take profit and Stop loss have no settings chevron while their checkbox is off.
Turning either one on adds the chevron and opens its settings, matching the Grid
window.

The Take profit picker includes **Sell back up the ladder**. The clicked or
base anchor is Exit 1, exactly one ladder level above Rung 1. The largest and
deepest buy sells there. The remaining exits continue upward using the gaps
between the remaining buy rungs, and their sizes run in reverse. The chart
draws every exit at placement. The closest exit is labelled Exit rung 3 because
it sells Rung 3 first; the next is Exit rung 2, then Exit rung 1.
Waiting exits are faded and dashed; a funded reduce-only sell is solid. The
same choice appears when editing a running ladder's exits. Its **Extra gap %**
box starts at zero and moves the complete exit shape farther above the buys.
The steps between the exits still match the steps between the buys. The Exit
picker and its Exit % or Extra gap % setting each use a full-width row, so
neither control is squeezed against the edge of the order window. Their labels
use the same field-label treatment as the rest of the order form.

While the window is open, dragging any rung moves the complete ladder without
changing its gaps. The deepest rung has a second handle that spreads every gap
or brings the rungs closer. Moving a ladder by hand changes it to a clicked-price
ladder, and Place sends the dropped anchor rather than the original right-click.
Pressing a drag handle without moving it leaves the anchor and rung gaps alone.
Every exit has its own handle while Sell back up the ladder is selected.
Dragging any one moves every exit together and updates Extra gap %. Waiting
and funded exits use the same drag. A funded live sell is cancelled and
replaced at its new price; if the exchange refuses that cancellation, the
chart returns to the saved prices. When several funded sells are moving and a
later cancellation fails, the app remembers which earlier cancellations
succeeded so the engine can restore only those sells at the saved gap.
An old ladder still carrying sells from the empty-anchor shape refuses an exit
drag or gap change until the engine can move those sells to the corrected
levels without leaving the position uncovered.

An untouched saved ladder keeps the same handles after the window closes. The
DCA ladder summary sits below its deepest visible rung. The anchor still sets
the rung prices, and Sell back up the ladder uses it as Exit 1. The summary is
not a priced level of its own. The summary text and grip also drag the whole ladder. The settings gear and
cancel button keep their own actions. Grabbing the summary preserves the
pointer offset so the ladder does not jump to the summary price. Entries,
mirrored exits and the summary redraw together on every drag frame and while
the save is pending. Moving keeps the same price ratios across entries and
exits. A refused save returns the complete shape to its saved prices.
Pressing the summary's × calls off an empty ladder at once, without another
question or a success toast. Once a rung has bought, the × moves into the
position's entry bar and asks before it calls off the remaining buys. Nothing
pops up afterwards either (`../screens/no-success-toasts.md`). The
server accepts a move only while every rung is still waiting and no rung has
been called off. Once a rung buys, sells or is cancelled, its prices are frozen
because moving them would rewrite the prices behind a position already in
progress. A ladder owned by an automation cannot be moved by hand.
A ladder paired with a grid must still keep its first buy below the grid's
stop, and an invalid drag is refused without changing the saved plan.

The gear on a placed ladder opens a small draggable window beside the gear. It
has no screen-covering backdrop. Escape or a press outside closes it. While
every rung is waiting, the window can change the rung list, account share, size
ramp, borrowing, liquidity limit, two-green choice, anchor, take profit, stop
loss and confirmed-base stop. Save redraws and resizes the complete ladder.
The dollar preview uses the account value of the wallet that owns the ladder,
even when another wallet is selected for new orders.
The server checks again that every rung is untouched while it holds the wallet
row, so an old browser cannot rewrite a ladder that bought during the save.

Once one rung buys or gets called off, the same gear window keeps only take
profit and stop loss. The window says that the rung shape and position size are
frozen. Percentage boxes draw the percent sign beside the number, and they also
accept a typed value such as `5%`. A bad stop names Stop loss in the refusal.

Changing borrowing before the first buy changes only the saved watched plan.
Placing a ladder sends no order to a live exchange. The venue receives the
chosen borrowing when the first rung reaches its price, so no exchange has a
placement-time borrowing setting to change or undo.

## Stop under last rung

The DCA Stop loss card has a **Stop position** choice. **Stop under average
buy** keeps the existing behavior. **Stop under last rung** measures the
percentage below the deepest buy rung, including while only the first rung
holds coins. A last rung at $100 with a 2% stop puts the stop at $98. The
percentage must be above zero
and below 100. This choice does not use the confirmed-base rule.

- **Stop label:** The red label shows the combined dollar loss if every rung
  fills and all those coins sell at the stop, before fees. Each rung contributes
  its coin size times the difference between its buy price and the stop.
  Dragging the stop or reshaping the ladder updates the total immediately.
  The tooltip keeps the stop's coin price.
- **Before placing:** A red Stop loss line appears on the chart. Dragging the
  line changes the percentage in the window. Moving or resizing the whole
  ladder keeps the percentage and moves the stop with the last rung.
- **While every rung waits:** The saved ladder keeps its stop handle. A drop must stay
  below the last rung and above zero. A refused save returns the line to its
  saved price. The server rechecks that the ladder has not started buying.
- **Taking the stop off:** An × sits on the stop line beside its grip, and
  pressing it leaves the ladder with no stop at all. The rungs stay exactly
  where they are, and a rung that had been greyed out for sitting under the
  stop wakes up and buys again, because the line that killed it is gone.
  Nothing rests at an exchange yet at this point, so there is no stop order to
  cancel. The × appears only while the ladder still carries a stop and has not
  bought anything, since after the first buy the position's own stop handle is
  the place to change it.
- **After a buy:** The position's existing stop handle moves the actual stop.
  A manual move keeps the chosen price as more rungs buy. The ladder settings
  can put the stop back under the last-rung rule.
- **When reached:** The stop sells the held position and cancels waiting buys,
  using the existing ladder stop behavior.
- **Live wallets:** Every running engine, including standbys, must report
  support before a last-rung stop can be placed or selected. The web app and
  engine need the same update. The plan uses existing JSON storage and needs
  no database migration.

## A stop that rests under the base

A DCA ladder can put its stop on the confirmed base instead of a fixed distance
below the entry. "Stop under the base" is one of the Stop position choices in
both the placement window and the live ladder settings. It is a port of the QFL
automation from the old app rather than anything new.

- **Bases are read off the 4h**, whatever chart the ladder was placed from. Not
  a setting: the rule was measured on the 4h, and a base found on the 5m is a
  different thing wearing the same name.
- **The base's own two numbers are frozen when the ladder is placed**, so
  nudging the indicator on the chart changes the chart and leaves every live
  stop exactly where it is.
- **The percentage is the furthest stop.** A plan that carries a stop
  percentage under 100 keeps it as a ceiling on the loss: the stop sits at that
  percentage under the average buy until a base confirms closer, and stays
  there if the base is deeper. The placement window saves 100 with the base
  rule, so a ladder placed there has no stop until its base confirms.
- **A level above what is held is refused.** That is a place to take profit, not
  a place to give up, and a stop there would close winners as losses.
- **Being stopped is one rung failing, not the ladder failing.** Everything
  sells, every waiting rung comes off the book, and the next rung down is placed
  on its own with a fresh stop under whatever base is there by then. From the
  first stop onwards only one rung rests at a time.
- **The last rung stopping out ends it for good** — nothing is armed and nothing
  is remembered. A ladder whose bets double needs that full stop, or a long
  enough losing run outgrows the pot.
- **Buy back after a reclaim** puts the same rung back for the same money if
  price closes back above where the stop cut and keeps closing above it for the
  chosen number of days. A close back under starts the wait again; a wick under
  does not. It is capped in dollars rather than coins, so a level reclaimed
  months later costs what the rung was always allowed to spend.

**Both grid windows say rung**, never level or slice: the count box, the hints,
the refusals and the card titles. Saved field names still say `levels`.

## The grid window

Right-click the chart, pick Smart order, then Grid. The window floats where you
clicked and its cards read in the order the decisions are made. What the grid
does with each of these is in `grid-orders.md`; this is what is on screen.

- **Range** starts with **Where the range sits**, a two-item dropdown: around
  today's price, or hanging under the price you clicked. Under it is one box,
  **Gap between rungs %**, and a line saying how far the range reaches from
  that gap and the rung count: "Reaches below your click 17.36%", or "Around the
  price −3.88% / +4.04%". There is no depth box and no Above % and
  Below %; `grid-rung-gap.md` has the arithmetic. Where levels sit above the
  price, the card says so and says plainly that placing still buys nothing.
  The window leaves out the repeated current price, range prices, clicked top
  buy and step size. Those prices are already on the chart. **Rungs** and
  **Share of account %** sit in this card under the gap. The card shows the dollars of coin each buy controls,
  the margin behind that buy, and the dollars of coin the whole grid controls.
  The complete grid may control more than the wallet has free now because none
  of those buys is placed yet. Today's free cash never blocks Place; each level
  has to fit only when its own price arrives.
  Every control works the moment the window opens, on the settings last used —
  the saved grid setup arrives with the page itself, in the same bootstrap
  call that carries the quick-order window's setup, so even the first
  right-click after a reload opens on it rather than on defaults that snap a
  second later. A late-arriving answer never replaces a choice just made in
  the window or moves its preview. The DCA window follows the same rule, and
  the full rule lives in `../rules/instant-first.md`.
- **Rungs** sits under Range and is switched off by default. On, it lists one
  row per rung, each holding that rung's relative weight and the dollars it
  receives from Share of account %. The rows run
  down the range, top first, and each row's weight lands at the price beside it,
  so the card and the chart always agree. The NUMBER on each row is what
  reverses: rung 1 is the first trade the grid makes, the top of the range on a
  buying grid and the bottom on a selling one. Switching Long to Short turns the
  values over in the boxes, which mirrors the grid on the chart. A line under
  the rows confirms that the weights always use the complete grid amount. The
  weights themselves can add to any positive number. **Add rung** stops at 20
  and copies the last weight without changing the others. The bin stops at 2
  and removes only its own row. **Even split** deliberately replaces every
  weight with an equal split.
  Switching the card on for the first time starts from the split the grid was
  already using, so nothing about the grid moves. While it is on, the Rungs
  box in Range is hidden, because the rows are what count the levels and the
  card's own header says how many; Share of account % stays, because it still
  sets the money. The Range card's readouts then say the smallest and biggest buy instead
  of one figure for each, since the levels are deliberately different sizes.
- **Advanced settings** holds End grid, Follow price up, Follow
  price down, Pair out old buys and the liquidity guard. End grid is a tick box,
  on by default, with a "Grid ends at" line while it is on. The card has no
  following summary on its folded header.
- **Leverage** sits in the Range card under Share of account, because it
  changes how much coin that share buys. Tyler asked for it there on 23 Sep
  2026. It starts at 1× and the
  slider runs in whole steps up to the coin's exchange limit. A grid paired with
  a DCA ladder shows the ladder's leverage and does not let the grid choose a
  second number. A position already held by hand locks the slider in the same
  way.
  Each follow setting keeps its explanation in the tooltip beside its tick box.
  The window does not repeat that explanation underneath the switch.
- **End grid** sits one gap above today's price or the top of the range,
  whichever is higher, so the line always starts above both. It has no percent
  of its own; the gap between rungs is its distance (Tyler, 3 Sep 2026).
  Follow price up leaves End grid switched on. The range walks upward under the
  fixed line until price reaches it. On the chart the line reads **END GRID**,
  in orange.
- **Stop loss** has its own tick box, on by default (Tyler, 22 Sep 2026). It has
  no percent box because the stop sits one gap below the range. The card shows
  where that lands, the Reverse on stop loss switch and the optional
  confirmed-base rule. It also says what the stop would lose: "If every rung
  fills and the stop fires: -$84, before fees." That is the same figure as the
  chart's SL tag.
- **A line alert as the stop** hides the percent stop, its dollars and the
  confirmed-base rule in both grid windows, because it replaces them. Switching
  it off brings them back with the numbers they had.
- **Refusals** show once a bad box loses focus or Place is pressed, and each
  one names its box: Gap between rungs %, Rungs, Share of account %, Leverage,
  the rungs, the two base boxes and Liquidity guard %. The same box turns red.
  If a rung is too small for the market, the window names it and asks for
  fewer rungs or a bigger account share.

The gear on the grid's badge, at the middle of the range, opens the running
grid settings to the left of the gear, vertically centred on it. The settings use the same draggable chart
window, folding option cards and fixed bottom button as the right-click Grid
order form. Range includes Leverage beside Rungs and Share of account.
The Range card is first, with no description above it. Rungs, Share of
account and Leverage are editable while the grid holds no coin and still has
buys waiting. They lock while the grid holds coin because each one redraws or
resizes every level. Their tooltips explain that the chart's range lines can
still compress or expand around one open entry. Leverage also locks when a DCA
ladder shares the position. A **Rungs** card sits after Range with the same
rows as the placement window, filled from what the running levels actually
hold. Its rows and its switch lock whenever the grid holds coin for the same
reason. The **End grid**
card can switch the line on or off and change its percentage. The **Following**
card says that the fixed End grid line stays in place and shows how many times
the range has moved so far.

## A placed grid is on the chart at once

Placing one draws it in the same frame the window closes. The server hands the
finished grid back with its answer, and the chart uses that until the next read
carries it.

Without that there is a gap nobody can explain: the window clears its own
preview lines as it goes, and the read that would replace them waits on an
exchange round trip, so the grid blinks off the chart and returns a second
later. It is the same trick the ghost order uses while a plain order is being
placed, and for the same reason.

## What the Smart orders panel counts as a sale

Opening a smart order in the right-hand panel lists what it has sold and what
that banked. Each sale says how long ago it happened, its clock time, and the
gross dollars sold. The exact date and time stays in the hover text. The market
price no longer takes the sold amount's place.

The list is a sortable table with four columns: Market, Type, Value and Making / losing.
The third was called Held until 14 Sep 2026, when Tyler renamed it in both this
panel and Manual orders.
Type is Long or Short and uses the same green and red badge as Active trades.
Pressing Type sorts long and short smart orders. The strategy, such as a DCA
ladder or grid, remains in the details tooltip. There is no Protocol column.
The favicon stays beside the ticker. Market uses 34% of the table, Type 22%,
Value 20% and Making / losing 24%. Tyler set those on 13 Sep 2026. There was a Banked column
until that day, and the width it freed was shared out rather than all handed to
the ticker. Value stays the narrowest because its figures are the shortest,
which keeps Making / losing beside it. Measured in the running app that is 100, 65, 59 and
71 pixels. A ticker longer than its cell is cut short with "…" before the
Type column (Tyler, 24 Sep 2026: "Truncate the text if it bleeds into another
col"). At those widths the name has 56 pixels, so NVDA and ONDO show whole and
SOFTBANK shows as "SOFTB…". The full name is in the details card. Every column reads from the left, headings and
figures alike. Making / losing and Banked used to hug the right edge, with Banked's sort
mark before its label, which left a hole between Value and Making / losing once Value moved
to the left. Cell content keeps a 16px gutter from
both panel edges while row backgrounds remain full width. The ticker is the
coin name from the market list, not the exchange's contract ID. Aster drops
USDT, KuCoin drops USDTM, and Hyperliquid drops the xyz: prefix. The full ID
still opens the right chart.
Value is what the smart order is still holding, in whole dollars at what it
paid, read from the left of its column (Tyler, 13 Sep 2026): coins a buying grid or ladder has bought and not sold, or a short a
selling grid has sold and not bought back. It is the same figure the details
tooltip calls "Held to sell" or "Held to buy back", rounded, and it was added
to the table on 13 Sep 2026 at Tyler's ask. A watched price and a signal trade
show a dash, because neither holds anything of its own. Pressing Value sorts by
the largest amount held.
Making / losing is the profit or loss on what the smart order still holds, and it is the
column the list opens sorted by, largest first.

**What an order has banked is read in its details card, not in a column.**
Banked was a fifth column until 13 Sep 2026, when Tyler had it taken out. The
card still lists every sale, what each one banked, and the total, and that is
the one place the figure lives now.

The three vertical dots beside a ticker are invisible until the pointer is on
that row (Tyler, 13 Sep 2026). They float over the right edge of the ticker
cell instead of holding space of their own, so no ticker jumps sideways and the
name can use the whole cell. They come back for keyboard focus and while their
card is open.

Pointing at the ticker icon or the ticker name opens the smart order's
details — the hover target is the whole icon-and-name pair. Keyboard focus
opens the same tooltip. The card is 224px wide on the phone sheet and 256px on
larger screens. It stays centered beside the icon and keeps an 8px boundary
from the viewport, so it does not take over the chart or clip. The details card
uses the light popover surface and dark text, with no pointer arrow. It is at
most 448 pixels tall, or the height the window leaves, and scrolls past that,
so the last sales and the total are always reachable. Until 24 Sep 2026 the cap
sat on the card's frame instead of on its scrolling box, which cut the bottom
off a long sale list with no way to scroll to it. The ticker
name remains the control that opens its market on the chart. The tooltip names
the wallet and shows progress, money still held, open profit, and the sale
history. A grid says how many levels are
waiting and completed and how many dollars it still holds to sell. A paused
ladder or grid keeps its reason in the tooltip and puts Resume beneath its
ticker, so removing the old three-dot button does not remove the recovery
action. A paused watched price is not here; its Resume is on its Open orders
row (`watched-orders.md`).

Pressing a row opens its market on the chart and keeps the whole row light gray
while that market is selected. Pressing a heading sorts that column. Making / losing is the
opening sort, with the largest profit first. Market starts A to Z when pressed,
and Value starts with the largest amount held. Figures the exchange has not
stated stay at the end in either direction.
A long Smart orders list scrolls inside the panel beneath its tabs. The panel
keeps its own height instead of growing the list past the bottom edge.
Two rules decide what appears in the opened sale list.

- **A sell out of a long-only order is a sale**, whether or not the venue put a
  figure on it. Grids and ladders are long only, so a sell on their coin is a
  sale. A short bought back counts too, through the profit the venue states on
  it.
- **Money the venue never stated is shown as a dash, never as zero.** Zero is a
  real answer meaning the sale broke even. KuCoin reports money per position
  closed rather than per fill, and a grid selling part of what it holds never
  closes a position, so its sales arrive unpriced. The panel lists them, leaves
  the figure blank, and says underneath how many the total is short of.

## One word for the exit

Every order window calls the price that closes a trade at a profit the
**Exit**. No window labels that field Target or Take profit, and no empty line
says "No target set". The stored field names (`tpPx`, `targets`, `targetPct`)
did not change, because renaming a saved field breaks records already saved.

- **Quick order and Order settings:** the Exit box has the same Percent or
  Price menu beside it that Stop loss has in the quick order. The label reads
  Exit % or Exit price to match.
- **Same order either way:** on a long placed at $100, an Exit of 10% and an
  Exit price of $110 send the same $110 exit.
- **Wrong side refused:** a price exit has to be above the entry on a long and
  below it on a short. Anything else marks the box and says which side it has
  to be on.
- **Quick order remembers the choice:** it opens on Percent or Price the way it
  was last left, like the stop. Settings saved before this change open on
  Percent.
- **Order settings starts both boxes from the order's exit:** switching to
  Price shows the exit the order already has as a price, so nothing is lost.
- **Order settings says why a box is red:** a stop or an exit that cannot be
  saved gives its reason under the box as it is typed, in the same words the
  error uses on Save changes. An empty box still says "No stop set." or "No
  exit set."
- **DCA window:** the Exit menu's percent field is Exit %. It has no Price
  choice, because the average-price exit moves after every fill.
- **Stop and exit (Brackets), a dropdown since 30 Dec 2026:** its rows read Exit 1, Exit 2 and Exit 3,
  each with a price and a dollar size. Whether it also gets a Percent choice is
  still open.

## Enter saves

In Order settings and in Stop and exit, Enter in a box does what Save changes
does, with the same checks and the same refusals. Nothing is sent while a save
is still running, so Enter twice sends one change. Close trade is left out on
purpose, because it sells what is held.

## Floating window width

Manual, grid and DCA forms share a floating frame. Each form stays inside
the frame's width, including a long wallet name and the available dollars.
The manual size input shrinks beside its unit selector. Stop and exit fields
and the submit button remain inside the same frame on desktop and mobile.

## Manual market confirmation

Pressing a manual market-order button or Enter first opens Confirm market
order. The review names the wallet, market, direction, coin amount and estimated
dollar value. It also shows leverage and whether the order only reduces a
position. Estimates follow the current price; the final fill price can change.
Adding to an existing position and immediate swaps use the same confirmation.

Cancel or Escape returns to the order form with its values intact. Only Place
market order sends the order and remembers its settings. Validation runs again
before sending, and repeated confirmation clicks cannot send a second order.
Watched and resting orders keep their existing submission behavior.

To check in a practice wallet, choose Market in the manual order window.
Press the order button, read the summary, and cancel. Repeat with Enter and
Escape. Then confirm once and check that only one order appears. Repeat at
phone width and when adding to a position.

## Button height

Standard secondary buttons use 32px, matching the fields beside them. This
includes size presets in manual, exit and close forms, Add rung and Even split
in grid forms, Add rung in DCA settings, and the indicator defaults button.
Full modal footer buttons remain 36px. Margin changes already use that footer.
