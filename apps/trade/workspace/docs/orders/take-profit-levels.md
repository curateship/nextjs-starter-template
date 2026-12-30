# Exit targets

A live or practice position can hold up to three Exit targets. Each row
sets the exact price and dollar amount sold there. The sizes together may cover
all or part of the position, but never more than the position holds.

The Stop and exit dropdown, beside its button on the position row, names its rows Exit 1 to Exit 3. It shows the profit
banked by each row and the running dollar coverage at the entry price. The chart draws one green line per target.
Each line names its sale value and profit. Dragging or removing one line changes
only that target and keeps the others.

The chart's Take profit shortcut stays in the price menu until all three target
places are used. A second or third use adds a target without replacing the
earlier ones. When the first target covered the whole position, adding another
target gives the chosen slice to the new price and leaves the rest at the first
price.

The percentage buttons use only the position not already assigned to an earlier
target. If the first target has 50% of the position, 100% on the second target
means the other 50%, not the original whole position.

A lone target may have no fixed size. That keeps the old whole-position
behaviour for quick orders and positions saved before this change. Two or three
targets always carry fixed coin sizes, even though the window asks for dollars.
The app keeps the old single-target fields filled from the first target during
the compatibility release.

## When the exchange is holding more than three

The three-exit rule is about what you may ask for, not about what the exchange
happens to be holding. A venue will hand back more than three: brackets
attached to an entry order arrive as their own legs, and a replace that fails
to cancel the old legs leaves them standing.

The chart draws what the exchange holds, so every drag and every x on a line
sends the whole set back. While the three-exit rule was checked against that
set, a position carrying more than three exits could not be dragged, added to
or trimmed by anything on the screen. The request was turned down before the
app ran, so nothing reached the Journal and the only words on screen were
"That did not go through. Try it again."

**A request is let through when it asks for no more than the exchange is
already holding.** It cannot make the position less safe than the exchange has
already made it, and it is the only way back. Three rules step aside for it:
the count, the one that wants a size on every exit when there is more than one,
and the one that refuses exits adding up to more coins than are held. Adding to
the pile is still refused, and a position whose exits already fit is judged
exactly as before.

Measured on the real account on 1 Oct 2026: a LIT position on Lighter holding
112.96 coins carried six take-profit legs, four of them copies at $4.3582,
selling 410 coins between them. Why six legs, and the socket that caused it:
see "A position's legs were read short" in `../protocols/lighter.md`.

Stop and exit lists every leg the exchange holds, one row each, so
deleting the stray rows and saving clears them in one go.

## Replacing live targets

The app creates the new stop and targets before cancelling the old protection.
A target move therefore cannot leave the position unprotected while the
exchange answers. If part of the new list fails, the old list stays on the
exchange and the refusal names any new protection orders that also went on.
If the new list succeeds but an old order cannot be cancelled, the refusal says
that both sets may be live.

Every target uses a fixed-size reduce-only order. Hyperliquid uses independent
`na` orders, and Aster always receives a quantity. [Phemex documents a limit of
20 conditional orders per trading
pair](https://phemex.com/help-center/summary-of-failed-orders-in-phemex-futures).
[KuCoin accepts up to 50 stop orders in one batch](https://www.kucoin.com/docs-new/rest/futures-trading/orders/batch-add-orders).
The largest replacement overlap here is eight orders, three old targets plus
an old stop and the same four new orders.

Each wallet read collects all take-profit orders for the position, sorts them
by price and removes their exchange copies from the plain open-orders list.
The first sorted target also fills the old single-target fields during the
compatibility release.

## Practice fills

Practice trading checks every target when a price update arrives. A crossed
target sells only its stated size and disappears. The remaining targets and
the stop stay attached to the unsold position. A price jump through two levels
fills both levels in order before saving the remaining position.

## Checks before real money

First open a $1,200 practice position at $100. Split its 12 coins into three
four-coin targets. Because the window asks for the dollars sold at the target
price, enter $440 at $110, $480 at $120 and $540 at $135. Add a stop below
$100, then move the practice price past $120. The first two targets should
appear as four-coin fills in the Journal. Four coins should remain with the
$135 target and the original stop.

For a small real Hyperliquid position, add three targets and a stop. Compare
the app with Hyperliquid's open orders. Both should show three fixed-size
reduce-only take-profit orders and one whole-position stop. Remove or move one
target from its chart line, then check that the other two stay unchanged.

## Exits at a loss

An open position can have an Exit target below its entry on a long, or above
its entry on a short. Break-even exits are also accepted. Targets still need
positive prices and valid sizes, and cannot sell more coins than the position
holds. Stop validation is unchanged.

The chart menu offers Exit on either side of entry. The chart window and
stop-and-target form show "This exit will be at a loss." without blocking Save.
The chart window displays a projected loss in red. Chart lines, menus, forms,
and recipe controls use "Exit" instead of "Take profit".

An Exit keeps the same execution direction. A long target fills when price
reaches or exceeds the target; a short target fills when price reaches or
falls below it. A target already crossed can execute immediately. The entry
price does not determine whether the target can be set on an open position.

For example, one coin bought at $100 can wait at $95 while the market is at
$90. A recovery to $95 closes the coin and records a $5 loss before fees.
The reverse applies to a short entered at $100 with an Exit at $105.

Lighter uses its reported order type to keep loss-taking targets in the Exit
list after a wallet refresh. Its [official order model](https://github.com/elliottech/lighter-python/blob/main/lighter/models/order.py)
names take-profit and stop-loss order types separately.

Focused tests cover the form, the chart menu, long and short practice fills,
the live request sent to the mocked exchange, and Lighter target readback.
Live exchange execution still needs verification against a real order.
