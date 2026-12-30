# Trend lines

Code draws a top line over the highs and a bottom line under the lows on the
live chart. It is the Trend lines row in the Indicators menu, and the same
switch is in View options, the eye in the chart header, under Chart (Tyler,
28 Dec 2026). Off stops its alerts too. Reset to defaults there leaves it alone,
so a reset never stops alerts. No AI is involved.

**It is not a proven way to make money.** The break rule was tested on 1h
candles from 2021 to 2024: 52,865 trades, 32 of 100 won, and the average trade
lost 0.62% after costs. So this indicator draws and alerts, places no orders,
and is not offered in an automation's Signals step (Tyler, 27 Dec 2026).

## The lines

- **Two pairs.** The recent pair comes from the newest 150 closed candles. The
  bigger-picture pair comes from 500, and is drawn at half strength and one
  step thicker. It is off until somebody switches it on.
- **What a line needs.** It runs through two turns, and no candle between the
  first one and now has closed past it. A turn is a high or low that stands out
  from the candles on both sides, 4 for the recent pair and 10 for the bigger.
- **Which line wins.** Code scores every line that fits and picks the best top
  and bottom together. More touches score higher. A line far from price scores
  lower.
- **A usual candle** is the average height of the last 20 candles. The rules
  below measure with it, so they fit a calm coin and a wild one.
- **A line only uses an established high or low** (Tyler, 28 Dec 2026: "YOure
  placing line that is not yet established", then "its more about volume than how
  old it is"). A low is established when a rising candle closes on at least 1.5
  times the usual volume, before anything goes below that low. A high needs the
  same from a falling candle. The low's or high's own candle can be the one.
- **The candle has to move price too,** by at least half a usual candle from its
  open to its close. A busy candle that closes where it opened pushed nothing.
- **Usual volume** is the average of the 20 candles before, the same measure and
  the same 1.5 as a drawn line's volume rule. Where nobody records volume, the
  move is enough.
- **Where the volume rule came from:** ETH 4h. Price left the 16 and 22 Dec lows on 2.1 and
  2.7 times the usual volume, and the 28 Dec low on 1.2 at most.
- **Where the move rule came from:** LINK 4h. A candle on 1.7 times the usual volume
  closed only 0.1% above the 28 Dec low, and that was enough to use the low.
- **How big a turn** is checked before volume. On Big a low has to beat the 8
  candles on each side, on Normal 4. LINK's 23 Dec low had the volume and beat only
  the 4 before it, so Big left it out and Normal uses it.
- **Only strong lines are drawn** (Tyler, 28 Dec 2026: "Only show strong recent
  lines like this one"). A line is weak, and left out, when it is further from
  price than 5 usual candles (8 for the bigger pair), steeper than a fifth of a
  usual candle per candle, or short of the touches in the settings. The other
  line stays, and code looks for a partner for it on every new candle.
- **An empty side takes a farther line** (Tyler, 28 Dec 2026: "fill the empty side
  with the farther line"). With nothing within 5 usual candles, code uses the best
  line up to 8 away. That one may also spread apart from the other line, which two
  near lines may do by a tenth at most.
- **A nearer line always wins.** Code looks for one on every new candle and swaps
  the farther line for it. The farther line has no say in where the near one goes.
- **Where the farther line came from:** PUMP 4h. The line under the 15 and 23 Dec lows was a
  good one, dropped on 24 Dec because price had run more than 5 candles above it.
- **A line price moves away from stays,** up to those 8 candles, until there is a
  nearer one. Past 8 it goes. A side you kept stays yours.
- **Crash wicks are cut.** A wick longer than 3 usual candles is read as ending
  at the candle's body.
- **A line is straight by the clock.** Where a stock's candles stop overnight it
  bends over the hours the market was shut, and its breaks are judged the same
  way. Hyperliquid's stocks trade around the clock, so theirs don't bend.
- **Nothing is drawn on a flat price,** or when a side has more than 400
  possible lines. Comparing them all would hold up the server that also runs
  the trading engine.

## Lines stay put

The server works the lines out once, keeps them, and the chart paints what it
kept. Scrolling back, zooming and reloading never move a line.

- **A broken line stays until there is a new one** (Tyler, 28 Dec 2026: "this
  trendline should be here"). A candle closing past a line breaks it, once. The
  line stays where it is while code waits for an established line to take its
  place. It goes sooner when price runs more than 5 usual candles past it.
- **The other line of the pair** stays too, unless there is a newer one.
- **What else ends a line.** The two lines meet, or the line is 60 candles old. For
  a broken line the 60 count from the candle that broke it. The next one is drawn
  on that same candle when there is one.
- **One line on its own** is drawn when no two fit together.
- **The first time on a chart,** code works through the newest 1,000 closed
  candles, so the track record is there at once.
- **A setting that moves lines** starts that over, and sends nothing. So does a
  change to these rules in the code (`WALK_VERSION`). Colors, thickness, dots
  and shade do not.
- **A stock split** starts it over too, because old prices are rewritten in
  today's units.
- **The candles are the saved ones** that drawn lines' alerts use, so a line,
  its break and its alert agree. A coin's come from Binance, so on another
  exchange's chart a line can sit slightly off a wick tip.
- **A Hyperliquid stock uses Hyperliquid's own candles** (Tyler, 28 Dec 2026).
  Dukascopy, where the app's other stock history comes from, has no match for 93
  of the 147 markets there and publishes a day late. Indices, metals and currency
  pairs in that section count too. Backtests and a chart's older bars still use
  Dukascopy.
- **Its weeks and months are the exception.** They come from Dukascopy where it
  has the stock, because Hyperliquid's go back to late 2025 at most and the
  recent lines need 150.
- **Lines nobody opened or watched for 30 days are deleted.**

## On the chart

- **Colors.** Red on top and teal below, the same two Base uses. A color picked
  in the settings replaces them. On an upside-down chart the top line keeps its
  color, though it is drawn at the bottom.
- **Dashes** carry each line from the newest closed candle to the right edge.
- **A light tint** fills the recent pair, up to where the lines meet.
- **At most one top and one bottom line for each pair** (Tyler, 28 Dec 2026:
  "remove the signals and previous lines"). Lines that were replaced are gone, and
  there are no buy or sell arrows.
- **A broken line looks the same.** Its window says when it broke, and there is no
  tint beside it.
- **A line you drew yourself wins.** When yours is within half a usual candle of
  the code's, the code's line and its dots are hidden.
- **Show and Most lines** hide the lines they leave out completely, with no
  alert.
- **Live charts only.** Backtest and automation run charts have none.

## Clicking a line

A click, a tap, or Tab and Enter opens a window with the line's touches, start,
distance from price and track record. The layer listens to the chart instead of
covering it, so a drag that starts on a line still pans.

- **The track record** counts the last 20 finished breaks on that coin and
  timeframe. A break kept going when price moved as far past the line as the two
  lines were apart, before a candle closed back across it. It counts every
  break, the ones that sent no alert too.
- **Keep** makes the line your own trendline, with every rule in `drawing.md`
  and `smart-tools.md`. On a watched coin its alert starts on, set like the
  indicator's. Kept from a broken line, it waits for price to come back across.
  Code draws nothing on that side until its line breaks or gets too old, however
  far you drag yours. Delete it sooner and the code's line comes back.
- **When both pairs drew the same line,** Keep covers both.
- **Swap** draws the next best line for that side, and sends no notice. It never
  offers the same line twice until the line you settled on breaks or gets too old.
- **Kept with Wait for the retest on,** the alert reads the live price, because
  a drawn line cannot wait for a close and a retest both.

## Alerts

- **What sends one.** A line break and a squeeze play the alert sound. A new line
  is a quiet notice in the bell.
- **What a break is.** A candle closing past the line. A wick alone never counts.
- **One break alert for each move** (Tyler, 28 Dec 2026). A coin that keeps
  running can break one line after another. After an alert for a top line there is
  no second until a bottom line breaks, and the same the other way round.
- **A squeeze** comes when two lines are due to meet within 10 candles. It comes
  once, until one of them is replaced.
- **Which coins.** Fav on every exchange and the folders picked in the settings.
  With Favorites only off, coins opened in the last 7 days count too. At most
  100 coins for each account.
- **Which timeframes.** 15m, 1h, 4h and 1d, when they are switched on. 1m, 5m,
  1w and 1M draw lines and send nothing.
- **Alerts come a little after the close,** because the candle has to be saved
  first.
- **Hyperliquid's stocks are filled two charts a pass,** and a pass runs every 15
  seconds. Hyperliquid limits how much the whole app may ask for in a minute, and
  orders need their share. With many stocks watched, an alert can come a few
  minutes after the close.
- **Some markets get no lines at all.** The recent lines need 150 closed candles,
  so a stock listed 104 days ago has 4h lines and no 1d lines yet. A Hyperliquid
  coin Binance does not list, such as PURR, has no saved candles.
- **Stocks on the other exchanges still use Dukascopy.** On 15m, 1h and 4h their
  lines are a day behind and most of their alerts are never sent. 1d works. They
  have none while Dukascopy refuses requests.
- **Never sent:** anything from a first look at a chart, anything whose candle
  closed more than two candles ago, and anything while line alerts are paused in
  Settings. None of them comes later.
- **Your own line's alert wins.** When the code's line is hidden behind yours and
  yours has its alert on, the code stays quiet.
- **Switching Trend lines off stops the alerts on every coin.**
- **How many to expect.** Ten big coins through 2024 gave about 8 break alerts a
  day in all with both pairs on, 6 of them on 1h. A 1% break buffer cut that to
  about 6.

## Settings

- **The cards** are Lines, Timeframes, Look, Alerts and Drawing by hand. They
  are remembered for the account.
- **The top of the settings says why a chart has no lines:** the timeframe is off,
  the coin has too few closed candles, or nobody keeps candles for it.
- **The folder list** is under the Alerts card's settings, grouped by exchange.
  Fav is not in it, because Fav always counts. A tick saves itself, and the
  number of coins watched updates after it.
- **Snap to the code's points** is described in `drawing.md`.

## Where it lives

- `src/lib/trade/trend-lines.ts` draws a pair from a window of candles.
- `src/lib/trade/trend-line-walk.ts` moves the lines on by one closed candle.
- `src/server/trade/trend-lines.ts` keeps them in `trade_trend_lines`, one row
  for each account, coin and timeframe, and sends the alerts. Whichever gets to
  a candle first, an open chart or the background job, sends them. The row is
  locked meanwhile, so nothing is sent twice.
- `src/server/trade/trend-line-watch.ts` is the background job,
  `trade-trend-lines`. It is apart from the trading engine's loop, so it can
  never hold up an order.
- `src/components/trade/trend-line-layer.tsx` paints them.
