# Market scanner

The market scanner finds unusual trading volume and price movement. It is the
Scanner block on the exchange's page, the dashboard's left panel (the Admin 3
panel design, 7 Nov 2026, `dashboard-blocks.md`).

- **The scanner keeps running with its block folded.** The count beside the
  block's title is the matches found since the block was last open. An open
  block counts what it shows as seen, the same way the Alerts block counts
  fired alerts.
- **The matches already seen are kept in this browser**, beside the matches
  themselves, so a reload does not count the whole list as new. A market that
  is deleted and found again later counts as new.
- **On a phone** the Scanner block is on the Blocks pill, the same block.
- The cog and the broom sit in the block's heading row.
- The block's heading shows a radar icon beside "Scanner". It uses the workspace's
  standard dashboard heading font, height and spacing. Result rows use the same
  36px height, 12px side gutter and ticker font as other workspace market rows.
  Its right-hand cog opens account settings.
  Each change saves itself, which is the UI standard's rule for every settings surface (Tyler, 9 Oct 2026, about Pomoder's settings page: "it has to be auto save."). There is no Save changes button and no question about discarding edits: the window ends with one Done button, and Done or Escape saves anything typed a moment before. A tick or a dropdown saves at once and a typed number saves a moment after the typing stops. A number that is not valid yet stays in its box, marked red, with a line saying the range and the value the scanner keeps using until then; leaving the box puts the saved number back. A save the server refuses puts the last saved settings back in the window and says so. Older saved settings receive defaults for new fields.
  One exchange always stays ticked, as one direction does: the last ticked box is greyed and says "One exchange has to stay ticked. Tick another one first."
- Rows show ticker, time since qualifying, and signed candle price change.
  Gains use the chart's green; losses use its red. The percentage is captured at detection and remains unchanged. Zero is neutral and missing
  candle measurements show a dash. Panel rows and the cog have no hover tooltips. Screen-reader labels retain measurement details.
  Positive and negative percentages use the same soft colored background as other market-list change values.
- Selecting a market opens its exact exchange and market. Markets on the current
  exchange update the active chart. Another exchange opens its protocol dashboard.
- Saved folders remain in the chart header's folder menu and manager.

## Measurements

Volume uses the live history this browser keeps, shared with the Moving now
widget (`src/lib/trade/market-history.ts`). It holds five minutes for each of
at most 3,000 markets, about 6.2 MB, and a gap in the feed clears it. Estimated
dollars traded in the last minute are the increase in rolling daily volume. Usual minute volume is
the current daily volume divided by 1,440. Rolling totals can lose old trades,
so this estimate is not exact traded volume.

The selected timeframe controls the candle measurements and row price change.
Price change compares the forming candle's latest close with its opening price.
Range is high minus low. Average true range is the simple average of the last
N completed candles' true ranges, including gaps from the preceding close.
The forming candle never enters this baseline. Movement multiple is current
range divided by preceding average true range. Range and ATR also show as a
share of the latest price. Bollinger width uses 20 closes, a simple mean and
two population standard deviations on each side. The forming close is included.

Choose Price move, volume only, volatility only, or both volume and volatility.
The selected condition controls which fields are shown. Price move shows only its percentage, its direction and its rolling window, plus the shared enable and exchange controls. Volume and volatility settings remain saved and return when another condition is selected. The preset "Use 5% rise in
1 minute" chooses that rule while preserving volume and volatility settings.

**Price move watches the size of the move first and its direction second.**
Two tick boxes under it, "Price rises" and "Price falls", say which way counts.
Both ticked finds either. At 5% with only "Price falls" ticked, a market going
from $100 to $95 is found and one going to $105 is not. One box always stays
ticked, because a rule watching for neither direction finds nothing, so the
last ticked box is greyed out and says why. Settings saved before the
direction existed watch for a rise, which is all the rule ever did.

The price rule compares the latest fresh price with the price one or five minutes
earlier. This is a rolling window,
independent of candle boundaries, volume and ATR. It needs a full window of price
history before qualifying. Price move uses the existing exchange-wide figures
feed and opens no candle subscriptions, so the 20-market candle limit does not apply.

Matches are captured once per market and remain until manually deleted. Price
reversals, missing feeds, reconnects, changes to settings and pausing do not remove
them. The captured percentage and detection time explain the original match.
Volume results capture the preceding minute's price change; volatility results
capture the selected candle's change. New detections appear first.

Right-click a result and choose Delete. There is no inline trash button.
Keyboard users can focus the result and press Shift+F10 or the menu key.
Deleting removes only the scanner result and does not open its chart.

**Clear all empties the list.** A broom button sits in the panel's title row,
after the cog, and it appears only while there is something to clear. A broom
rather than a bin, because the bin on a single result's menu deletes that one
match and two bins would have said the same thing about different jobs.

**It clears at once, without asking.** Tyler asked for the confirmation window
to go on 29 Oct 2026: "remove the confirmation modal for the clear all matches
scanner icon". There is no undo. The scanner keeps watching, and a market comes
back only if it meets the conditions again. Every market it clears goes on the same dismissed list one-by-one
deletion uses, so the next pass does not put them all straight back.
The same ongoing
match is suppressed until fresh data shows the condition is no longer met. A later
qualifying event may then appear again. Missing data never counts as a reset.

Results and deletion state persist under the account ID in this browser's local
storage. Reloading or changing protocol dashboards retains results. Results do not
sync between browsers or devices. Storage failures produce a message rather than
claiming that results were saved. Scanner settings remain in account preferences.

## Coverage and lifetime

Volume scans all selected markets with an exchange-wide live feed, subject to
the account's minimum daily-volume restriction. Unsupported venues are marked
unavailable. KuCoin has no exchange-wide figures feed and cannot participate.

Candle measurements follow the 20 busiest supported markets across selected
exchanges, chosen when scanning starts. The panel and timeframe help disclose
this limit. Volume matches outside that group have unavailable candle details.
The scanner uses the shared protocol candle subscriptions. Initial history
requests run one at a time with two seconds between requests. The scanner
does not fetch older history or open a stream for every listed market.

Missing candles, gaps, zero ATR, invalid prices and updates older than 30 seconds
cannot qualify for volatility. Reconnects discard candle baselines and request
fresh history. A one-second evaluation checks for new matches. Stale data cannot create a new match; existing detections stay visible.
Disabling or leaving the dashboard releases scanner-owned watches and timers.
The scanner does not place orders or run as a background server service.

Settings occupy the account's `trade_prefs.market_scanner` column, added by
migration `0177_trade_market_scanner.sql`.

## Testing the dashboard

1. Open a protocol chart and find the Scanner block on the left page.
2. Open the cog with the mouse and keyboard. Change a threshold, click Done,
   then reload. The change should still be there with no Save click. Clear a
   number box and leave it: the saved number should come back.
3. Select a supported exchange and wait for volume history to warm up.
   Lower the volume multiple and dollar minimum to make matches easier to see.
4. Compare a row's details with its chosen candle timeframe. Follow a row and
   confirm the market and exchange. Watch elapsed time continue across updates.
5. Switch to volatility only, then both conditions. Only markets with current
   candle coverage can qualify. Higher thresholds affect new detections. Existing results should remain.
6. Right-click a result and choose Delete. The ongoing match should not immediately return.
7. Reload and confirm undeleted results remain. Disable scanning and confirm the paused message. Check narrow layouts,
   both themes, keyboard focus and the chart header's saved folders.

## Verification

The focused scanner, folder-menu and workspace checks passed when this was built. Scanner files pass lint. The app-wide type check reports errors
in unrelated order code and tests, with no scanner-file errors.

A Playwright run rendered the real components with controlled data. Keyboard
opening, saving and reopening settings, and selecting the exact market passed.
No page errors occurred. The modal measured 768px wide on a 1440px viewport and
390px wide on a 390px viewport, with no horizontal overflow in either theme.
Component tests additionally verify invalid values, a change saving itself,
Done saving what was just typed, a refused save putting the saved settings
back, the last ticked exchange, focus return, row signs and unavailable values.
That Playwright run was of the window while it still had Save changes; the
autosaving window has not been through a browser yet. The real sign-in attempt failed,
so the authenticated dashboard and live exchanges were not verified end to end.

The added price rule and retained-result behavior have focused tests for the 5%
boundary, negative moves, no candle requests, reload persistence, account isolation,
deleting an ongoing match and allowing a later new event. Component tests confirm
the preset preserves existing controls and deletion does not open the chart.
