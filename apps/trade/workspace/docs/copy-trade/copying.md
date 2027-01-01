# Copying a Hyperliquid trader

A copy follows one Hyperliquid address and puts the same trades into one of your
own Hyperliquid wallets, at the dollars per trade you picked. There is no fee.

`decideCopy` in `src/lib/trade/copy/copy-rules.ts` makes every decision, and
`src/server/trade/copy-engine.ts` places the orders.

## Starting one

- **Copy** opens a dropdown with the wallet, the dollars per trade and the most
  in copied positions at once. Which trades and Limits hold the rest.
- **Before your first copy** shows once: this is not advice, copies can lose
  money, and copies fill later and at other prices than the trader's.
- **Try with practice money** starts a practice copy at once with the choices in
  Settings. It makes a wallet named Copy practice with $10,000 when there is no
  practice wallet on Hyperliquid.
- **The first wallet picked** in the dropdown is a real one once real-money
  copying is on, and a practice one before that.
- **One trader can be copied twice**, once with practice money and once with
  real money, but never twice into one wallet.
- **A copy follows one address.** The trader's figures count the wallets linked
  to it too, and the dropdown says so when there are any.
- **A mistyped coin is refused by name.** It would otherwise never be copied, or
  never be left out, and nothing would say so.

## How Trade hears a trade

1. **Every trade on Hyperliquid's main market is listened to.** Each one names
   both wallets, so any number of traders can be followed. Hyperliquid's own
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

- **The trader opens from nothing:** the copy puts in one trade's dollars.
- **The trader adds:** another trade's dollars.
- **The trader sells part:** the copy sells the same share. A trader who sells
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
  buying or selling that coin.
- A size below Hyperliquid's smallest order.
- A coin that is not on your list, when you copy only some coins.
- A trade on a market another group hosts, such as `xyz:GOOGL`.
- A side you left out, with Longs only or Shorts only.
- A coin on your list of coins to leave out.
- A trader's position smaller than the least you set. The copy waits, and opens
  if the trader adds enough.
- A trade that would take all your copies together past Most money in all copies
  at once. Practice and real copies are counted apart.
- A coin another copy already holds in that wallet: "First trader keeps the
  coin" (Tyler, 30 Dec 2026).

Trades the trader makes while a copy is paused are never copied. Resuming sells
the share the trader sold meanwhile.

## When a copy pauses

A pause never closes a position. It stops new copies and following out alike,
calls off a copy that is still buying, and keeps what was bought. A bell notice
says why. You resume it from Copying once the cause has cleared.

- The wallet's key stops working, or the wallet is removed or switched off.
- Copied trades lost more than the copy's loss limit.
- Real-money copying is switched off, for a copy on a real wallet.
- You paused it.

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
  copy made is those rows added up. They outlive the copy and the wallet.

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

The card puts the trader's last 30 days through the same rules a copy follows,
with Hyperliquid's fee taken off. Three things can't be known afterwards, so it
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
- **Everything a copy can do is in its footer:** Pause or Resume, Change settings,
  Stop copying and Open the trader. A right-click on a row has the same list.
- **Mass select** pauses, resumes or stops several. Stopping asks, and says how
  many hold something.
- **Try with practice money** opens the copy it starts.

## Its settings, in the left ⋮

- **The list** and **Style labels:** `the-list-of-traders.md`.
- **New copies start with:** $200 per trade, $1,000 at once, 5x, $1 in every
  $100 of price movement, no loss limit and no limit over all copies.
- **Real-money copying:** off at first. Switching it on asks first. Switching it
  off pauses the copies on real wallets.
- **Listening** is a tab of its own (Tyler, 1 Jan 2027: "Listening should be its own
  tab"). It has the Listen to every coin switch, and under it what is heard and what
  listening uses while it is on.

## What it costs and how fast it is

Measured on Tyler's Mac on 31 Dec 2026, not yet on the live server.

- **Listening:** 177 coins on one line, 44 trades a second and 161 in the busiest
  second. It used less than 1% of one processor core and none of the 1,200
  requests a minute Hyperliquid allows.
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
