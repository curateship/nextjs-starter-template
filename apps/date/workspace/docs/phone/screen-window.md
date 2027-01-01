# The phone's screen window

**Screen window**, at the foot of an open phone under Phone and profile, shows the phone's live screen from anywhere.

- **A few pictures a second**, 540 pixels wide, kept in the web server's memory and never in the database. Promo's choice, kept.
- **The phone only sends while someone watches.** The window asks for the newest picture about three times a second. Closing it stops the phone at once, and ten seconds without an ask stops it anyway.
- **A click is a tap** at that spot on the phone. Back and Home press the phone's own buttons.
- **Taps are refused while a walk is working the phone**, so a hand never pulls the screen out from under it.
- **Behind sign-in.** Every ask checks the phone is the member's own.
- **A picture older than ten seconds** fades and says how old it is, until the next one comes. The phone sends its screen again also when nothing on it changed, so an old picture means it stopped. The age is counted by the server, so a slow connection to the browser never sets it off. When the server has no picture, as after a restart, the browser goes on counting from the last age it was given.
- **No picture after ten seconds** says why there may be none: the phone is away or asleep, or the app is not running.
