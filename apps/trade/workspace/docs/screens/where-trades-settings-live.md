# Where Trade's settings live

Trade's own settings are in the left ⋮ of the dashboard they belong to. The
Settings page has none of them.

## Tyler's rule

On 31 Dec 2026: "move settings from settings page into 3 panels dashboard 3 dot
dropdown where appropririate. I want as little settings in settings as possible
but prefferbly everything". On 1 Jan 2027 he picked that a rule opens "Inside
the ⋮ box". A new setting goes in the ⋮ of the dashboard it changes, never on the
Settings page.

On 1 Jan 2027: "Simple fields in the 3 dot dropdown does not need open its own
panel. Those are reserved for settings with a lot of options. Like changing name
and destination with a simple dropdown is enough."

## Where each one is

| Dashboard | Row in the left ⋮, Settings tab |
| --- | --- |
| Trade | Hide empty blocks, Minimum volume, Trading engine (admins), Drawings, Trading rules, and the Sounds and alerts toggle |
| Copy trade | The list, Rating, Style labels, Most money in all copies, Real-money copying, and Trade rules as a toggle. Listen to every coin is in the Listening tab |
| All three | Cover photo, Lock blocks |

- **The daily goal** is set from its own button in the top bar. It had a page in
  Settings too, which is gone.
- **Hide PnL** stays in the top-right menu, because it covers every dashboard.

## How they work

- **A simple setting changes on its own row.** On or Off, a pick from a few, or one
  thing to type drops in a small box from the row. What it does is behind the
  "i" on the row, never a paragraph.
- **A setting with many parts opens in the same box** under a back arrow: Trading
  engine, Drawings, Trading rules, The list, Rating, Style labels, a set of Trade rules
  and Cover photo. The back arrow and Escape go back one step.
- **Three or more rows that belong together fold** under a heading with an icon,
  such as Sounds and alerts.
- **Everything saves by itself**, including what was typed just before the box
  was closed. A number that can't be right is marked, says why and isn't sent.
- **An answer that can spend or stop money asks first**, in the same box. Neither
  answer has the keyboard when the question opens, so a stray Enter does nothing.
- **Some buttons open the ⋮ at the right place.** The cog on the Rules block and
  Edit rule on the chart's card open that rule. New rule on an empty Rules block
  drops the small box that asks for its name. A shut left panel opens first.

## The cover photo

Cover photo has "Use on every dashboard". It puts that picture on Trade, Bots and
Copy trade in one click. Changing one dashboard's cover later changes only that
one.

## Code

- `src/components/trade/setting-rows.tsx`: the rows that change in place:
  `OnOffRow`, `ChoiceRow`, `BoxRow`, and `FactRow` for one that only says something.
- `src/components/trade/notes/settings-rows.tsx`: Trade's rows.
- `src/components/copy-trade/copy-trade-settings.tsx`: Copy trade's rows,
  `trade-rules-settings.tsx`, its Trade rules, and `copy-trade-listening.tsx`, its
  Listening tab.
- `src/components/trade/notes/open-trade-settings.ts`: what a button can open the
  ⋮ on.
- `src/server/trade/dashboard-covers.ts`: one cover for the three dashboards.
