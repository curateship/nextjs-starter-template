# Emails

The Anti Detect dashboard's Emails lists every email address accounts sign up
with, which accounts use each one, and whether any of them was banned. A
network that bans an account can see every other account signed up with the
same email, so Content treats an email as one more link, the way it already
treats a phone, a SIM, a proxy and a browser profile.

Tyler, 29 Nov 2026: "Add an dashboard called "Emails" this dashboard list all
the emails that connect to what accounts, wether this email connects to
certain acconts that are banned". The task is
`workspace/tasks/Emails/01-emails-dashboard.md`.

## Tyler's answers, 29 Nov 2026

- **The inbox reader:** "In the account's profile". The account's own browser
  profile opens the mailbox, through the account's own proxy.
- **A banned email:** "After one ban", refused for that app, like a proxy, a
  SIM or a browser profile.
- **Emails linked by a recovery email or phone:** "Warn only".
- **Addresses on a domain of your own:** "Warn only".
- **A mailbox the provider shut:** "Stop them all".
- **A young email:** "7 days", a warning and not a refusal.
- **Where an email's country comes from:** "First account's proxy". Nothing
  is typed.
- **The password:** shown "After pressing the eye".

Decided without asking, because his earlier rules already settle them:

- **Emails is a section of Anti Detect,** never a link of its own in the left
  menu. On 12 Nov 2026 he made one Anti Detect link out of four
  ([the Anti Detect dashboard](anti-detect-dashboard.md)).
- **Half pace for 2 days** for accounts sharing an email with a banned one,
  his number for neighbours on a phone, proxy or SIM ([Bans](bans.md)).
- **No limit of one account per email.** One Google email holds many YouTube
  channels, so every rule is per app.

## One row per real mailbox

- **Gmail ignores dots and anything after a +.** `Sam.Lee+x@gmail.com`,
  `samlee@googlemail.com` and `sam.lee@gmail.com` reach one inbox, so they are
  one row. Every other domain is compared in lower case only.
- **The row keeps the address as first typed or read.**
- **An address is checked when it is typed:** one @, something either side,
  a dot in the domain. Anything else is refused with "That is not an email
  address. Type it as name@example.com."

## Where an email comes from

- **Typed in the add-account window.** The Email box offers the saved emails
  that match what is typed, each with what it would mean for an account of
  that network: "banned on Reddit once", "Young", "Linked to a banned email",
  "Domain has a Reddit ban", "Mailbox disabled". One that would be refused is
  listed greyed, with the reason in red under the box. A new address makes
  its email when the account is added.
- **Typed in the account's ⋮.** The Email row on the account's right panel
  (Projects dashboard → Accounts) saves itself. An empty box takes the
  account off its email. What the new email warns about shows in amber
  under the Account group, by the Email row. Since 1 Dec 2026 nothing on the
  account opens the email in Anti Detect: Last read's Email line did, and it
  went when Last read moved into the ⋮, where General's Email row says it.
- **New email** in the Emails header, with two choices. **Type an address**
  takes an address alone, for an email with no account yet. **Make an email**
  opens the provider's sign-up page in a browser profile. See
  [Making an email](#making-an-email).
- **Read by the browser, once a day.** See [the daily read](#the-daily-read).

## Making an email

An email made here comes from the same IP as the account that will use it.
Tyler, 22 Dec 2026: "the email creation and social creation must be
consistence with its IP".

- **Where it starts:** Emails' New email, a profile's ⋮ or right-click menu,
  or Make an email on a profile's Email card. Profiles' Filter has **Email:
  None** for the profiles without one. With no browser profile at all, the
  window says to make one first, and its New profile button opens Profiles'.
- **The list of profiles** names each one's proxy grade from its last test
  (Good, Watch, Bad, Not checked or No proxy) and says "Has an email" for one
  that holds a mailbox. The check after a pick is the one that decides.
- **The check first:** the profile's proxy is tested again when its last test
  is over a day old. Good passes. Watch passes with its reasons in amber
  (Tyler: "Allowed, with warning"). Bad is refused, and so are a profile with
  no proxy and the reader browser's profile.
- **Clock and language:** the browser takes both from its proxy each time it
  starts, so there is nothing to set by hand. An open browser that is on
  another country's clock gets **Restart the browser**. Tyler had asked for a
  "Fix it button", and the restart does that job.
- **The person signs up.** Content opens the page and never fills in Google's
  or Microsoft's form. A strip over the browser holds what is needed:
  - **The password** Content made, behind its eye, with Copy once it shows.
    **Type the password** types it where the cursor is.
  - **Phone number**, the [Get a number box](phone-numbers.md). The texted
    code is never typed by itself here. Once bought, the number takes the
    button's words, and the code that comes shows beside it, each with Copy,
    with the box shut. The number becomes the email's Recovery phone.
  - **Read the address**, once the mailbox is open. It is a button so that no
    tab opens by itself in the middle of a sign-up. It shows the address with
    **Save** (Tyler: "Read it, you confirm").
- **After Save** the strip asks which network it is for: Reddit, X, YouTube,
  Medium or LinkedIn. A click opens that network's sign-up page in the same
  browser, and **Add account** then opens filled in. A network Add account
  would refuse there, such as Reddit in a profile that already has a Reddit
  account, is refused before its page opens, with the same words. So is a
  browser that is open without its proxy.
- **What it remembers:** the profile, the proxy, the proxy's outside address
  and the time, on the email as Made on and Made through, and as the first
  line of its History. An email typed in shows neither.
- **Stop asks first** while a password would be lost with it: a sign-up with
  no saved address, and a Change password. The question can show the password,
  to copy it if the page already took it. Set recovery's Stop, and Done once
  the address is saved, ask nothing.
- **A sign-up left unfinished** goes after 24 hours with its password, and the
  profile's History says so. Until then the profile's Email card says "A Gmail
  sign-up is unfinished. Dropped in 9 hours." with Show browser. A new password
  or recovery left unsaved says the same on the email's Sign-in card.
- **YouTube needs a Google account:** Make an email and the add-account picker
  say so and list Gmail first. Outlook stays offered.

## Opening and changing a mailbox

In an email's ⋮ and right-click menu. Each opens in the profile the email was
made on, else one it was seen signed in on. With none, it says to make or sign
in to the mailbox in a browser profile first.

- **Open mailbox:** the inbox in the profile's browser. An email on two
  profiles asks which, the one it was made on first: a menu on the Mailbox
  card, and a row for each profile in the ⋮ and the right-click menu.
- **Change password:** the provider's password page, with a new password from
  Content. The old one stays until **Save it**.
- **Set recovery:** the provider's recovery page. **Read them** reads the
  recovery email and phone off it, and Save fills both rows. A value the
  provider shows half hidden is not taken. Type that one in the ⋮.
- **After either Save** the strip says what was saved and on which address,
  until Done. That line is only on the open page: a reload shows no strip.
- **The way back:** the browser opened from an email has **Back to the email**
  as its arrow, after a reload too. The address holds it as `?fromEmail=<id>`.

## The list

`/admin/anti-detect?section=emails`, the Dashboards block's Emails row, after
Bans, with its count. Every list is drawn the way the dashboard's others are.

- **Columns:** Email, Accounts ("3 accounts, 2 in use"), Networks (their
  marks), Banned on ("Reddit once, X twice", in red; "None" when none, as the
  other empty cells say),
  Last used (the newest post by any account on it) and New mail (unread at the
  last read; [the words it uses instead](mailbox-inbox.md#where-else-it-shows)).
  Columns drop as the
  middle narrows; a narrow row keeps a red "Banned" chip.
- **Chips beside the address:** Mailbox disabled, At risk, Young, Free, and its label.
  The address keeps room for about 12 letters beside them: Mailbox disabled
  stays, and the others drop out whole, the last one first, before the
  address gives up a letter. A badge alone on the line is never cut in half:
  "Young" read "Youn" at 1440 (polish batch 10) ("willow.sample@outlook.com" used to read
  "willo...", polish batch 7, 30 Nov 2026).
- **Filter:** Which (Banned on an app, No bans, Free, Mailbox disabled,
  Young), Network, Folder, Label and Tag. They live in the address, and the
  Bans and Emails filters share `app` for the network.
- **Mass select:** ticked emails move to a folder, take a label or a tag, or
  are deleted, each one request.
- **The ⋮:** Folders and labels, the emails' own, apart from the profiles'.
- **Projects block:** a project picked shows only the emails its accounts
  use, and each project's row counts them.
- **Empty:** "No email saved yet", with New email under it. The line names both
  ways: type an address in, or Make an email in a browser profile.

## An email on the right

- **Header:** the address, how many accounts and the country it was made in,
  and the ⋮. The ⋮'s General tab: Address; Recovery email and Recovery
  phone; Password and Authenticator (each "Stored" or "Saved" once kept, and
  emptied after a save); Folder, Label and Tags; Remove the password or the
  authenticator, each asking first because it cannot be undone; Mark as disabled or Mark as working; Delete in red.
- **Accounts:** every account on it, banned and retired ones too, because a
  retired account leaves every other list. Each shows its network, its
  handle, its project, Important where it is, why it was retired or stopped,
  and In use, Stopped, Banned or Retired. Why it stopped is on a line of its
  own under the project and shows in full, such as "Your account has been
  suspended"; after the project it was cut to "Y..." (polish batch 8,
  30 Nov 2026). The account's name has the card's whole width, and its state,
  project and why it stopped sit under it at full width: beside "Banned" the
  name read "u/sample_b..." (polish batch 11). Each opens the account on the
  Projects dashboard.
- **What to watch:** Banned on, how many bans were recorded and not counted,
  when it was added, where it was made, then every warning in amber.
- **Sign-in:** the password behind the eye, with Copy once it shows; the
  authenticator's current code with Copy and its seconds counting down (read
  again when it runs out); and what the inbox reader reads there.
- **Linked emails:** its recovery email and phone, and every saved email tied
  to it through either, both ways, with "Banned" beside one that is.
- **Signed in on:** each browser profile the mailbox was seen open in.
- **Link map:** the email, its accounts, what each runs on and the proxy it
  goes out through. A place two accounts share is drawn once. Banned is red.
  A press opens it larger.
- **History:** newest first.
- **Footer:** how many of its accounts are in use ("1 in use", or "Not in
  use"), and **Its bans**, the Bans list filtered to this email. The ban is
  said once, in What to watch's Banned on; the foot said "Banned on Reddit
  once" in red as well until polish batch 17.

## The ban keeps the email

- **A ban copies the email it happened on** when it is written, with the
  address, the way it copies the phone, the proxy and the SIM. Changing the
  account's email later never moves the ban.
- **Bans** shows an Email column, an Email filter, and the email on a ban's
  right panel, which opens it.
- **Deleting an email** leaves its accounts running with no email, and every
  ban keeps the address, so Bans still says where it happened.

## The rules

What counts as a ban is the Bans task's list, `COUNTED_BAN_KINDS` in
`src/lib/bans/options.ts`: suspended, restricted and a suspended Reddit
reading. Locked and "confirm it's you" are recorded and not counted.

- **A banned email is refused for that app.** After one counted ban of an app
  on an email, the email takes no new account of that app: "This email was
  used by a banned Reddit account. Use another email for Reddit." It stays
  open to other apps. Refused on the server from the add-account window and
  the Email row. An account already on the email keeps it.
- **The browser's read is never refused.** An account whose email the
  browser read and that email lost an account of its app reads At risk:
  "At risk: its email sam@gmail.com lost a Reddit account".
- **Neighbours slow down.** Every other account on the email goes at half
  pace for 2 days after a counted ban, and reads "Half pace: an account on
  the same email was banned" and At risk, like neighbours on a phone, proxy
  or SIM.
- **Important and throwaway kept apart.** One email never holds both groups,
  retired accounts included, because the network still knows the email:
  "Important and throwaway accounts are kept apart. This email already holds
  u/name, an important account, …". Asked when an email is typed, when an
  account is marked important, and when a move to a phone starts and ends.
- **A mailbox marked disabled** takes no new account at all.

## The mailbox itself shut

**Mark as disabled** in the email's ⋮ or its right-click menu asks first,
saying how many accounts stop. Then:

- every account on it still in use stops, the way a ban screen stops one:
  its jobs are refused, and it keeps the stop until **Let it run again** on
  that account;
- each gets a ban of the kind **Mailbox disabled**, recorded and never
  counted, because the app itself did nothing, and the weekly look at
  banned accounts skips it;
- the bell rings once: "Mailbox disabled: willow@outlook.com. 1 account on
  it was stopped".

**Mark as working** clears the mark. Each account still waits for Let it run
again, so nothing restarts by itself.

## Warnings that never refuse

- **Young:** an email under 7 days old, counted from when it was added to
  Content.
- **Linked to a banned email:** through its recovery email (either email
  naming the other) or a recovery phone they share, compared by digits so
  "+1 (415) 555-0100" and "14155550100" match.
- **A domain of your own:** an address on any domain that is not a public
  provider. The providers are one list, `PUBLIC_MAIL_DOMAINS` in
  `src/lib/account-emails/mailbox.ts`. A ban on one address marks the others
  on that domain: "The domain my-brand.co has a Reddit ban on another
  address." Gmail and the like never group, because their addresses belong
  to strangers.
- **Country:** an email takes the country of the first account's proxy that
  had one. An account going out from another country warns: "Email made in
  Canada, this account goes out from Germany." A SIM phone's country is not
  read, so it never warns.
- **Another proxy:** "Made on proxy DE-1. This account goes out through proxy
  US-4.", on the email and in the picker (Tyler: "Warn only"). Accounts on
  phones are left out, because a phone never shares a profile's proxy, and so
  are emails that were not made here.
- **The provider's own warning:** At risk for 7 days after Google or Microsoft
  mails about a new sign-in.
- **Two profiles on one mailbox:** "Signed in on 2 browser profiles. Those
  profiles are linked through this mailbox."

## The bell and Overview

- **The bell when a ban hits a shared email:** "Shared email banned: u/name
  was banned. Its email holds 3 more accounts in use", once per counted ban,
  opening the email. Nothing rings when the email holds no other account in
  use.
- **Overview's Emails tied to bans** lists each banned email still holding
  accounts in use, most at stake first, then how many emails are free. It is
  offered in the ⋮'s Widgets; a saved Overview does not gain it by itself.

## The daily read

Once a day per account on a browser profile, inside its waking hours, the
browser opens the network's own account page in a tab of its own and reads
the address shown there. It never types or presses anything.

- **Pages:** Reddit's account settings, Medium's account settings, X's email
  settings, LinkedIn's email addresses, and Google's personal info for
  YouTube.
- **The read wins** over a typed email. The account's own history gets an
  "Email read" line ("Email read as b@example.org, was a@example.org."), and
  the email's history says the browser read it.
- **Nothing read changes nothing:** a signed-out page, or a page showing no
  whole address (a masked `t***@gmail.com` is not one), never clears a saved
  email. A read that finds nothing is not a failure and rings nothing.
- **Left out:** phones, retired accounts, stopped accounts and paused ones.
- **Where:** `browser.read_email` in `docker/browser/routines/browser.py`,
  asked for by `queueEmailReads` on the Bans ticker.

## The mailbox's inbox and its mail

Reading the mail itself, codes, confirm links, ban emails and warnings, is in
[Reading a mailbox](mailbox-inbox.md).

## What is proved and what is not

- **Making an email (22 Dec 2026):** the rules are tested in
  `src/server/account-emails/make.test.ts`, and the strip was clicked through
  against a real local browser. No real Gmail or Outlook sign-up has been
  finished through it, and no number for Google or Microsoft has been bought.
- **Proved by tests:** the server's rules (`src/server/account-emails/account-emails.test.ts`,
  24 tests), the screens (`src/components/anti-detect/emails-section.test.tsx`)
  and the two browser reads' parsing (`docker/browser/test_account_emails.py`).
- **Seen in the running app on 29 Nov 2026** with sample records: the list,
  each filter, the right panel, the eye, New email, Bans' Email column, the
  account's Email line, the add-account picker, and a phone's width.
- **Not proved on a real network yet.** No real account page or mailbox has
  been read through the daily read. The browser image needs a rebuild after a
  change to `docker/browser/routines/`, which is copied into it. On live,
  Content Browser rebuilds it by itself.

## Where it is

- **Rules and records:** `src/server/account-emails/`: `emails.ts` (saving,
  refusals, warnings, folders), `page.ts` (the list), `disabled.ts`,
  `ban-note.ts` (a ban's history line and bell), `history.ts`, `read.ts`,
  `inbox.ts`, `schema.ts`.
- **Words:** `src/lib/account-emails/mailbox.ts` (one mailbox, providers,
  young), `words.ts` (filters, picker notes, history headings) and `tasks.ts`
  (the providers and their pages).
- **Making and changing one:** `src/server/account-emails/make.ts`, and
  `make-email-dialog.tsx`, `email-task-strip.tsx` and `add-account-for.tsx` in
  `src/components/anti-detect/`.
- **Screens:** `src/components/anti-detect/emails-section.tsx`,
  `email-record.tsx`, `email-link-map.tsx`, and
  `src/components/social/accounts/email-pick-field.tsx`.
- **Tables:** `drizzle/0266_promo_account_emails.sql` adds `promo_emails`,
  `promo_email_events`, `promo_email_sign_ins`, `promo_email_folders`,
  `promo_email_labels`, `email_id` and `email_read_at` on accounts, and
  `email_id` and `email` on bans. Nothing stored was renamed. It is owed on
  the live database with 0261 to 0265.
