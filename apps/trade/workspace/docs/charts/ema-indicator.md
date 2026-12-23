# The EMA indicator

EMA means exponential moving average. The average follows recent closes more
closely than older closes, which smooths the candles without giving every old
price the same weight.

The indicator draws three lines:

- Blue follows the last 20 closed candles.
- Orange follows the last 50 closed candles.
- Green follows the last 200 closed candles.

Each line starts only after the chart has enough closed candles for its period.
The candle still forming does not count.

The settings window gives each line its own on/off box, candle period and
colour. Changing a period renames the line in the window and changes the
average drawn on the chart.

The period box holds whatever is typed. A whole number from 1 to 1,000 saves
as it is typed and redraws the line. Anything else, an empty box included,
turns the box red and the line keeps its last period, so "9" can be deleted
and "21" typed without the box putting the 9 back mid-way. Leaving the box
with a value that is not valid puts the saved period back.

## The crossover call

The 50 and 200 lines make the default buy and sell calls. The settings window
can instead use the first and second lines or the first and third lines.

- A buy arrow appears when the 50 line moves from at or below the 200 line to
  above it.
- A sell arrow appears when the 50 line moves from at or above the 200 line to
  below it.

The arrow lands on the close of the candle that completed the cross. The
Signals step receives the same moment, so a chart arrow and an automation call
cannot disagree.

## Where it is

Open the Indicators menu above the chart and switch on **EMA 20 / 50 / 200**.
The same indicator appears in the Signals step because the crossover can call a
trade.

Each line has its own checkbox, period and colour picker. Hiding a line only
changes the chart. The selected crossover call keeps running even when one or
both of its lines are hidden.

The **Signals** card has a **Cross signals** switch and a choice of which two
lines cross. Hiding the arrows only changes the chart. A Signals step still
receives the same crossover calls. Saved periods and the selected pair also
reach backtests and running flows, so each place reads the same rule.

The automation Grid step uses the same EMA calculation on closed 4-hour
candles. The EMA period is saved on the step, so changing the chart does not
change a running flow.
