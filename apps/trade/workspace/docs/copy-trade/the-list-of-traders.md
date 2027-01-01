# The list of traders

Copy trade ranks Hyperliquid wallets by a Rating out of 100. This says which
wallets are read, which are ranked, and what the figures can and can't tell you.
Every number below can be changed in The list, Rating and Style labels, in Copy
trade's left ⋮.

## Tyler's rules (30 Dec 2026 to 1 Jan 2027)

- **Source:** "Hyperliquid's file", read "Every hour".
- **First cut:** "Active, ahead since start".
- **The least a wallet needs:** "100 trades, 180 days old".
- **Must have made money:** "Yes, must have made money".
- **The whole account must be up too:** "2 is fine", to ranking only traders whose
  whole account is up.
- **Opens on:** "Last 90 days".
- **Read every night:** "Top 500 + ones you touch".
- **Vaults:** "Keep them, marked Vault".
- **The Rating:** "A new col called "Rating" this col calculates amounts of
  trades, win rate, account age and average win/loss and gives it a rating. So a
  trader with 20/20 win rate is not ranked higher than a 700/1000 win rate because
  the trade amounts is much greator".
- **What the Rating is for:** it decides "Who is in the top 500", with "Win rate
  and trades most", as "A number out of 100".
- **Smallest trade that counts:** "$100".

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

The best 500 by Rating are Winners.

## The Rating

Four parts, added up and rounded:

| Part | Points | Full marks at |
| --- | --- | --- |
| Win rate | 40 | 100 of 100 won |
| Trades | 30 | 1,000 finished in the period |
| Win against loss | 20 | the average win is 2 times the average loss |
| Account age | 10 | 730 days |

- **700 won of 1,000**, with wins as big as the losses, on a one-year-old account,
  is 28 + 30 + 10 + 5, a Rating of 73.
- **20 won of 20**, never a loss, on a one-year-old account, is 40 + 0.6 + 10 + 5, a
  Rating of 56.
- **No losing trade gives half marks** for win against loss, because there is
  nothing to measure the wins against. The table says "No losses" there, for a
  trader with only wins and break-even trades too.
- **The same Rating** goes to the higher win rate, then to more trades.
- **The four points have to make 100.** They are saved once they do, and the row
  says what they add up to until then.
- **It is never saved.** It is worked out as the list is read, so a new weight
  counts at once.
- **Every trader with a finished trade that counts has one**, ranked or not. The
  trader's Results show how many points each part gave.

## The smallest trade that counts

- **A trade under $100 is left out** of the win rate, the number of trades, the
  averages and the Rating. So a hundred $5 trades can't make a good trader.
- **A trade's size** is the most it was worth, which is the Size column of an opened
  trader's trades. Small trades stay in that list, in grey, with "Not counted, under
  $100".
- **It still counts in the money:** Made / lost, fees, the best and worst trade,
  Worst stretch and Months, and whether the trades made money in all. The style
  labels and warning signs look at every trade too.
- **The choices** are $0, 10, 25, 50, 100, 250, 500, 1,000, 2,500, 5,000 and 10,000.
  Each day of a record keeps its small trades apart for every one of them, so a
  new choice needs no wallet to be read again. The figures follow in the background.
- **Wallets read before 1 Jan 2027** have no sizes. Each is read from its start
  once. Until then all its trades count, and the header over the table says how
  many are left to read.
- **Days already saved are never changed or taken away by that.** Where Hyperliquid
  no longer gives an old day, its totals stay as they were.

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
- **Trades stocks** is 30 of 100 trades on a market that follows a stock or an
  index, such as Tesla or the S&P 500. It has a group of its own, so a trader can
  have it beside any other label. Which markets those are is asked from Hyperliquid
  once a day at most, and the last good answer is kept when it refuses.
- **Average win and Average loss** are in Results, and side by side in the table's
  Win / loss column: "$50 / $190" is $50 made on a winning trade and $190 lost on a
  losing one.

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
