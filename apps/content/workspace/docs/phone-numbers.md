# Phone numbers for texted codes

When a network asks a throwaway account for a phone number, Content buys one
from a number service, shows the code that is texted to it, and keeps the
number on the account the way it keeps the account's email. A number is one
more link between accounts, like a phone, a SIM, a proxy, a browser profile and
an email, so a ban on one account follows its number.

Tyler, 14 Dec 2026, of another app's SMS OTP box: "Is there such a service out
there like this?", then "whats best?". The task is
`workspace/tasks/Numbers/01-texted-code-numbers.md`.

## Tyler's answers, 14 Dec 2026

- **Where the box shows:** "Both": in the New account form and on the
  account's right panel.
- **Paying:** "TextVerified balance". Content holds no money. It shows each
  service's balance with a Top up link.
- **Number kind:** "Pick in the box". One-time is picked to begin with; Rent is
  the other choice.
- **A number banned on an app:** "Refuse for that app".
- **Apps:** "Instagram / Threads, TikTok, YouTube / Google, Reddit".
- **Country:** "Always the proxy's".
- **No code comes:** "Only when I press Cancel". Nothing is cancelled for you.
- **A rental when its account is retired:** "Stop renewing".
- **Outside the US:** "SMSPool for other countries".
- **The list of numbers:** "Numbers in Anti Detect".
- **When a code comes:** "In the box, with Copy", "Bell notice" and "Typed in
  for you": all three.
- **Low balance:** "Under $5".

## Which accounts get a number

A throwaway on a browser profile, or on a phone that goes out over Wi-Fi.
Instagram, Threads and TikTok run on phones only, so their throwaways sit on
Wi-Fi phones and get the box there.

Never an important account, and never an account on a phone with its own SIM:
those get their codes on the phone itself. Only the networks numbers are bought
for show the box: Reddit, Instagram, Threads, TikTok and YouTube. A YouTube
account buys a Google number.

An account that already has a number always shows its box, retired or not, so
the number can still be read. Content refuses a new number for a retired
account, and says so.

A Gmail or Outlook sign-up shows the box too, under Phone number in the strip
over the profile's browser ([Making an email](account-emails.md#making-an-email)).
The app is Gmail or Outlook, the country is the profile's proxy's, and buying
works the same way. The code is not typed by itself there: Google's and
Microsoft's forms are filled in by the person, so it waits in the box and the
bell until you click Type the code. The number becomes the email's Recovery
phone. No number for either has been bought yet, so whether the services sell
them is not proved.

## The two services

- **TextVerified** sells United States numbers. It signs in with an API key
  and the email the TextVerified account uses, both in the ⋮ of Anti Detect, under Numbers.
- **SMSPool** sells every other country's numbers. It needs only its API key.

The country is the proxy's: the browser profile's proxy, or the Wi-Fi phone's.
Its last test says the country it comes out in, and the country typed on the
proxy is used when it was never tested. An account with no proxy gets no
number until it has one: "Pick a proxy for it first. The number comes from the
proxy's country."

Every purchase is capped at the price the box showed, and the server asks the
price again first: if it went up, nothing is bought and the box says the new
price.

Pressing again never buys twice:

- **A purchase key.** The box makes one key for each price it shows and keeps
  it until that purchase succeeds. A press repeated after a request failed on
  its way back sends the same key, and the service answers with the same order.
- **One order, saved once.** Content saves an order it already has once, and
  counts its cost once.
- **A live number is the answer.** An account whose number is still live gets
  that number back, and nothing is bought.

Keys are kept scrambled with the server's key. The ⋮ of Anti Detect, under Numbers, shows a
saved key's last four characters, and the whole key only while its eye is
pressed (Part 2: "shown after pressing the eye").

The ⋮ of Anti Detect, under Numbers, has three groups: TextVerified, SMSPool and Balances.
TextVerified's holds its key and, under it, the Email its account uses,
which TextVerified signs in with beside the key. The Email had a card of its
own, "TextVerified username", until 18 Dec 2026 (Polish/15 Part 22); it is
still stored as the service's username. Testing the key with no Email says
to type it "in the Email box under the key."

## The box

Before buying, the box shows:

- the service's balance, with Top up;
- the app, with the account's own network first;
- One-time or Rent, under the app, so both fit the narrow right panel;
- the country, "United States, from this account's proxy";
- the button with the price: "Get a number · $0.65", or "Rent · $X a month".

When Content cannot buy, the box says why in place of the button: no key yet
(with a link to the ⋮ of Anti Detect, under Numbers), no proxy, a SIM phone, an important account.
When no pick of app or kind would change that answer, the box shows the
sentence alone, without the two dropdowns. Until the first price or refusal
comes, the box shows only "Reading the price", so nothing appears that the
answer then takes away.

A price that could not be read is not a no, so it gets **Try again** under
its sentence: "That did not work. Try again in a moment." when nothing said
why, and the service's own words when it faltered (it would not sign in,
asked Content to slow down, or sent an answer that can't be read). A click
asks for the same app and kind again, and the price and the button come back.
A real refusal, such as no key yet, keeps its sentence and its link and has
no Try again, since asking again changes nothing. Until 22 Dec 2026 a failed
read had no button, and only a change of dropdown asked again (Polish/18
Part 9). Which failure is which is decided in one place, `numbersFailure` in
`src/lib/phone-numbers/failure.ts`, and Try again never changes the purchase
key, so a buy repeated after it is still the same order.

After buying, it shows the number with Copy and "Waiting for the code", with
Cancel. Cancelling before a code comes puts the money back. When the service
does not confirm that, a red message says "TextVerified did not say the money
went back. Check its balance.", and the box keeps the sentence under State
until it is shut. While the box is
open it asks the service every 5 seconds, or every 20 for a rental. The upkeep
asks as well, so closing the box loses nothing. When the code comes it shows
large, with Copy, when it came, and where it was sent to be typed.

A number that could not be read is never taken for no number: the box says "Its
number could not be read." with Try again, and offers nothing for sale.

An account keeps the number it signed up with (Part 1): once a code came to it,
the box offers no other, and the server refuses one, "This account signed up
with +1 415 555 0123, so it keeps that number." That way a later ban copies the
number the network saw. A number that was cancelled or ran out with no code
offers Get a new number below it.

A number bought in the New account form waits until Add account, then goes
onto the new account. Closing the form without adding leaves the number in
Numbers, never cancelled. The form counts a bought number as unsaved work,
so closing it asks first.

## When a code comes

The server's upkeep, on the ticker as `promo-numbers`, asks about each one-time
number still waiting about every 10 seconds, and each live rental about once a
minute. A text with a code the number has not handled yet:

- is kept on the number, so the box shows it;
- rings the bell: "Code for u/name on Reddit: 482913", one notice per text,
  opening the account;
- is sent to be typed. For an account in a browser profile, a `texted_code`
  job types it into the tab of that browser that is asking for a code. For an
  account on a Wi-Fi phone, it is typed on the phone's screen, but only while
  a person has the screen open with control on.

A code is typed only while it is under ten minutes old, and only into a page
whose words say it is waiting for a code and that has a code field. Nothing
else on the page is pressed but Enter. When no page asks, the job fails with
words saying to type it by hand from the box. The routine is
`browser/enter_texted_code` in `docker/browser/routines/browser.py`, so the
browser image has to be rebuilt before a browser can type one.

The code is claimed in one write to the number's row, so the box and the
upkeep reading the same text at the same moment never ring or type it twice.

A one-time number reads "Code came" once its code is in. A rental keeps taking
texts until its month ends.

## Bans

A ban copies the account's number and its digits when it is recorded, as it
copies the email, so a number bought again later still carries the ban.

- **Refused for that app.** A new account of an app banned on the number is
  refused it: "This number was used by a banned Reddit account. Get a new
  number for this Reddit account." Another app takes it.
- **A number handed out again.** Services recycle numbers. When a purchase
  returns a number that is refused for this account, Content gives it straight
  back. A one-time one is cancelled for the money back. A rented one is told
  not to renew, and the words say to ask the service for a refund of the month.
  Either way nothing is put on the account. A number already saved is updated
  in place, one row per number, with its apps and its cost added up.
- **Neighbours.** For 2 days after a ban, every other account on the same
  number goes at half pace: "Half pace: an account on the same phone number
  was banned".
- **Kept apart.** One number never holds an important account and a throwaway.
  It is checked when a number is bought or put on a new account, when an
  account on it is marked important, and when one is moved to a phone, the
  same places the email is checked.

## Rentals

A rental renews each month on the service's balance until it is stopped. Stop
renewing is on the box and on the number in Numbers, and asks first
everywhere, because nothing in Content starts it renewing again. The number
keeps taking texts until its month ends. Every ten minutes the upkeep stops renewing any
rental whose accounts are all retired. A rental with no account on it is left
alone.

## Balances and the bell

Every ten minutes the upkeep reads each service's balance. A balance under $5
rings the bell once, "Low balance: TextVerified balance is $4.20. Top up.", and rings again
only after the balance has been back above $5. The ⋮ of Anti Detect, under Numbers, shows each
balance with when it was read, Read now, and Top up. Saving or removing a
key reads the balances again.

## Numbers in Anti Detect

A section of the Anti Detect dashboard, after Emails, laid out as Emails is.
The table shows each number with its country, its service, one-time or
rented, its accounts, the apps it was banned on and when a rental renews ("Ends
Jan 14, 2027, not renewing" once it is stopped). Columns drop as the middle narrows. Filter by banned or clean, kind, service and
network, and search by digits or by an account's handle. The Projects block
narrows it to one project's accounts. While any number waits for its code the
table reads itself again every 5 seconds, so the code shows with no reload.

The record on the right shows:

- every account on the number, banned and retired ones too;
- the number's state, what it was bought for, what it cost, when it renews and
  its last code, with Copy;
- the apps it was banned on.

Cancel or Stop renewing sit at its foot when they apply. Select ticks numbers
for Stop renewing or Cancel on all of them in one request; a number it does not
apply to is left as it is and counted as skipped. Every Cancel says when the
service did not confirm the money, and Select's counts them. There is no New
button,
because a number is bought from an account's box. There is no Delete,
because the ban a number carries is the point of keeping it.

## Where the code lives

- `src/lib/phone-numbers/options.ts`: services, kinds, statuses, apps, the
  US-or-not pick, number and dollar words, and reading a code out of a text.
- `src/server/phone-numbers/services.ts`: the TextVerified and SMSPool
  clients, written from their API specs.
- `src/server/phone-numbers/settings.ts`: keys, the username and balances.
- `src/server/phone-numbers/numbers.ts`: quote, buy, attach, cancel, stop
  renewing, reading a number and the upkeep.
- `src/server/phone-numbers/page.ts`: what Numbers and the box read.
- `src/server/phone-numbers/typing.ts`: the `texted_code` job.
- `src/lib/api/phone-numbers.ts`: the endpoints, all admin only.
- `src/components/phone-numbers/`: the box, its card on the account panel, the
  Stop renewing question, and the ⋮ of Anti Detect, under Numbers.
- `src/components/anti-detect/numbers-section.tsx` and `number-record.tsx`.
- `drizzle/0311_promo_phone_numbers.sql`: the two tables, and the number
  columns on accounts and bans.

## What has not been proved yet

No real service has answered any of this. The tests fake both services from
the shapes their specs give, so the first real purchase is the proof. Expect
the first one to show anything the specs left out. The typing routine has not
typed into a real sign-up page either.
