# Copying a Hyperliquid trader

A copy follows one Hyperliquid address and puts the same trades into one of your
own Hyperliquid wallets, at a size you picked. There is no fee. What a new copy
starts with, and what each choice does, is `trade-rules.md`.

`decideCopy` in `src/lib/trade/copy/copy-rules.ts` makes every decision, and
`src/server/trade/copy-engine.ts` places the orders.

## Starting one

- **Copy** opens a dropdown filled in from your trade rules: the wallet, the size,
  what to do when the trader adds or sells part, and the most at once. Which trades
  and Limits hold the rest.
- **Before your first copy** shows once: this is not advice, copies can lose
  money, and copies fill later and at other prices than the trader's.
- **Try with practice money** starts a practice copy at once with the trade rules
  for new copies. It makes a wallet named Copy practice with $10,000 when there is no
  practice wallet on Hyperliquid.
- **The first wallet picked** in the dropdown is a real one once real-money
  copying is on, and a practice one before that.
- **One trader can be copied twice**, once with practice money and once with
  real money, but never twice into one wallet.
- **A copy follows one address.** The trader's figures count the wallets linked
  to it too, and the dropdown says so when there are any.
- **Go real** is in the footer of every practice copy, a stopped one too. It opens
  the Copy form with that copy's own choices and your first real wallet that can
  take a copy. The real copy starts first. Only then does the practice copy stop,
  and sell what it holds. When the real one is refused, the practice copy carries
  on. The real copy follows new trades only, so what the trader already holds is not
  bought. The stopped practice copy keeps its result in the Copying table.
- **A mistyped coin is refused by name.** It would otherwise never be copied, or
  never be left out, and nothing would say so.

## How Trade hears a trade

1. **Every trade on Hyperliquid is listened to**, on its main market and on the
   stock and other markets that groups host there. Each one names both wallets, so any number of traders can be followed. Hyperliquid's own
   per-wallet lines allow ten.
2. **For a copied trader that is a doorbell.** A public trade does not say which
   order it belongs to or what the trader held before. Trade then asks
   Hyperliquid what the wallet did since it last looked, and acts on that.
3. **A followed trader needs no question.** Their notices are worked out from
   the trades heard.

- **TWAP orders are asked for separately.** A TWAP is an order Hyperliquid
  splits into small ones over minutes or hours. Hyperliquid leaves those pieces
  out of a wallet's ordinary trades, so Trade asks the TWAP list as well when a
  trade it heard is missing from the first answer. All of one TWAP is one order,
  so a copy buys once for it.
- **Each of the two lists has its own mark** for how far it was heard. They are
  asked one after the other, and one shared mark would skip a trade that landed
  in between. An older trade that turns up second is left alone, because what
  the trader held after the newer one already counts it.
- **A piece Hyperliquid lists late is looked for again** 30 seconds after the last
  try. A TWAP's piece has taken 23 seconds to be listed.
- **The last hour is played back** after a deploy or a dropped line. A trade more
  than 5 minutes old is still never opened. For anything older the copy is only
  put in step with what the trader holds: it sells, and never buys. A trader who
  was only quiet that long is copied as usual.
- **The switch is Listen to every coin**, in the Listening tab of Copy trade's left ⋮. It starts off.
  While it is off nothing is copied and nobody's notices are sent, and the
  screens say so.

## What a copy does about a trade

- **The trader opens from nothing:** the copy puts in one trade's size.
- **The trader adds:** nothing, or the same size again. The copy's own choice.
- **The trader sells part:** the copy sells the same share, or keeps all until the
  trader is out. Also its own choice. Selling the same share, a trader who sells
  40 of 100 coins makes a copy holding 1.11 SOL sell 0.444.
- **The trader sells everything:** so does the copy.
- **The trader turns from long to short in one trade:** the copy closes, and the
  new side is not copied, because a copy only opens from nothing.
- **A position the trader held before the copy began** is not followed.

**A copy sells only the coins it bought.** You can hold the same coin in the same
wallet, bought by hand or by one of your own orders, and a copy leaves those
alone. Trade tells them apart by the wallet's fills since the copy opened
(`coinsOfCopy` in `src/lib/copy-trade/copies.ts`, and `opened_at` on
`trade_copy_legs`). When you sell by hand, your own coins count as sold first and
the copy's after them. A real wallet can show a sale a moment before the fill is
written down. Until it is, the missing coins count as the copy's, so the copy
never sells yours by mistake. A sale the copy owes waits for that fill, for up to
five minutes.

**Only the trading engine sells.** The website writes down that a copy was
paused, resumed or stopped, and the engine does the rest within about five
seconds. If both could sell, one trade could be sold twice.

**How it is placed.** Never a market order. A copy is a limit order that follows
the price (`../orders/part-close.md`). An opening one gives up once the price
runs past your allowance, and the Journal says so. If your own stop or a sale by
hand shrinks the position while it is still buying, it stops and keeps what it
bought, because carrying on would buy back what you sold. A copy carries no stop
of its own. One you set by hand stays yours.

## When the trader sells in small pieces

A TWAP can sell a sixtieth of a position at a time. A sixtieth of a $200 copy is
$3.33, and Hyperliquid takes no order under $10.

- **The share adds up.** It is counted from what the trader held when the copy
  last sold, so three slices of $3.33 become one $10 sale. The Journal says once
  a day that this is happening.
- **One sale works at a time.** Each sale knows how much it sold by how far the
  position came down, so two at once would count each other's coins. What the
  trader sells meanwhile waits, and goes out as one sale after it.
- **A sale that could not be sent is tried again**, after a failed price read
  for example. If reading your wallet fails, the copy is put in step with what
  the trader holds now, first after half a second and then up to every 30.
- **Less than one order can stay unsold** until the trader sells more. When the
  trader is out completely, all of it is sold at once.

## What is skipped

Every skip writes a row in the Journal with the reason. The bin takes one away.

- A trade heard more than 5 minutes after it happened, counted from its first
  piece.
- A coin that trades less than $1,000,000 a day.
- A coin whose copies already came to $1 in every $100 it traded in the last
  day. These two stop a trader buying a thin coin, letting copies push the price
  up, and selling to them. They are fixed in `copy-rules.ts`.
- More leverage than you accept, or leverage Trade could not read.
- A price that moved past your allowance before the copy could start.
- A trade that would take the copy past its most in copied positions.
- A coin your wallet already holds or has an order on. A copy never mixes with
  your own trades.
- An add to a position the copy no longer holds, or while the copy is still
  buying or selling that coin. Only in a copy that buys again on an add.
- A size below Hyperliquid's smallest order.
- A coin that is not on your list, when you copy only some coins.
- A side you left out, with Longs only or Shorts only.
- A coin on your list of coins to leave out.
- A trader's position smaller than the least you set. The copy waits, and opens
  if the trader adds enough.
- A trade that would take all your copies together past Most money in all copies. Practice and real copies are counted apart.
- A coin another copy already holds in that wallet: "First trader keeps the
  coin" (Tyler, 30 Dec 2026).
- A new trade once the copy has opened its Most trades a day.

Trades the trader opens while a copy is paused are never copied. Resuming sells
the share the trader sold meanwhile.

## Most trades a day

Tyler picked this on 1 Jan 2027, and "New trades only" is what counts. Empty means
no limit, and that is how every set and every copy from before started.

- **What counts:** a trade the copy opened today, once its first order is sent. A
  trade it opened and closed today still counts.
- **What never counts and is never blocked:** an add under Buy again, and every sale.
- **A day** runs from midnight to midnight in Toronto.
- **One trade counts once,** on the day its first order went out. One opening can
  send many orders as it follows the price.
- **Coins opened in the same second** count too. An opening that is still waiting to
  be sent takes a place, or a trader who opens five at once would get past a limit
  of two.
- **A trade opened after the limit is never followed,** also after midnight, and also
  when it was too small to copy and grows the next day. One that was already waiting
  for the smallest trade goes on waiting.

`openedToday` in `copy-engine.ts` counts them from `trade_copy_orders`, where each
order says since migration 0279 whether it opened, added or sold. Orders from before
say nothing and don't count, so the day of the update can start low.

## Stocks and other hosted markets

Hyperliquid has a main market of its own, and lets other groups host theirs. Most
stocks are with a group called xyz, as in `xyz:GOOGL`. Since 1 Jan 2027 every copy
trades them when its trader does (Tyler: "All of them, always"). There is no
setting. A single one can go on a copy's Coins to leave out, however it is typed.

- **The same limits hold.** Many hosted markets trade less than $1,000,000 a day,
  and those are skipped.
- **Each group is asked by itself** what the trader holds. A group that doesn't
  answer counts as not known, never as nothing held. Its copied positions stay as
  they are, Trade asks again within 30 seconds, and the copies on other groups
  carry on.
- **A position Trade can't read** makes the whole group count as not known too. Left
  out, it would look sold, and the copy would sell after it.
- **Your own wallet is asked the same way.** Before Trade asks what a real wallet
  holds, it names every group a copy in it is in (`nameMarketsInUse` in
  `engine-exchange-reads.ts`). Just after a restart it would otherwise read the main
  market alone and take the rest for sold. A copy would stop being followed, and a
  sale still waiting would be sent a second time.
- **Notices for favorites** cover these markets too.
- **A hosted market Hyperliquid refuses** never stops the listening. Trade asks again
  every 30 seconds, then catches up on what the trader did there. The Listening tab
  says how many are not heard yet.
- **Every group settles in USDC.** Checked on 1 Jan 2027: 220 open hosted markets in
  three groups, xyz, io and para. 183 of them only allow a position its own money
  set apart, which is how Trade places every order, so nothing is skipped for it.

**A stock split closes the position.** Hyperliquid can't turn 10 shares into 80, so
the group closes everybody's position at one price, cancels their orders and opens
the market again at the new price. It closes the trader's and yours at the same
moment.

- **A real copy** counts that as its own sale. So does a position Hyperliquid closes
  by force. If you held some of the same coin by hand, the trade reads Left the copy.
  An order of yours that somebody else's forced close filled is an ordinary trade
  (`../screens/notices.md`).
- **A practice copy** is not closed, because nobody does that for practice wallets.
  Its position stays at the old price, so an 8-for-1 split reads as a loss of 88%
  until the trader's next trade, when it is sold at that loss. It can set off the loss
  limit too. The same goes for a practice trade you made yourself. Three stocks split between September and December
  2026.

## When a copy pauses

A pause by itself closes no position. It stops buying, calls off a copy that is
still buying, and keeps what was bought. A bell notice says why, and which of the
two below happens next. You resume it from Copying once the cause has cleared.

- The wallet's key stops working, or the wallet is removed or switched off.
- The copy lost more than its loss limit, closed and open trades together. This is
  looked at every five seconds as prices move, and when the trader trades.
- Real-money copying is switched off, for a copy on a real wallet.
- You paused it.

**Still sell while paused** is a choice on each copy, under Limits. It is off at
first, and off on every copy that ran before 1 Jan 2027.

- **Off:** the copy does nothing until you resume it. Your copied positions stay
  open until you close them.
- **On:** the copy sells when the trader sells, by its own rule for a part sale,
  and buys nothing. When the trader adds, only their new size is remembered. A trade
  they open meanwhile is never followed, also after Resume.
- **It covers two of the four:** you paused it, and the loss limit. In the other two
  the wallet can't sell. A paused copy that loses its key or its wallet is paused
  again with that reason, and the bell says so.
- **Switched on during a pause,** it first sells the share the trader sold since.

`followsTheTrader` in `copy-engine.ts` is the one question every step of the engine
asks, from listening to saving what the trader holds.

## When a copy can't buy

The bell rings when a copy's buy is refused, such as "Copying Stock guy can't buy
TSLA". It says why and names the wallet, and a click opens the copy (Tyler, 1 Jan
2027). Practice copies ring too.

- **Once a day for each copy and reason.** Another coin with the same reason that day
  only gets its row in the Journal.
- **It rings when** the wallet has too little free money, the exchange refused the
  order five times and it paused, the buy broke part way, or the wallet's worth could
  not be read for a size in percent.
- **It never rings for your own rules,** such as top leverage, Most at once or Most
  trades a day. It never rings for a sale either.
- **With too little money the order waits.** It buys if money comes free before the
  price runs past your allowance. Before 1 Jan 2027 it waited and said nothing.
- **A real wallet's money is only judged before its first order.** Once Hyperliquid
  has taken an order, the money behind it can look spent for a moment.
- **A practice order that disappears without filling** was dropped for lack of money.
  The copy then looks at the money again. Before, it waited on that order for good.
- **One that filled and lost its position while the server was off,** to a liquidation
  for example, is over. The copy never buys it a second time.

`src/server/trade/copy-trade/bells.ts` writes it. A notice that can't be written is a
line in the engine's log and never stops a copy.

## The bell for a copied trade

- **A real wallet always rings,** as for every fill. Since 1 Jan 2027 a copied one says
  "Copied from" and the trader's name, and a click opens the copy.
- **A practice copy rings with Bell for practice trades on,** once when it buys and
  once when it sells, with what it made. It is off at first and plays no sound.
- `../screens/notices.md` holds the rest.

## When Trade hears nothing

The bell rings once when the line to Hyperliquid has been down for five minutes, and
once when it is back, with how long it was down. It says how many of your copies
can't follow their traders, and a click opens Copying. It goes to accounts that copy
or follow somebody, and only while Listen to every coin is on. A shorter drop says
nothing. When the whole trading engine stops, only the engine's own notice rings.
`src/server/trade/copy-trade/hearing-health.ts` runs it, every 15 seconds.

## Stopping

Stop copying asks one question: close the copied positions now, or leave them
open. Either way, buying that has not finished is called off. Closing uses the
same limit order that follows the price, for the copy's own coins only, and the
engine tries again until it is done. It asks in a dropdown, not a window. That is
an exception to the UI standard Tyler picked on 30 Dec 2026. Neither answer has
the keyboard when it opens.

## The Journal and the record of copied trades

A trade any part of a copy made says "Copied from" and the trader's name. Until
31 Dec 2026 a practice copy's newest trades read "By hand" instead.

- **How Trade knows:** each order a copy sends is written to `trade_copy_orders`
  as soon as it has an id. A fill arrives with its order id and nothing else.
- **`trade_copy_fills` holds one row per copied fill**, practice and real. What a
  copy made on closed trades is those rows added up. They outlive the copy and the
  wallet.

## What a copy made, open trades included

Tyler picked this on 1 Jan 2027. Before, Made, The trader, Today and the loss limit
counted closed trades only.

- **An open trade counts at the price now**, on both sides. A copy that bought $200
  at $100 shows a loss of $20 while the price is $90.
- **Only the copy's own coins count.** A position you closed yourself leaves the
  result, and so does one you kept when you stopped the copy. The Copied tab says
  Left the copy.
- **Today** is what was banked since midnight in Toronto, plus how much the open
  trades moved since then. A trade up $30 at midnight and sold today for $50 up
  counts $20 today.
- **A price older than two minutes is not used.** The copy then says which coin it
  leaves out. The loss limit goes by the last price heard.
- **A sale counts once.** The loss limit takes what was just sold out of the open part,
  which is up to five seconds old.
- **The engine works it out** every five seconds and writes it to `trade_copy_open`,
  because only the engine hears prices. The prices are the ones Hyperliquid pushes
  anyway, so nothing more is asked of it. `copy-trade/open-trades.ts` does it, and
  the website only adds up.

## A copy's Months

A month calendar on an opened copy, between Result and Choices (Tyler, 1 Jan 2027:
"Money banked that day").

- **A day's number** is what the copy's sales made or lost that day after fees, as a
  percent of Most at once. A part sale counts on the day it was sold, and a buy's fee
  on the day of the buy.
- **The days add up to closed trades only.** Made / lost also counts open trades at the
  price now. The card's "i" says so.
- **The trades of a day** are those that bought or sold that day. A click on the day
  lists them in the Copied tab, and a second click lists them all again. The day is in
  the address as `?day=`.
- **A copy with no finished trade has no card.** A stopped copy keeps its card.

`copyDays` in `src/lib/copy-trade/copies.ts` works it out from the fills the table
reads anyway.

## The Copying table

- **Made** is the copy's result as a percent of the most it may hold at once.
- **The trader** is the same trades at the prices the trader got. Both carry the
  same fees, so the difference between the two is price alone.
- **Copied** counts trades from holding nothing to holding nothing. **Skipped**
  counts the trades left out, and the opened copy gives the reason for each.
- **Speed** is how long after the trader a copy typically filled.
- **Stop all** asks once whether to close the copied positions or leave them
  open, stops the copies one after another, and names any it could not stop.

## If you had copied

The card puts the trader's last 30 days through the trade rules for new copies,
with Hyperliquid's fee taken off. A size in percent counts as the dollars typed in
the card, and Most trades a day is followed. Three things can't be known afterwards, so it
skips nothing for them: how much leverage the trader used, how far the price had
moved, and how busy the coin was. The real result is usually lower. Once your
copies of a trader have been measured, the card uses their price difference.

## The list and its record

Tyler's rules of 1 Jan 2027, when Copying took the three-panel design's shape.

- **Two tabs, Copying and Needs you.** Needs you holds the copies that paused
  themselves and wait for you to resume or stop them. `src/lib/copy-trade/copy-needs.ts`
  decides it, for the tab, its number on Overview and the orange dot.
- **Stopped copies are out of the list at first.** Filter, Show brings them back.
- **One coloured dot says how a copy stands.** Green is running, grey is paused by
  you or stopped, and orange is one that paused itself or whose trader no longer
  passes Winners' rules. A click on an orange dot says which.
- **Everything a copy can do is in its footer:** Pause or Resume, Go real, Change
  settings, Stop copying and Open the trader. A right-click on a row has the same list.
- **Mass select** pauses, resumes or stops several. Stopping asks, and says how
  many hold something.
- **Try with practice money** opens the copy it starts.

## Its settings, in the left ⋮

- **The list** and **Style labels:** `the-list-of-traders.md`.
- **Trade rules:** `trade-rules.md`. They took the place of New copies start with.
- **Most money in all copies:** no limit at first. A trade that would take every
  copy together past it is skipped.
- **Real-money copying:** off at first. Switching it on asks first. Switching it
  off pauses the copies on real wallets.
- **Listening** is a tab of its own (Tyler, 1 Jan 2027: "Listening should be its own
  tab"). It has the Listen to every coin switch, and under it what is heard and what
  listening uses while it is on.

## What it costs and how fast it is

Measured on Tyler's Mac on 31 Dec 2026, not yet on the live server.

- **Listening to the main market:** 177 coins on one line, 44 trades a second and 161
  in the busiest second. It used less than 1% of one processor core and none of the
  1,200 requests a minute Hyperliquid allows.
- **With every hosted market,** measured on 1 Jan 2027: 397 coins, of the 1,000 one
  line may hold. 20 trades a second, 5 of them on hosted markets, 75 in the busiest
  second and 0.4% of one core. That was a holiday with the stock markets shut, so
  measure it again on a trading day.
- **Delay:** typically 0.35 seconds from the trade to Trade hearing it. All 95
  pieces heard in a 15 second check were in Hyperliquid's own history.
- **What listening may ask:** 300 a minute, coming back five a second, and at
  most 150 at once. Handed out by the clock it ran out for a trader who trades
  ten times a minute, and one copy bought 51 seconds behind them. Now running
  out costs seconds.
- **A copied trade** costs about 23 of the 1,200. A copied trader running a TWAP
  costs about 60 for each piece, which is one every 30 seconds. The TWAP list is
  only asked for when a second look at the ordinary one still lacks the piece.
- **A trade that waits past 5 minutes is not opened.** It is still read, so the
  copy knows what the trader holds.
- **A practice copy, start to finish:** 11 trades of one trader
  who trades ten times a minute were each acted on within 1.9 to 4.9 seconds. Filling can take longer,
  because a copy only uses limit orders. The two opens filled in 21 seconds and
  under 1, and the two closes in 39 and 21.
- **Not measured yet:** a full day on the live server, and a copy with real money.

## What it replaced on 31 Dec 2026

Trade members could have a public profile, and copy each other for a fee of 0.1%.
Tyler removed all of it: "I dont play to make this sass so its pointless to keep
it" and "nobody is using the public profiles or any copy trade features".

- **No copy pays a fee.** The fee columns in `trade_copy_fills` stay and hold zero.
- **Migration 0271** stopped any copy of a member and left its positions open. It
  also took the old pages out of saved menus and old bell notices.
- **Eight tables are still in the database** with nothing reading them:
  `trade_public_profiles`, `trade_public_handle_holds`, `trade_public_reports`,
  `trade_record_wallets`, `trade_record_fills`, `trade_follows`,
  `trade_copy_payouts` and `trade_copy_fee_approvals`.
- **Three database rules from migration 0186 still fill two of them.** Every fill
  of a real wallet is copied into `trade_record_fills`, and it is kept when the
  wallet is deleted. Drop the rules in the same migration as the tables. A rule
  left behind without its table would stop every real fill from being saved.
- **Ask Tyler before dropping them.** `trade_record_fills` can hold his own trades
  from wallets he has deleted, and nothing else has those.
