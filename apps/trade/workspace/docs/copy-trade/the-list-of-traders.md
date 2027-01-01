# The list of traders

Copy trade ranks Hyperliquid wallets by win rate. This says which wallets are
read, which are ranked, and what the figures can and can't tell you. Every
number below that has a box in Settings, Copy trade can be changed there.

## Tyler's rules (30 and 31 Dec 2026)

- **Source:** "Hyperliquid's file", read "Every hour".
- **First cut:** "Active, ahead since start".
- **The least a wallet needs:** "100 trades, 180 days old".
- **Must have made money:** "Yes, must have made money".
- **The whole account must be up too:** "2 is fine", to ranking only traders whose
  whole account is up.
- **Opens on:** "Last 90 days".
- **Read every night:** "Top 500 + ones you touch".
- **Vaults:** "Keep them, marked Vault".

## Hyperliquid's file

- **It is the file behind Hyperliquid's own leaderboard page**, about 49,000
  wallets. It is not in Hyperliquid's documents, so it can change or go.
- **A read that fails changes nothing.** The last list stays and the header says
  how old it is, in amber past three hours. A file with fewer than half of the
  last one's wallets marks nobody as gone.
- **It has no win rate, trade count, trade size or account age.** Those come from
  reading each wallet.
- **It adds linked wallets together.** Wallet `0x7839…9916` shows $14.9 million
  there and holds $0.86 million itself. The rest is in 80 wallets linked to it.
  So Trade counts linked wallets together too, up to ten of them.

## Who is read

- **The first cut:** in the file, traded this month, $10,000 or more, and made
  money since the account began. About 6,750 wallets pass.
- **The cheap question goes first.** A wallet under 180 days old is left there,
  before its trades are read.
- **A wallet nobody touched** is read back only as far as ranking needs. Opening,
  following, copying or adding one reads everything Hyperliquid has and keeps
  its trades one by one. How far is enough is judged from ordinary orders alone,
  so a wallet that trades mostly by TWAP can show fewer trades until somebody
  opens it.
- **After the first read** a wallet is read again only when the file shows it
  traded, at most once a day. The ones in the table and the ones you touched are
  read every night.
- **On a Mac** the first read stops at 50 wallets. `TRADE_TRADER_READ_LIMIT`
  changes that.

## Who is ranked

All of these, for the period picked:

- 100 finished trades on record, and an account 180 days old.
- 20 finished trades inside the period. All has no such number.
- A record that covers the period. All needs 90 days.
- $10,000 or more in the account.
- The trades that finished in the period made money in total.
- The whole account made money in the period, trades still open included. It is
  the number in the Made column.

The same win rate goes to the wallet with more trades.

## What a trade is

- **From holding nothing to holding nothing again**, however often it was added
  to. It won when it made money after fees. It counts on the day it closed.
- **Spot trades are left out**, because buying a coin outright has no close.
- **Both of Hyperliquid's lists are read.** It keeps the pieces of a TWAP, an
  order split up over minutes or hours, apart from a wallet's ordinary trades
  and says nothing about it. Before Trade read both, one wallet that had lost
  $1,566 showed $6,400 made. 4 of 14 ranked wallets had used one in 90 days.
- **A trade with a hole in it is left out**, when Hyperliquid's answer skips a
  piece and what was held before no longer matches.
- **A trade from the last minute waits for the next read.** The two lists are
  asked at different moments, and this keeps one from running ahead of the other.
- **The record starts where both lists do.** Hyperliquid keeps the 10,000 newest
  ordinary trades. A wallet with more TWAP pieces than eight pages hold starts at
  its newest 2,000 of them.
- **A trade counts whole on the day it closes.** Money banked before the period
  by a trade that closed inside it is counted too. One wallet showed $60,866 for
  90 days of which two older trades had banked $35,133 before them.

**A win rate can't see a loss nobody closed.** Only finished trades count in it,
so a wallet that closes its winners and holds on to its losers looks good. That
is why the whole account has to be up as well. One wallet won 87 of 100 trades
while its account was down 32% over the same 90 days.

## Percent and style

- **Made** for 30 days and All is Hyperliquid's own, from the file. It is dollars
  made over the most the owner ever had put in. Trade works out 90 days with the
  same sum, from the account's history. Money moved in or out can bend it.
- **Worst stretch** is the account's biggest fall from a high to the low after it.
- **Style labels** look at the last 90 days whichever period shows. Holds for
  minutes is a typical trade under 1 hour, and Holds for days over 24. Mostly
  long or short is 70 of 100 trades on one side. 2 to 5 coins comes before Many
  coins.

## Warning signs

Each is something counted, with its numbers in the sentence:

- One trade made more than half of the money.
- Bought more while down 1% or more, in 30 of 100 trades.
- The biggest loss is larger than 10 average wins.
- 80 of every $100 made came from one coin.
- The account is under 180 days old. Only an added wallet can show it.
- No trade in 14 days.
- An open position within 10% of being closed by force, or using 20x or more.

## What reading costs

Hyperliquid allows 1,200 a minute for the whole server, shared with real orders.
Copy trade takes at most 300 of them, and the background 240 of those, so
somebody opening a trader always has room. After a refusal everything stops for
a minute, then two, up to sixteen.

Measured on 31 Dec 2026:

- **One full page of 2,000 trades** costs about 110, and an empty answer 20.
- **One wallet** took 473 on average over 86 wallets nobody had picked. Half of
  them took 261 or less, and the dearest 4,333.
- **TWAPs** add at least 20 a wallet. One wallet had 7,879 TWAP pieces, which is
  about 470.
- **The first full read** of about 6,750 wallets takes about 9 days at 240 a
  minute. The table fills up while it runs.
