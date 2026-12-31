# The day each market was first seen

Trade writes down the first time it sees each market, in the table
`trade_market_first_seen`.

- **No screen shows the dates yet.** Discovery did, until it was removed on
  30 Dec 2026. They are kept for the New listings tracker, the task
  `workspace/tasks/Free tools/15-new-listings.md`, because a day that is not
  written down can never be filled in later.
- **When a date is written:** each time Trade asks an exchange for its market
  list, at most once a minute per exchange. A market it already knows keeps its
  first date, even when two reads land at the same moment.
- **What a date means:** first seen by Trade, never listed by the exchange. The
  markets that existed on the day the records began all carry that day.
- **When a date can't be saved,** the market list still loads and the server log
  says "First-seen dates could not be saved".

The code is `src/server/trade/market-first-seen.ts`, called from
`src/server/protocols/market-catalog.ts`.
