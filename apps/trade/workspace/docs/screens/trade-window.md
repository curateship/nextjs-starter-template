# The trade window

A click on a trade opens a big window: the list it came from on the left, and that
trade's chart on the right.

Tyler, 31 Dec 2026: "Also clicking on a trade open a modal like this ... with trade list on
the left and chart on the right". "Like this" is Directory's big window for a post. On
1 Jan 2027 he said yes to making that window's frame a shared piece in the shell.

## What opens it

- **A trader's Trades list** on Copy trade. The address holds the trade, so a copied link
  opens the same one.
- **Latest trades** on Copy trade's Overview. Its header has "Open the trader".
- **A copy's copied trades.** The arrows are your buys and sells, and pointing at one says
  what the trader got and how much later you were.
- **The Journal** on Trade. Under 1280px wide, Trade has no Journal.

## How it works

- **The list** has the same trades in the same order as the one you clicked in. A
  trader's trades come in the same pages too, with the arrows under the list. Turning a
  page here turns it behind the window as well, and the chart stays until you pick
  another trade.
- **One line above the chart** has that trade's figures. It slides sideways when it
  doesn't fit.
- **The up and down arrows** move through the list. The chart loads once you stop on a
  trade for a moment, so holding the key doesn't ask for every chart on the way.
- **Escape or the ×** shuts it, and the keyboard is back on the row you clicked.
- **On a phone** it shows the chart. "Trades" in the header shows the list, and a click on
  a trade goes back to the chart.
- **On the Journal** the right panel has the last trade you looked at when it shuts.
- **Hide profit and loss** blurs the results in the list and in the line above the chart
  for your own Journal trades. A trader's results are public and stay readable.

## The chart

- **Candle size** comes from how long the trade lasted, so a ten minute trade and a ten
  day one both fill the chart.
- **Its clock** is the Timezone under View options on the Trade chart, which is UTC until
  somebody picks another. The list and the figures use the browser's own time.
- **An older trade has bigger candles.** Hyperliquid keeps its newest 5,000 of each size,
  which is about three and a half days of 1 minute candles.
- **Where candles come from:** Binance or Dukascopy for a coin they have. When that
  source won't answer and too little is kept, the coin's own exchange is asked. Dukascopy
  refused this computer on 1 Jan 2027, and the chart of a copper trade came from
  Hyperliquid.
- **Copy trade's charts share its limit on Hyperliquid.** When it is used up, the window
  says "Trade is reading other wallets. Try again in a minute." A finished trade's chart
  that was drawn before is saved, so it opens even then.
- **A trade whose record has a gap** still gets a chart, and a line says why its buys and
  sells can't be marked.

## The code

- The frame: the shell's `BigWindow`, in the repo's `docs/shell/three-panel-pieces.md`.
- The window, its chart and the Journal's: `src/components/trade/trade-window/`.
- Copy trade's three: `src/components/copy-trade/trade-view.tsx`.
- The candles: `src/server/trade/trade-candles.ts`.
