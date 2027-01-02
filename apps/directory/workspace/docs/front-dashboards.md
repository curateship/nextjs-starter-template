# The front dashboards

Members and business owners have a dashboard that looks like the rest of the
public site: the site's own top bar, a left list, and the page picked from it
(task directory/52). Until 2 Jan 2027 both landed in the admin frame.

## Tyler's rules (1 Jan 2027)

- **"Left list".** The entries run down the left, and become a row that slides
  sideways on a phone.
- **"The page they were on".** Signing in moves nobody to a dashboard.
- **Admins keep the admin frame.** Members and owners never see its left menu.
- **"Only gaps they can fix."** His rule of 24 Nov 2026, for anything a Needs
  you list asks of an owner.

## The member dashboard, `/my`

- **Entries:** Overview, Saved, Enquiries, Applications, Deal codes, Event
  sign-ups, Sent in, Help, Profile.
- **An entry shows** once the site has that thing and its page is on. One this
  member already has something in stays after the page is switched off.
- **Profile** is the admin frame's account window as one page: the shell's own
  Profile, Billing and Security parts, unedited. Save changes shows only while
  there is something to save.
- **`?account=billing`** on any address under `/my` opens Profile at the plan.
- **After paying for a plan** Stripe comes back to Profile, which confirms the
  payment itself and keeps asking for about 12 seconds when Stripe is late.

### Overview

- **Needs you** is first, soonest first, and is not drawn when it is empty:
  - a seat offered from a waiting list, with Take the seat and the time it is held
  - a deal code in its deal's last three days
  - something sent in whose email link was never clicked, with Send the link
    again. Only the newest listing gets that button, because the server sends
    again by email and site.
- **A claim on a business** says Waiting for the admin or Not approved, with the
  admin's note. A refused one leaves after 30 days. An approved one is not here,
  because My business is there by then.
- **A new member** sees what they can do on the site in place of empty cards.
- **Coming up** has seats, viewings and a code's last day in the next 30 days.
- **On at your saved places:** events and deals at saved listings in the next
  seven days, six of each at most.
- **Deals for members** and **Recently viewed** come last. Recently viewed is read
  from this browser, as on the public pages.

### The other pages

- **Saved** can move a place to another list, keep it in both, or start a new
  list. Show on a map has every saved place with an address. Follows is the
  listings followed for their deals, with Unfollow.
- **Enquiries** has viewings with Cancel, properties asked about, and messages
  sent to owners for the 30 days their words are kept. Cancelling a viewing sends
  the poster the same email the link does.
- **Applications** has Withdraw, which asks first. It deletes the application and
  its résumé.
- **Deal codes** lists each code with its last day, and says Used or Ended.
- **Event sign-ups** has a seat with Give up my seat, a place in line, or an offer.
  A seat given up goes to the next person waiting. An event leaves the list once it
  is over.
- **Sent in** is listings, events, deals, tips, people and properties suggested, and
  award votes. Each says where it stands. An award names its winner only once the
  votes are counted, and never shows a number.

### Emails and your name, on Profile

- **Emails** has one switch for each kind this member can get from this site: the
  newsletter, deals at followed places, saved properties, members' deals, and the
  ones the site sends by itself. A kind with nothing to send has no switch.
- **Turning the newsletter on** sends the usual email with a link, and it starts at
  the click. Turning it off is immediate.
- **An address that bounced** says so and has no switch.
- **Emails about followed places** can stop while the follows stay. On again, only
  deals from then on are sent.
- **Show my name on my public lists** is off to start with. On, the public profile
  has the member's name and photo.

### Forms that know the member

- **A signed-in member's name and email are filled in** on every public form that asks
  for them, except the newsletter box in the footer.
- **What somebody typed is never replaced.**
- **Another email than the account's** gets a line under it: "This is not your
  account's email, so it will not show on your dashboard."

## The business dashboard, `/my/business`

- **Entries:** Overview, Listing, Deals, Events, Jobs, Properties, People,
  Messages, Promote, Help.
- **An entry is left off** when the site has that page switched off and the
  listing has nothing in it. Properties shows only for a listing allowed to post
  them, People only when there is a page to look after or a "This is me" to ask.
- **The name at the top** is a picker for an owner of more than one listing. The
  pick is in the address (`?listing=`), so a link and the Back button keep it.
- **All listings** is the picker's last choice for an owner of several. It has Overview,
  People, Messages and Help, added up, with each row naming its listing.
- **Somebody with a page about themselves and no listing** has People, Messages and Help,
  under their own name.
- **Leaving Listing or People with changes nobody sent** asks first. Picking
  another listing counts as leaving Listing.

### Overview

- **Needs you** is first, and is not drawn when it is empty:
  - messages to answer, new applicants, new enquiries and new rental applications
  - a visitor's report of wrong hours or wrong contact details
  - a listing change, deal, event, job or property the admin turned down in the last 30
    days, with the admin's note
  - a listing with no photo or no opening hours
  - a running deal with no photo or no last day, and a coming event with no photo or no
    end time (Tyler picked these four on 2 Jan 2027)
  - a featured spot in its last week that does not renew
- **Its button opens the record** it is about, ready to change.
- **Coming up** has events, a featured spot's end and an award's closing day in the next
  30 days. A repeating event shows its first day only.
- **Check a code** takes a code from any of the owner's deals. It shows whose it is
  first, and Mark used is a second click.
- **The numbers** are saves, followers, codes claimed and event sign-ups. The last two
  are 30 days against the 30 before. They are counts, never names.

### The other pages

- **Listing** also asks for photos, a category and the site's own fields. Every change
  waits for the admin. "See it as the page" draws the waiting change as the public page
  would look, for its owner and the site's admin only.
- **Moving a listing to another category** ends a paid spot on the old category's page.
  The box says so before the change is sent.
- **Under the form** are Past changes, Ask the admin, and a button to say the place has closed
  for good (`closed-listings.md`).
- **Ask the admin** sends a question to Listings' Needs you. At most five wait for one
  listing. The answer comes back in the bell and by email.
- **Messages** has everybody who wrote, applied, signed up, asked or booked, newest
  first. A message has Reply by email and Mark as answered. The others open the window
  of their own job or property.
- **A message from before the listing was theirs** never shows.
- **Run again** on an ended deal or event opens a new one filled in from the old one,
  with no dates. It waits for the admin like any other.
- **Share** on a published deal or event has the same share buttons as its public page.
- **Promote** has the spots on sale, a monthly spot's renewal, and what was bought, with
  each receipt and the views the page had while featured.
- **Tell me when one is free** on a sold out spot sends one email when a spot opens, and
  the wait is over. The first to pay gets it.

## On both

- **The number beside an entry** is the same number its page says. Messages counts
  messages to answer, Jobs counts applicants still at New, and Deal codes counts codes
  still to use. Nothing new means no number.
- **A date is in Needs you or in Coming up, never in both.**
- **Help** is the page the admin wrote at `/help` in Admin, Pages. With none written, only a
  title, or the page switched off, there is no entry. An owner also has Ask the admin under it.
- **The title and the line under it** are two rows in Listings' left ⋮
  (`dashboard-settings.md`). `{name}` in the member title is the first name. The business
  title shows over the business's name, which is always there.

## The admin's page, `/my/site`

- **Site dashboard** in an admin's account menu opens it. Anybody else who types the
  address goes to `/my`.
- **Needs you** lists the eight admin dashboards, the ones with something waiting first.
  Each has a button into that dashboard, straight to its Needs you tab when something
  waits.
- **It is about the site the admin has open,** the one their admin dashboards show, and
  says its name. That can be another site than the one at the address.
- **Each number is asked of the function that dashboard's own tab asks,** so the two
  can't disagree. `site-summary.ts` never counts one itself.
- **The numbers on top** are the last 30 days against the 30 before. Page views and New
  members always show. The others show once there was one in the last 60 days. Visits by
  admins are not counted, as everywhere else. A deal claim or an event sign-up that was
  cancelled is not counted, the same as in an owner's own numbers.

## Whose records they show

- **One site.** An account belongs to the site it was made on, so every list is
  that site's. An admin's account has no site, so it is the site being visited.
- **A confirmed email only.** What was saved by email and not by account is
  matched by the account's email once it is confirmed. One that never was
  matches nothing, or signing up with a stranger's address would show their
  records.
- Both rules are `src/server/my-dashboard/who.ts`. Every read uses it.

## The bell and the account menu

Both are in the public top bar, for anyone signed in. The shell draws them and
`docs/shell/shell-and-apps.md` says how (`publicHeader.bell`,
`publicHeader.accountLinks`).

- **The account menu:** Dashboard, Saved, Profile. Somebody who looks after a
  listing or a person's page gets My business first, and Dashboard says My account.
  An admin also gets Site dashboard.
- **A notice sits beside each email, never in place of it.** It is written when an
  admin answers a claim, an owner's change, a suggestion, a tip, a deal, an event, a
  job or a property, and when an owner gets a message, an applicant, an enquiry, a
  viewing or a rental application.
- **Who gets it:** the account it is about. What was sent in by email alone finds the
  account that confirmed that email on the site. Somebody with no account hears by
  email only.
- **It opens at the right listing.** An owner can have several, so a notice's address
  names the listing or the record it is about. A message to a person's page has no
  listing, so that one opens Messages as it is.
- **It never names the visitor.** A message keeps its sender's name for 30 days and an
  application for 90, and a notice has no such clock. So it says "New applicant for
  Line cook".
- **A message whose email failed writes no notice,** because the visitor was told it
  did not go.
- **Nobody can write a page at `/my` or under it** in Admin, Pages (Tyler, 2 Jan 2027:
  "Yes, reserve it").

`ringBell` in `src/server/my-dashboard/notices.ts` writes one. Where it goes is in
`directory_notice_links`, because the shell's row has no address.

## Viewing as a member

An admin viewing as a member sees that member's dashboards, with a line at the
top saying who, and Stop viewing.

## Old addresses

| Old | Now |
| --- | --- |
| `/saved-listings` | `/my/saved` |
| `/my-enquiries` | `/my/enquiries` |
| `/my-applications` | `/my/applications` |
| `/my-listings` | `/my/business` |
| `/my-listings?applicants=` | `/my/business/jobs` |
| `/my-listings?enquiries=`, `?viewings=`, `?applications=` | `/my/business/properties` |
| `/my-listings?featured_session=`, `?featured_checkout=` | `/my/business/promote` |
| `/home`, for a member | `/my` |

An old link names only its job or property, so the dashboard works out which of
an owner's listings it is at. `/home` follows the saved member home page, which
migration 0194 sets to `/my` where none was picked. A brand new database has no
settings row yet when that runs, so there an admin sets it in Settings.

## Where it is in the code

- `src/routes/my.tsx`: the door. It asks the same things as the admin frame's:
  signed in, the same person as before in this tab, maintenance.
- `src/routes/my/`: one file for each page.
- `src/lib/my-dashboard/entries.ts`: the entries, their addresses and what the
  business address may carry.
- `src/lib/my-dashboard/business.ts`: which listing is picked, and which
  entries it has.
- `src/server/my-dashboard/frame.ts`: the member's entries and their business.
- `src/server/my-dashboard/overview.ts` and the files beside it: what each page
  reads. `choices.ts` holds the two switches that had nowhere to live, in
  `directory_member_choices`.
- `src/server/my-dashboard/owner-desk.ts`: what the business dashboard reads beside the
  records. `inbox.ts`, `owner-questions.ts` and `owner-reports.ts` are its parts, and
  `src/server/directory/featured-waits.ts` and `featured-purchases.ts` are Promote's.
- `src/lib/my-dashboard/owner-needs.ts`, `needs-you.ts` and `coming-up.ts`: the rules
  for what each list has in it.
- `src/server/my-dashboard/help.ts` and `site-summary.ts`: Help and the admin's page.
- `src/lib/hooks/use-known-visitor.ts`: fills a public form in.
- `src/components/my-dashboard/`: what is drawn.

## Checking it

- Member: `http://localhost:3015/my`
- Member's other pages: `http://localhost:3015/my/codes`, `/my/events`, `/my/sent`
- Owner: `http://localhost:3015/my/business`
- Owner's other pages: `http://localhost:3015/my/business/messages`, `/my/business/promote`
- Admin: `http://localhost:3015/my/site`
- An old link: `http://localhost:3015/my-listings`
