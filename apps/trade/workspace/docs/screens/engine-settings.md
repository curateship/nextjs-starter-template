# Engine settings and health notices

## Trading engine settings

Trading engine, in Trade's left ⋮, is for admins. Three rows come first: Status,
Engine and Trading. Under them are three toggles drawn as the ⋮'s own: Safety, Orders
and Details. Restart is at the foot.

It was a page of cards, a badge and a red box until 1 Jan 2027, when Tyler asked:
"Revamp the ui", "The toggle should look like the standard", "This needs better
placement" of the badge and the red box, and "All these should be in tooltips" of the
paragraphs.

- **Status** is one coloured dot and a word. Green is running, grey is waiting or
  switched off, orange is paused, and red is not running. While the engine runs with
  something wrong, the dot is orange and the row says "needs a look".
- **A click on Status** says what the state means, such as "No rung will buy and no
  stop will fire until the engine starts". It names any price feed that is not live,
  and shows the last error with Dismiss.
- **Engine and Trading** are On or Off, picked on the row. With the engine off,
  Trading says Off and can't be changed.
- **Safety** has Real money and Liquidation warning
  (`../wallets/liquidation-warning.md`). When the server has locked real money off,
  the row says "Locked off" and offers no answer.
- **Orders** has how a plain order waits, and the margin of each Aster wallet. With
  more than one wallet, each row names its own.
- **Details** has what the engine is doing, since when, on which build, and each
  exchange's prices. "Not reported" means no feed has reported yet.

Each explanation is behind the "i" on its row.

The box arrives with the engine, liquidation warning, Aster margin and plain order
style already read. Aster then checks its saved margin against the exchange. The
engine's state is read again every five seconds while the box is open.

Dismiss hides one occurrence of an error while the box is open. A later failure with
the same words shows again. The engine sends the error's time with its heartbeat, and
refreshing the heartbeat does not change that time. A stuck wallet or coin hunt uses
the start of that unfinished work, so one ongoing delay does not come back on every
refresh. The engine's start time tells errors apart across restarts.

Three answers ask "are you sure" first, because one slip of the mouse would
otherwise stop live trading or start spending real money: Engine off, Trading off and
Real money on. The question says what will happen. With the engine off or trading
paused, running grids and ladders place no orders and price alerts do not fire.
Stops drawn as lines on the chart still close their positions. Cancel and Escape
leave everything as it was. Engine on, Trading on and Real money off ask nothing.
Restart always asks first.

## The two logs are Overview widgets

Tyler, 1 Jan 2027, of Last 30 days and Errors: "Convert these 2 log into widgets".
They are **Engine downtime** and **Engine errors** on Trade's Overview.

- **Only an admin is offered them,** and the server answers only an admin.
- **They start off Overview.** Nobody's saved layout was changed. Add one from the
  Widgets tab of Trade's left ⋮.
- **Each reads for itself,** as it opens and once a minute while the browser tab is in
  view. They are not in Overview's own read, which runs every 15 seconds.

## Engine errors

Engine errors is a history of what the engine got wrong, newest first. Status in the
Trading engine box says how the engine stands now and carries one error, the last
one, because that is the only one the heartbeat can hold. That was never enough. Two failures at 3am and one at 4am left the screen showing the 4am one
alone, and a fault that repeated every hour looked like one bad moment.

Every place in the engine that used to print an error to the container log now
writes the same words down with a time. The printed line is unchanged; the log
still has everything it always had. What is new is that the words survive a
deploy and can be read from the app.

Each row says when, where and what happened.

- **When** is the last time that line was seen, to the second. Several
  different failures inside one second is what a bad moment looks like, and
  three rows all reading 10:57 AM would leave no way to tell which came first.
- **Where** is the part of the engine that reported it, named after its file:
  `ladder-worker`, `live-fills`, `live-smart-orders`, `candles`, and so on.
- **What happened** is the sentence that was printed, two lines of it. A click on the
  row shows the rest. A warning is marked
  "Warning" in words rather than by its colour.

Repeats fold. The same sentence from the same place, inside one minute,
becomes one row with a count and the time it started, so an outage that fires
once a second leaves sixty readable rows an hour instead of one row whose
count nobody can place in time. Writes go through a queue one at a time,
because four sites failing in the same instant used to leave four identical
rows: each of them looked the table up before any of them had inserted
anything.

On a phone the table slides sideways inside its own widget, and the page stays as
wide as the screen.

The last 500 rows are kept. The oldest go on the insert that passes the mark,
so the table cannot grow forever on a night nobody is watching. The words go
through the same scrubber the live journal uses, so nothing key-shaped is ever
stored, and each message stops at 300 characters. An empty table says "No
errors recorded. The last 500 are kept."

Reading the history is the whole feature: there is no alert, no bell notice and no
push behind it.

Recording an error never becomes one. A write that fails is swallowed, because
the line has already been printed by then, and a database that has gone away
must not turn one failed pass into two. During an outage the queue stops
accepting after fifty are waiting, for the same reason.

## Engine downtime

Engine downtime keeps a history of detected downtime after the engine recovers, for
the last 30 days.

- **Rows:** Each outage shows when it went down, when it came back and how long it was down, in minutes, hours or days. The newest start appears first.
- **Ongoing outages:** An open outage says "Still down" and shows its length when it was last read.
- **Total:** The line under the table adds only the downtime inside the last 30 days.
- **Long outages:** A row shows its full duration even when its start falls before the 30-day window.
- **Empty history:** "No outages recorded" means there are no saved records for that window. History cannot reconstruct earlier outages.
- **Recovery:** A later heartbeat closes the outage. A new engine instance closes the outage at its recorded start time.
- **Intentional shutdown:** Switching the engine off saves the outage end in the same transaction. Later pause, restart or scan requests cannot change that end. No all-clear notice is added.
- **Quick switch cycle:** Turning the engine off and on between checks keeps the original switch-off time. An outage left by an older switch implementation closes at the new enable time.
- **Storage:** Migration `0170_trade_engine_outage_history.sql` adds the history table and copies any currently announced outage.
- **Retention:** The existing daily cache sweep removes outages that ended more than 90 days ago. Open outages remain available for recovery.
- **Notices:** History is saved even without active administrators. The 45-second threshold and existing bell notices are unchanged.

## Engine health notices

Engine health goes through the notification tray that the rest of the app
already uses. The notice is about the app failing to work. It is not a price
alert, a chart-line alert, or an order alert. Those alerts remain out of scope.

The app's background pass checks the trading engine every 15 seconds. The engine
writes its own heartbeat every 5 seconds. A heartbeat older than 45 seconds,
which is three checks by the app worker, counts as an outage only while the
Ladders switch is on. Switching Ladders off on purpose clears the outage memory
and sends nothing. The same is true when Ladders goes off and back on between
two checks: the old outage is cleared, and only a later missed heartbeat can
start a new one.

Switching Ladders back on starts a new 45-second window. A heartbeat left from
before the switch cannot cause an immediate outage notice. Pausing the engine
does not reset the health clock because a pause and a restart are different.

The 45-second line comes from the engine copies retained from 20 to 22 August 2026. Eleven measured restarts took between 7.475 and 12.318 seconds. A normal
replacement is therefore back well before the app calls it an outage. Since the
monitor checks every 15 seconds, the notice arrives 45 to 60 seconds after the
last heartbeat.

The outage notice reads:

> The trading engine stopped at 3:12 AM EDT
>
> Watched orders and ladder rungs will not fire until it is running again.

The time uses Toronto's current EST or EDT name. Later checks stay quiet. When
the heartbeat returns, one all clear reads:

> The trading engine came back at 3:15 AM EDT
>
> It was unavailable for 3 minutes 12 seconds. Watched orders and ladder rungs
> are working again.

The outage start is the last heartbeat. The return is the first heartbeat that
the monitor sees after the outage. The app keeps one outage row while the engine
is down, then deletes that current-status row after writing the all clear. The
separate outage history keeps its start and end. A later outage can
therefore make its own pair without one outage producing a message every 15
seconds.

The tray uses its existing announcement-shaped message to carry these words.
The app turns its banner off, so the health message only appears in the tray and
notification list. The matching record remains in Announcements history because
the shell keeps an announcement's words there.
