# Chart indicators

**An indicator is a chart control, so it lives in the chart's controls.** There
is no indicators page and no dashboard behind them. The Indicators button sits
in the chart's header row, after the timeframe and before View options and the
wallet (Tyler, 7 Nov 2026: "move the view options and indicatior buttons
outside of the dropdown"). It opens the indicator list and shows the number
switched on in a round count.

- **A click on an indicator's row opens its settings** without changing whether
  it is on (Tyler, 30 Dec 2026: "remove the cog icon and make the row
  clickable"). Only the switch at the row's left turns the drawing on or off. A
  small mark at the right previews its line colours.
- **The switches here are a tenth smaller than everywhere else**, 40 by 22
  instead of 44 by 24. This is the one place in the app that is not the shared
  size. Everywhere else a switch is the biggest thing on a settings row; here it
  sits in a 32px strip beside a 12px label and a colour chip, and at full size
  it was the loudest thing in a menu that is mostly words.
- **Indicator settings open inside the dropdown, not in a window** (Tyler, 30
  Dec 2026: "instead of opening a modal, open it in its own dropdown with a back
  button"). They take the list's place. The arrow beside the indicator's name
  goes back to the list, and so does Escape. A click outside closes the menu,
  and the next opening starts on the list.
- **Every group of settings is a card that folds** (Tyler, the same day: "All
  the cards that was in the model should now be a collapsible card"). They are
  the `OptionCard` the order windows use. The first card starts open and the
  rest start folded, because VWAP with every card open was 2,326 pixels tall.
  VWAP starts with two open, Setups and Lines. How each card was left is
  remembered for the account.
- **The name, the back arrow and Reset to defaults stay in place** while the
  cards scroll between them.
- **The automation canvas's Signals step** draws the same settings in white
  cards of its own.
- Every setting explains itself through the info icon beside its label.
- **A change is on the chart as it is made,** the same as in View options, so
  there is no Save or Cancel. It is saved to the account once nothing has
  changed for 0.8 seconds, or on going to another page. **Reset to defaults** puts
  the open indicator's settings back at once and leaves its switch alone.
- **Reset all** at the bottom of the dropdown switches every indicator off and
  puts every setting back at its default.
- **Which indicators are on is remembered against the account**, not the market
  and not the browser — the same rule as the zoom, and for the same reason: an
  indicator is how you read a chart, not a fact about one coin. It carries onto
  the next market, the next timeframe and the other machine.
- **The labeled View options row opens the View options dropdown.** It
  was a window with Save and Cancel buttons until 29 Aug 2026; now it is a
  small dropdown like the Indicators menu, and every change lands as it is
  made. Chart, Your activity and Timezone are cards that fold (Tyler, 30 Dec
  2026). Chart starts open, and each stays how it was left. Reset to defaults
  stays at the foot. The five
  switches show or hide the chart grid, volume bars, crosshair, order arrows
  and your drawings. The Chart section also chooses candles, a line through
  the real closing prices, or Heikin-Ashi candles. Candles are the default.
  The choice follows the account just like the five visibility choices.
  All five start on, and each choice follows the account onto the next market,
  visit and machine. When order arrows are on, **Previous trades** accepts any
  positive whole number for how many finished trades to keep, and an empty
  field keeps them all. Fills from the position still open are never trimmed,
  and picking an older Journal row brings that trade's own arrows back while it
  is selected. Hiding drawings leaves every line saved in place, clears the
  picked line and switches off the paint tools until drawings are shown again.
  The bin still appears when hidden drawings exist because clearing and hiding
  are different actions.
- **Every indicator's arrow is one size,** 14 pixels wide and 12 tall, with a thin
  outline in the background color so it shows over a candle of the same color.
- **A save that does not land** is said in a toast and does not undo what is
  already on the chart.
- **The layer takes no clicks.** An indicator is something to look at: the
  chart underneath still pans, zooms and shows its crosshair straight through
  it, and a drawn line or a stop sitting under a dash is still what the pointer
  finds. It also draws first, so nothing somebody put on the chart themselves
  ever ends up behind it. Trend lines and VWAP's past levels are the exceptions.
  They have layers of their own, and a click on one opens its window.
- **A line can carry a name tag** at its right end, with its price. The tag moves
  up or down when an order's label or another tag is in the way.
- **A setting that does nothing right now is hidden**, such as VWAP's band sizes
  while its bands are off.
- **Levels are worked out from closed candles only.** The bar the feed is still
  filling in cannot confirm a level anyway, and redoing every level on every
  tick would be work for an answer that cannot have changed.
- **Chart types never change an indicator's numbers or placement.** Every
  indicator still reads the real candles, and the chart still places its
  dollar values on the real-candle price scale. Heikin-Ashi changes only the
  candles a person sees behind the indicator.

**Base** is the first one, ported from the old Trading app with the same six
settings. It marks the floors price keeps bouncing off (a teal dash and a green
arrow up) and the ceilings it keeps getting turned away from (a red dash and a
red arrow down). The arrow lands on the candle that finished the wait, which is
usually well above the level itself — timing an entry near a level is a
different job.

Two of its settings only thin out the arrows and never the dashes, which is the
answer to "why does that level have a dash but no arrow": **Only mark levels
going the right way** (a base has to be above the base before it) and **Fewest
candles between arrows**.

**A level is measured around itself, not behind itself.** A low counts as a
base when it is the lowest of the candles on BOTH sides of it — half the
"Candles a level must beat" setting on each side. It used to have to be the
lowest of all 36 candles before it and only the 8 after, and that lopsidedness
decided which half of the market you were shown: in a rising market no pullback
low is ever the lowest of the previous 36 candles, so bases stopped being drawn
altogether and the chart carried nothing but ceilings. A falling market did the
mirror image. Measured on test histories: a rise gave 0 bases and 9 ceilings, a
fall 8 bases and 0 ceilings. Both now give 9 and 9. Tyler asked for both sides
everywhere on 14 Sep 2026.

**The wait can never be shorter than half that stretch.** The candles after a
low are half of what decides whether it is a base, so a level announced before
they have arrived would be a guess. Set "Candles it must hold" below that and
the settings panel says out loud what it is acting as. The arrow, the dash and
the level a grid's stop rides all move together, because they all come out of
this one pass.

**The rest of the library has a doc each.** EMA 20 / 50 / 200 is in
`ema-indicator.md`, the opening range is in `opening-range-indicator.md`, and
Price action, which marks eighteen candle patterns with an arrow each, is in
`price-action-indicator.md`. Trend lines, which code draws and the server keeps,
are in `trend-lines-indicator.md`, and VWAP is in `vwap-indicator.md`. Base, EMA,
Price action and VWAP can call trades, so those four are the ones the automation
Signals step offers. VWAP starts off there, because nobody has tested it.
