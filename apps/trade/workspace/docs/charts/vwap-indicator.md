# VWAP

VWAP is the average price since a set moment, with busy candles counting for
more. If 100 coins trade at $10 and 300 at $12, VWAP is $11.50. It is the VWAP
row in the Indicators menu, and that is its only switch. A second one in View
options was removed as a repeat (Tyler, 29 Dec 2026: "We just need to remove
redudent settings").

**Nobody has tested the crosses.** No backtest says that buying when price
crosses VWAP makes money. The arrows start switched off on the chart, and VWAP
starts switched off on a new Signals step.

## What Tyler chose (29 Dec 2026)

- **First view:** the day line, its name tag and yesterday's last VWAP.
- **The day restarts** at midnight UTC, the same as other crypto charts.
- **Stocks** use New York hours by themselves, 09:30 to 16:00.
- **Colors:** only the day line turns teal and red. The others keep one color.
- **Bands** go round one line that he picks.
- **Arrows** start off. Once on, all four checks are on.
- **A level price has touched** disappears.
- **A coin with no recorded volume** gets a plain line tagged "Average". It is
  only drawn. It makes no arrows, bands, levels or dots, and rules can't read it.

## The candles behind it

- **Finished 15-minute candles, on every timeframe.** That is why the day line is
  the same number on 5m, 1h and 4h. On 1m and 5m, the finished 1m or 5m candles
  since the last 15-minute close are added, from the same source.
- **One source for a coin.** A coin Binance lists reads Binance's candles, so BTC
  has one VWAP on Hyperliquid and KuCoin. Any other coin, and every stock, uses
  its own exchange. Two exchanges' volumes are never added together, because the
  bigger one would decide the line.
- **The candles on the chart are still his exchange's.** Hyperliquid's price was
  compared with Binance's on ten coins, over 288 closed 15-minute candles up to
  29 Dec 2026. The gap can look like a cross on a small coin:
  - BTC, ETH, SOL, DOGE and AVAX were never 0.2% apart.
  - LINK was on 2 of the 288, PENDLE on 9 and WIF on 10.
  - ZRO was on 41 and BLUR on 75. On coins like those, set Cross by a set percent
    to 0.5% or more.
- **No half periods.** A day, week or month whose first candle isn't loaded isn't
  drawn. The top of its settings says so, or says that the line's candles are
  still loading.
- **How far back:** 208 days for saved candles, and about 10 days for a coin
  Binance doesn't list. The month line usually can't draw on those.
- **The newest lines come first.** Arrows and the 24-hour line cover the whole
  chart, up to 208 days, and a coin nobody has opened takes over 10 seconds to
  download. So the chart first reads what the newest lines and past levels need,
  about 13 days to begin with, and draws them. Older arrows appear when the rest
  arrives.
- **When a read fails,** the line that is there stays, and the app tries again a
  minute later. With no line to keep, a message offers Try again.
- **How exact it is.** On 29 Dec 2026 BTC's day VWAP from 15-minute candles was
  within 0.004% of the one from every single Binance trade.

## The lines

- **Day, Week, Month and 24-hour.** The week restarts on Monday and the month on
  the 1st, both at midnight UTC. The 24-hour line never restarts.
- **The day can start somewhere else:** the open in New York, London, Tokyo or
  Sydney, or a time he types. Each open is in that city's own time, whatever
  clock the chart is on. A typed time moves to the next quarter of an hour.
- **On a stock,** the week and month lines also count only New York hours. They
  hold flat overnight and stop at weekends. The 24-hour line counts every hour.
- **US holidays still draw a line** on Hyperliquid's stocks, because those trade
  on holidays.
- **Nothing is drawn on 1w and 1M.** The day and 24-hour lines stop at 4h.
- **Tints lie over the candles,** very faint, because the indicators have one
  layer and it sits above them. Trend lines' shade is the same.

## Past levels

A past level is where a finished period's VWAP ended, drawn until price touches
it.

- **A touch** is a candle whose high or low reaches the level. It is judged on the
  15-minute candles VWAP is built from, so a level is there or gone on every
  timeframe alike.
- **A click opens its window.** Keep turns it into his own line, named like "VWAP
  24 Dec". The indicator's level hides while his line exists, and comes back when
  he deletes it, unless price has touched it.
- **Lines he draws snap to it.** See `drawing.md`.

## Arrows

- **When one prints.** Price closes on the other side of the line, and the arrow
  goes on the first candle that passes every check that is on. A close back
  cancels it. One cross makes one arrow at most.
- **The four checks:** a second close, more volume than usual, not in the first 60
  minutes after a restart, and at least 0.2% past the line.
- **A restart is not a cross.** The line jumps to the price then, so the first
  close only records which side price is on.
- **All lines agree** prints when a close is first above the day, week and month
  lines together, or first below all three.
- **On 4h the day line has 6 candles a day,** so arrows are rare. The
  settings suggest the week line.

## Automations and backtests

- **The chart, a backtest and a live run** use one piece of code, and a test runs
  the same candles through all three.
- **The Signals step** lists only what changes a trade. Copy my chart's settings
  copies the chart's VWAP settings in once. Later changes on the chart stay there.
- **A coin whose candles don't reach back** to the start of the day, week or month
  makes no arrows from that line, and the run page says so.
- **A live run whose VWAP candles are late** makes no VWAP trade, and the run page
  says "Waiting for the candles VWAP is built from". Other indicators still sell.
  They buy only on the newest candle, because VWAP may have sold since an older
  one.
- **A stock's backtest** uses Dukascopy's candles and volume, so its VWAP differs
  from the live chart's. The result says so.
- **A coin with 15-minute candles for only part of the window** makes no VWAP
  trades before they start. The result names those coins.
- **The first backtest on a coin is slower,** because its 15-minute candles have to
  be downloaded for the whole stretch.

## Rules

The VWAP condition in Settings, Trading rules reads the same line with the
chart's settings, even while VWAP is off. See
`../orders/rules-before-an-entry.md`.

## What he passed on

An alert on the line, a grid that follows VWAP, his own price against VWAP, one
arrow per restart, a VWAP from a candle he clicks, hiding far-off levels, quarter
and year lines, and choosing which price counts.

## Where it lives

- `src/lib/trade/vwap.ts` has the sums, the restarts and the past levels.
- `src/lib/trade/vwap-crosses.ts` has the arrows, and `vwap-rule.ts` the rule.
- `src/lib/trade/indicators/vwap.ts` has the settings and what is drawn.
- `src/server/trade/vwap-candles.ts` picks the source and reads the candles.
- `src/components/trade/use-chart-vwap.ts` joins it to the chart, and
  `vwap-level-layer.tsx` draws the past levels.
