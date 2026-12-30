# The daily goal

How much this account is trying to make in a day, and the button in the top
right of every page that says how today is going against it.

Tyler, 11 September 2026: "I want to make .1 percent per day of my total
wallets." So the target is written as a percent of what the wallets are worth
rather than as a number typed again every time the account grows.

## Setting it

From its own button in the header, or in Settings → Goals. One switch, one
choice, one number, and both places always show the same goal, because both
read one copy (`use-goal.ts`). It saves itself half a second after the last
change (Tyler, 30 Dec 2026).

- **A percent of all my wallets.** 0.1 means a tenth of one percent. Wallets
  worth $25,000 make today's target $25.
- **A fixed amount of money.** The same target every day, whatever the wallets
  are worth.

Under the number is what the goal means in dollars today, so nobody works a
percent of their own wallets out in their head. The goal is saved per person,
in that person's own trading preferences, and it changes nothing for anybody
else in the workspace.

**The goal never stops an order.** It is a figure to look at, in the same
family as the trading overview's Made or lost. The engine does not read it.

## The button

The header reads `$5/$25`: money made today over today's target, both in whole
dollars, at every screen width. The target icon beside it and the button's
spoken name say what the two figures are, so the word Goal is not worth the
room it took.

- **Positive dollars are green before the target is met**, using the colour
  in `reading-the-figures.md`. A displayed loss is red. A displayed $0 is neutral.
  For example, $8/$24 is green. Missing figures stay neutral.
- **A figure that never arrived is a dash.** Dashes mean no figure has landed
  yet, which is the first read on a fresh page and nothing else.
- **A read that fails keeps the figures it last had** (Tyler, 29 Sep 2026). The
  button used to blank both figures to dashes the moment one read did not
  answer, so it flickered empty every few minutes on a slow exchange. The
  figures now stay put and the panel behind the button says the read failed and
  offers Try again, so their age is never hidden.
- **The member and admin headers always show the goal control.** Before the
  first answer it says "Set goal" while loading. When the goal is switched off,
  opening it shows the switch, percent or dollars, and the amount. The wallets
  are asked what they are worth then, and not before.
- Its place in the row is set in Settings → Top right menu, where it can be
  dragged or hidden like any other button.

With a goal set, clicking it opens a dropdown holding today's target and where it came from, money
made today, what is still to go, what the open positions are up or down, and
any exchange that did not answer. What the open positions are up or down wears
the same green and red as every other figure of money. Under the figures, the
goal's settings are a card that folds. It starts open when there was no goal, so
it does not shut while the goal is being set.

## What counts as money made

**Money banked today.** It is the same fills, priced the same way, that the
month grid buckets and the PnL Graph adds up, so today's cell on
that grid and this figure are one number.

A day runs midnight to midnight in Toronto, the clock the whole app already
keeps.

**What the open positions are up or down is reported beside it, never inside
it.** A position opened last week would otherwise count its whole life as
today's work, and a good day would appear the moment an old trade moved.

**A wallet that did not answer is left out and its exchange is named** in the
panel. A total missing one account is not a smaller total, it is a wrong one.
Only live mainnet wallets count; a practice wallet is pretend money.

A fill the exchange has not priced yet is counted as unpriced and named in the
panel, never as zero, which is the overview's own rule.

## What the exchanges are asked, and how often

The button asks every 15 seconds while the tab is being looked at, and asks
nothing at all while it is not.

- **Money made today is a plain database read** of today's fills alone, and it
  is live at every ask.
- **What the wallets are worth is held for a minute** and reused. Every live
  wallet costs three requests to its exchange on every sweep, the exchange
  counts them all together, and being rationed is what makes a wallet answer
  with nothing. A target a minute stale is a target nobody can see move.
- Saving the goal drops the held sweep, so a goal just switched on gets its
  target at once rather than a minute later.

## Where it lives

The goal is one `goal` column on `trade_prefs`, added by migration 0176, read
through `readGoal` so an unreadable value reads as the goal switched off. A row
written by an older build is read field by field: one impossible number falls
back to its default and the rest of the goal stands.

The button is app-owned and reaches the header through the shell's
`header.rightActions` option, which is documented once for every app in the
repo's `docs/shell/shell-and-apps.md`.
