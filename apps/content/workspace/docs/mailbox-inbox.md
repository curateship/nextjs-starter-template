# Reading a mailbox

Content reads each Gmail and Outlook mailbox inside the browser profile it
lives in, and acts on what it finds: codes, confirm links, ban emails, the
provider's own warnings and welcome emails. Google and Microsoft only ever see
that profile's proxy. The server never signs in to a mailbox.

Tyler, 21 Dec 2026: "We already have something similiar in crm inbox but I
think we need something like that for the email dashboard." The task is
`workspace/tasks/Emails/02-make-and-manage-emails.md`. How an email is made is
in [Emails](account-emails.md#making-an-email).

## Tyler's answers, 22 Dec 2026

- **Where the inbox shows:** "Middle panel", like the profile's browser.
- **How often each mailbox is read:** "Once a day", inside waking hours, plus
  whenever the inbox is opened.
- **A ban email:** "Ask first".
- **Google's or Microsoft's own warning mail:** "At risk + bell". Nothing
  stops.
- **Confirm-email links:** "Known networks only".
- **An account found in the mailbox:** "List + Add account".

## The read

- **What it reads:** the newest 50 messages: sender, subject, time, unread and
  the short preview the provider shows in its list. It opens a tab of its own
  and shuts it after.
- **Which profile:** the one the email was made on, else the one it was last
  seen signed in on.
- **When:** once a day per mailbox, while an account on it is awake. An email
  with no account is read from 8:00 to 23:00 on its proxy's clock. Read now
  reads at once. Opening the inbox reads it too, unless it was read under two
  minutes ago.
- **Left out:** a disabled mailbox, and one whose accounts are all retired,
  stopped or paused.
- **Never during a sign-up:** a daily read waits ten minutes while the profile
  has an email in the making, so no tab opens under the person's hands.
- **Kept:** the rows of the last read, replaced by the next. No message's full
  text is ever stored.
- **Another mailbox signed in there:** nothing is kept and nothing is acted
  on. The email says which address was found instead.
- **A read that fails** says why on the email and in the inbox, such as "The
  mailbox is signed out in the browser profile Main", and rings no bell. The
  last rows stay.
- **The browser image still being built**, as after a deploy: the job waits
  for it, as every other job does.
- **A page that stopped waiting:** a message, a search or Type the code is
  dropped after five minutes, so nothing is typed once you have moved on.
- **A page it cannot make out** is never called empty: the email says so, and
  the last rows stay. The same goes for a mailbox that had messages at the
  last read and shows none now.
- **The browser program not running:** the inbox says the read waits, and
  opening a message, a search or Type the code is refused at once.

## The inbox

**Show inbox** on an email, or `?section=emails&open=<id>&inbox=<id>`, puts
the mailbox in the middle panel in place of the list. The email's record stays
on the right, and the back arrow brings the list back.

- **The look is the CRM inbox's:** From, Email and When, a blue dot on unread,
  grouped under Today, Yesterday, This week and Earlier.
- **An open message is read live** in the profile and shown as plain text. Its
  pictures and links are never loaded or drawn, because loading a picture
  tells the sender that the mail was opened, and from where.
- **Opening a message marks it read** at Gmail or Outlook, as it would for
  you, so its blue dot goes at once. One that failed to open keeps its dot.
- **Going back** is the arrow or Escape. The list is where you left it, with
  that message's row marked.
- **A message can be in the address,** `&message=<key>`. A Newest mail row
  opens it that way. One clicked in the inbox is not in the address.
- **While it waits,** a message, a search and a read each say that the browser
  opens first when it is shut, which takes a minute or two.
- **Search** runs the provider's own search when you hit Enter, because every
  search is a trip through the browser. Until then a line says 'Press Enter to
  search for "reddit"'. Results are shown and never saved. Read now with a
  search showing runs that search again, and leaves the newest mail alone.
  Clearing the box, or Escape, goes back to the newest mail.

## What the mail says

Each finding is kept once per message, so mail read every day is acted on
once. Only mail from a network's own address counts, and only for accounts on
browser profiles. Accounts on phones are left alone until Tyler decides about
them. Their networks still show under Found in the mailbox.

- **Codes:** Reddit, X, Medium, YouTube (Google) and LinkedIn. A code from the
  last 15 minutes shows on the account's **Emailed code** card, which counts
  down ("Shows for 12 more minutes") and goes at zero, and rings the bell. It is typed for you only where a page is waiting for one. A "Confirm
  it's you" page asks for a read of the mailbox by itself, up to three times.
- **Type the code**, over any profile's open browser, types the newest code
  from that profile's mailboxes, or from the number of its sign-up, where the
  cursor is. With none it says "No code in the last 15 minutes."
- **LinkedIn's own look** is older and still runs. When LinkedIn asks an
  account for its emailed code, that account's profile looks in the mailbox up
  to five times in about a minute and a half, and the code is typed as a
  pasted one is ([LinkedIn accounts](linkedin/accounts.md#the-emailed-code)).
- **Confirm links** open by themselves when the email has an account on that
  network, the mail is under a day old and the link goes to the network's own
  site. The account's History says Email confirmed. Any other waits under
  **Links to confirm** with Open and the only sites it may open on, "Opens only
  on medium.com". The link itself is never kept, so its exact address is not
  shown. Adding the account later opens it.
  An email about deleting, closing or deactivating an account is never taken
  for one, and the browser skips a link whose words or address say so. A link
  whose job was taken off the queue gets its Open button back within ten
  minutes.
- **Ban emails** stop the account and ask "Is it a ban?" in Waiting on you.
  See [Bans](bans.md#at-a-ban-parts-6-to-11).
- **The provider's own warnings,** "new sign-in" or "verify it's you", mark
  the email and its accounts At risk for 7 days, with one bell. Nothing stops.
- **Welcome emails** from a network with no account here are listed under
  **Found in the mailbox** with Add account, filled in. Nothing is added by
  itself.

## Where else it shows

- **Emails' New mail column:** the unread count of the last read, or None.
  "Read failed" in red when the last read did not work, "Can't be read" for a
  provider that is not Gmail or Outlook, and "Not read" before the first read.
  Its tooltip says when it was read, or why it was not. It is the first column
  to go as the middle narrows.
- **The Mailbox card** on an email's right panel: the last read, the profile it
  is read in, which opens that profile, Show inbox, Open mailbox and Read now.
- **Newest mail,** at the top of a profile's right panel while its browser
  shows: the three newest messages and Read now. A message opens in the inbox.
  "No mail" means the mailbox was read and is empty.
- **A profile's Email card** says "Signed out" in red beside a mailbox that was
  signed out the last time this profile looked.
- **Mail waiting,** a widget offered in Overview's ⋮: each mailbox with a
  code, a ban email or a warning in the last day. A click opens its inbox. It
  reads itself again every 30 seconds, and a read that fails keeps the list and
  says nothing.
- **Is it a ban?** in Waiting on you has **Read the email** when the question
  came from an email. It opens that inbox, which holds the newest 50 messages.

## What is kept, and how

- **A page that waits for the browser** (an opened message, a search, a typed
  password) gets its answer through one encrypted row, handed over once and
  deleted then, or after ten minutes.
- **A job names only ids.** Message text, search words, passwords and codes
  are never in one. The one exception is older: LinkedIn's typing job carries
  its code.
- **A found code** is stored encrypted.

## Known limits

- **Gmail's first account only:** a second Google account signed in to the
  same profile is not read.
- **Mail is understood in English only.** The browser takes its language from
  its proxy, so on a German proxy a mailbox may read in German. The times are
  read in the page's own language. The words are not: a code, ban, warning,
  welcome or confirm email written in another language is listed in the inbox
  and not acted on. Outlook's unread mark is read in English only too.
- **A box inside a frame** is not typed into. Click in the page's own box, or
  type it yourself.

## What is proved and what is not

- **Proved by tests:** the rules
  (`src/server/account-emails/mailbox.test.ts`), what a mail means
  (`src/lib/account-emails/mail.test.ts`), the screens
  (`src/components/anti-detect/mailbox-screens.test.tsx`) and the reading of a
  sample Gmail and a sample Outlook page (`docker/browser/test_mailbox.py`).
- **Seen in the running app on 22 Dec 2026:** the inbox on sample mail, and an
  opened message and a search with a stand-in for the browser program, and a
  real local browser opening Gmail and saying the mailbox is signed out.
- **Not proved:** no real signed-in Gmail or Outlook page has been read, and
  no real code, confirm link, ban, warning or welcome email has come through.
  The first real mailbox is the proof.

## Where it is

- **Rules:** `src/server/account-emails/mail.ts`, `answers.ts` and `run.ts`.
- **What a mail means:** `src/lib/account-emails/mail.ts`.
- **In the browser:** `docker/browser/routines/mailbox.py`.
- **Screens:** `mailbox-inbox.tsx`, `email-mail-cards.tsx` and
  `profile-mail-cards.tsx` in `src/components/anti-detect/`, and
  `src/components/social/accounts/emailed-code-card.tsx`.
- **Tables:** `drizzle/0319_content_mailboxes.sql` adds `promo_mail_rows`,
  `promo_mail_findings`, `promo_mail_answers` and `promo_email_tasks`, and
  columns on `promo_emails` and `promo_ban_phrases`. It is owed on the live
  database.
