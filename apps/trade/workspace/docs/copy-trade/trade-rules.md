# Trade rules: what a new copy starts with

Trade rules are a toggle in Copy trade's left ⋮, under Settings (Tyler, 1 Jan
2027: "I want an option to just copy when a trader buy and sell but my own sizing
rules. Like if a trader add more to position, my position stays the same. THere
should be a trade settings in the left 3 dot dropdown to set trade rules").

## Sets

- **Trade rules come in sets with names**, such as Careful or Stocks. A click on
  one opens it in the same box. Every change saves itself.
- **One set is for new copies.** Copy opens on it, and Try with practice money
  uses it. It can't be deleted until another set is used for new copies.
- **New set** starts as a copy of one you pick, so nothing is filled in twice.
- **A copy takes the values.** Changing or deleting a set changes no copy that is
  already running (Tyler: "New copies only"). A copy's own choices change in its
  Change settings.
- **The Copy form has Rules on top.** Picking another set fills the form in
  again, and asks first when something was already typed. The wallet stays.
- **Sets belong to the account**, like trader folders. An account's first set, My
  rules, is made from five of the six numbers New copies start with held until 1 Jan
  2027. The sixth is Most money in all copies, below.
- **A coin is checked by name once it is typed**, and saved the way Hyperliquid
  writes it. A mistyped one is refused and named.

`src/lib/copy-trade/rule-sets.ts` says what a set holds, and
`src/server/trade/copy-trade/rule-sets.ts` keeps them in `trade_copy_rule_sets`.

## What is in a set

| Choice | What it does | A new account starts with |
| --- | --- | --- |
| Size of each trade | Dollars, or a percent of what your wallet is worth at that moment, open trades included | $200 |
| When the trader adds | Stay the same buys once, as the trader opens. Buy again puts the same size in on every add | Stay the same |
| When the trader sells part | Sell the same share, or Keep all until they are out | Sell the same share |
| Most in copied positions at once | In dollars, for one copy. Its results are a percent of it | $1,000 |
| Which trades | Longs, shorts or both, the smallest trade to copy, and the coins to copy or leave out | Everything |
| Bell for practice trades | The bell rings when a practice copy buys or sells. A real wallet always rings, so the Copy form shows this for a practice wallet only | Off |
| Limits | Most trades a day, top leverage, how far the price may move, when to pause, and Still sell while paused (`copying.md`) | No limit on trades, 5x, $1 in every $100, no loss limit, does not sell while paused |

**Most money in all copies** is a row of its own in the ⋮ and no part of a set,
because every running copy counts against it.

**A percent goes by the worth Trade shows for the wallet.** A Hyperliquid account can
keep its money apart for each group of markets. On one of those Trade counts the main
market's money alone, so a percent buys less than you might expect, never more.

## Your own size, worked through

The trader opens 100 coins and your copy buys $200. The trader adds 100 more, and
yours stays at $200. The trader sells 100 of their 200, and your copy sells half,
$100.

- **An add the copy ignores is still remembered.** Without it, the sale above
  would read as all of 100 coins and not as half of 200.
- **An ignored add is not a skipped trade.** It is your rule at work, so nothing
  is written under Skipped.
- **A copy waiting for the smallest trade** still opens on the add that reaches
  it. That is its first buy.
- **Keep all until they are out** also holds when a copy catches up after a pause
  or a dropped line. A part sale the copy already owed is dropped when you switch
  to it.
- **A percent that comes to less than Hyperliquid's smallest order** is skipped,
  and the reason names both amounts. So is one whose wallet could not be read.
- **Copies that were running before 1 Jan 2027** keep buying on every add until
  you change them.
