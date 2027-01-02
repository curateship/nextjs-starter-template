# One gap between rungs sets the range, the stop and End grid

The Grid window's Range card asks one thing about the range's size: **Gap
between rungs %**. Tyler's rule, 3 Sep 2026: "we just need to set a % between
rungs." There is no depth box, no Above % and Below %, no percent on the stop
and no percent on End grid. Everything is that one gap.

## The arithmetic, in numbers

**The gap is counted upward everywhere** (Tyler, 28 Dec 2026). Every rung is
that percent above the one below it, which is what the measure tool reads when
it is dragged up. The placement window, both places a range can sit, both
directions and a placed grid's settings all count it the same way. Before that
date a buying grid under a click counted downward, so its 15% measured 17.65%.

3 rungs under a $100 click with a 10% gap: rung 1 is the click at $100, rung 2
is $90.91 and rung 3 is $82.64. The range reaches 17.36% below the click, and
the card says so on the line under the box: "Reaches below your click 17.36%".
Change the Rungs card to 5 rungs and the same gap reaches 31.7%, because there
are now four gaps.

**The percent is the same between every pair of rungs** (Tyler, 28 Dec 2026).
The window used to offer Levels spread, and it opened on "The same dollars
apart". On that choice a 15% gap was 15% of today's price at every rung, so a
$100 coin had rungs at $25 and $40, which are 60% apart. The choice is gone and
every grid placed from the window uses the percent.

- **A spread saved earlier is ignored** when the window opens.
- **Grids already placed keep their rungs**, dollars apart or not. The trade's
  details still say which one it has under Spacing.
- **An automation's Grid step still has Levels spread.** That step has no gap
  box. It takes a range and a number of rungs, and splits one by the other.
- **A placed grid with dollars apart** shows its gap as one step's share of
  rung 1's price, because its rungs have no single percent between them.

Where the rungs land, and what follows them:

- **Hanging off a click**, the click is rung 1, so the depth is one gap fewer
  than the rungs.
- **Around today's price**, the rungs straddle it. 12 rungs 15%
  apart on a $100 coin run from $43.23 up to $201.14, and the range's top is
  $231.31. The line reads "Around the price −56.77% / +131.31%", because equal
  percents reach further up than down.
- **The stop** sits one gap under the bottom rung (over the top rung on a
  selling grid). The Stop loss card has no percent box; a line reads "Sits
  past the range by −2%", the same percent as the gap. It is taken off the
  bottom rung's price, so under a $50 rung a 2% stop is $49. A stop may sit at
  most 50% past the range, so a wider gap gives a 50% stop and the line says
  so. The confirmed-base stop and Reverse on stop loss are still there.
- **End grid** sits one gap above the range and closes the grid when reached.
  One exception, and it is not a choice: when the range hangs below today's
  price, one gap above the top of the range would be below the price, and a
  grid with End grid below the price closes the moment it is placed. So End
  grid is measured from today's price instead, and the line says so: "Ends
  past today's price by +2%" rather than "Ends past the range by +2%". It is
  a tick box in Advanced settings, on by default. It shows a percent, never a
  price (Tyler, 3 Sep 2026: "it should be the same percentage"). End grid has
  no card and no percent box of its own any more.

## Dragging on the chart

**The DRAG GRID bar keeps the gap** (Tyler, 28 Dec 2026). Every rung moves by
the same percent, so a 16% gap is 16% wherever the grid is dropped. The range
gets taller in dollars as it goes up and shorter as it goes down. The grip on
a placed grid follows the same rule.

**Dragging one edge changes the gap, and the box says the new one.** UPPER
PRICE and LOWER PRICE still move that edge one for one. One gap cannot say
"the top moved and the bottom did not", so the range becomes a hand-set range
in plain prices and the card says "The range is where you dragged it". Take 5
rungs 2% apart under an $80 click and drag LOWER PRICE to $64. The box now
reads 4.98.

- **The box is read off the dragged prices**, rounded to two decimals. The
  range stays where it was dragged when the Rungs box or the Rungs card changes, so
  the box changes with them.
- **The stop and End grid use the gap in the box**, so they follow it.
- **The "Reaches below your click" line is hidden**, because a dragged range
  no longer hangs off the click.
- **Typing a gap takes the range back** to the click or today's price.

The stop and End grid lines can be dragged too: dragging one gives that line
its own distance, say a stop 5% under the range while the rungs stay 2% apart, and its readout
says so. Typing the gap again takes both lines back to the gap.

## Refusals

- A gap that is not a number above zero: "Type the gap between rungs as a
  percent above zero."
- A gap that reaches more than 99% below or 999% above, say 20 rungs 40%
  apart: "20 rungs 40% apart reach too far from the price. Use a smaller gap
  or fewer rungs."

## What is saved

The engine never sees the gap. A grid is saved with its depths, its stop
percent and its End grid percent exactly as before, all worked out from the
gap, so nothing that trades changed. The window also remembers the gap itself
so the next grid opens on it. Settings saved before the gap existed open on a
2% gap. The running grid's settings window still edits the count, the stop and
End grid as numbers of their own.

**On a running grid the gap holds when the count changes** (Tyler, 2 Jan 2027:
"keep the gap"). Take a grid buying at $80, $90, $100 and $110. Change Rungs
from 4 to 6 and the new buys go in at $70 and $60. The range grows, and the
rungs are never squeezed together. Rung 1 keeps its price.

- **Before saving**, the Range card says what the range becomes.
- **The Rungs card follows the same rule** when a row is added or removed.
- **A gap typed in the same save wins** over the one the grid had.
- **A count that does not fit is refused**: "15 rungs 10% apart reach too far
  from the price. Use a smaller gap or fewer rungs."
- **A stop dragged to a price stays at that price.** If the range grows past
  it, the Stop loss card says the rungs past the stop never trade.
