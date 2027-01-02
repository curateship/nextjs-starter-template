# Enquiries, open houses, viewings and rental applications

What a visitor can send about a property, and what its poster sets for them: a
question, an open house to come to, a viewing to book, and an application to
rent. Task real-estate/01, Parts 32 to 38. `real-estate.md` covers the property
itself and `real-estate-dashboard.md` covers the rows these people sit in.

## Tyler's rules (22 Dec 2026)

- **"Enquiries 90 days, applications 30."** An enquiry and a viewing booking
  are deleted 90 days after their property ends. A rental application and its
  files are deleted 30 days after.
- **Open houses get "A calendar feed of their own."** It is at
  `/real-estate/open-houses.ics`.

## Ask about this property

A card beside every property that is up, with Name, Email and Message.

- **The message goes to the poster's email,** with Reply-To set to the
  visitor, so the poster answers from their own mail. No visitor ever sees the
  poster's address.
- **It is saved before anything is emailed.** A mail fault loses nothing: the
  enquiry is in the dashboard either way.
- **The visitor's own email repeats nothing they typed.** Anybody can type
  somebody else's address into the form, so the email says only that a
  question about the property arrived.
- **A building asks "Which unit".** The menu holds the units that are free.
  The unit is kept only when the building really has a free unit of that name,
  and the dashboard then reads "Quay Lofts, unit 204".
- **"I'd like a viewing"** is a tick that shows only on a property with no
  viewing times to come. A property that has them shows Book a viewing
  instead.
- **Limits:** nine an hour from one visitor and nine an hour to one email
  address, across the site, and twenty an hour to one property. The site's
  human check runs first when the site has one.
- **Signed in or not.** An enquiry sent while signed in is also listed on that
  account's My enquiries page.

## My enquiries

`/my/enquiries` lists the properties a signed-in account asked about on this
site, newest first, each "Still up" or what its page now says: Sold, Rented or
No longer available.

- **With nothing asked yet** it has a See properties button, while this
  account can open the Real estate page.
- **It never shows a stage.** What a poster does with an enquiry is theirs to
  say.
- **Viewings booked** are on the same page, each with Cancel until its time has
  passed. It does what the emailed link does.
- **A line goes when its enquiry is deleted,** 90 days after the property
  ends. The page says so.
- **Where it is:** Enquiries in the member dashboard's left list
  (`front-dashboards.md`). The entry shows once the site has a property.

## Open houses

Times anybody can come to. Nobody books.

- **Who sets them:** an admin from the open property's Open houses line, and
  an agent from "Open houses and viewing times" in the business dashboard. Somebody who
  posted through the form with a private link cannot.
- **No review.** An agent's open house goes up when it is saved. It is a time,
  not a claim about the property.
- **Ten to come at most** on one property, each with a day, a start and an end
  on the site's own clock.
- **One that has ended drops off by itself.** Nothing is deleted by hand.
- **On the property's page** each is a line, "Open house Sat, Dec 26, 2 to 4
  PM", with Add to calendar: Google Calendar, or a file for Apple Calendar and
  Outlook. The calendar entry carries the address a visitor is shown, so a
  hidden street number stays hidden.
- **On the card** the next one is a tag: "Open house today", "Open house Sat"
  within six days, and "Open house Jan 17" further off, where a weekday alone
  would name the wrong Saturday.
- **"Open house this weekend"** is a chip above the cards on both tabs. It
  shows while any property has an open house this Saturday or Sunday, and
  narrows the list to those. It is in the address as `open=weekend`.
- **Subscribe** beside the chip adds the site's open house calendar to Google
  Calendar, Apple Calendar or Outlook. It then fills by itself.
- **The calendar exists only while the Real estate page is open to
  everyone.** A calendar app is never signed in, so a members-only page has no
  feed and no Subscribe button. One open house's own file follows the page: a
  signed-in member can still save it.
- **An open house keeps its identity when it is saved again unchanged,** so a
  calendar that already holds it does not get a second copy.

## Viewing times

Times a visitor books, each with a day, a start, how long it runs (15, 30, 45,
60 or 90 minutes) and how many bookings it takes (1 to 20).

- **Who sets them:** the same two people as open houses, in the same window.
  Thirty to come at most on one property.
- **The window is saved with Save changes,** not by itself, because moving a
  time sends email.
- **Book a viewing** is a card beside the property. Each day is written once,
  with a button per time under it. A full time reads "Taken". A click opens a
  small window that repeats the day and the time, and asks for a name and an
  email. A screen reader hears both on every button.
- **The last place goes to one person.** Two people booking it at once: one is
  booked and the other is told "Somebody has just taken that time. Pick
  another one."
- **Both sides are emailed.** The poster's has Reply-To set to the visitor.
  The visitor's has a link to cancel.
- **The cancel link opens a page with one button.** Opening it changes
  nothing, because email scanners open links too. Cancelling tells the poster
  and frees the place. The link is signed by the site and is not stored, so it
  works for that one booking only.
- **A moved or removed time emails everybody who booked it.** A time that only
  runs longer, or takes more bookings, emails nobody.
- **It asks first when somebody has booked.** Save changes then names each time
  that moved or went and how many booked it, with "Save and email them". A
  removed time takes its bookings with it. Nothing booked was touched: it saves
  at once.
- **An email that did not go is said in amber,** with the address, because a
  removed booking is no longer in the dashboard to look up.
- **A new time follows the last one.** It takes that one's day, length and
  bookings, and starts when it ends, or at the same start when it would run
  past midnight. A new open house takes the last one's hours and no day,
  because a second one is usually on another day.
- **A refused save names the time and marks the box,** "Viewing time 3: Pick a
  day.", with the reason under it and the cursor in it.
- **A time cannot take fewer bookings than it already has.** The window says
  how many people have booked each time.
- **A time that has started takes no booking,** and neither does a property
  that is no longer up.
- **Limits:** nine an hour from one visitor and to one email address.

## Apply to rent

A rental can take applications on its own page.

- **It is one of the rental's answers,** "Take rental applications", off to
  start with. An admin sets it on the open property. An agent sets it in their
  form, so switching it on a live property is a change an admin reviews like
  any other.
- **The card says what the form never asks for:** "never for ID or a SIN".
  The form has no box for a SIN, an age, a family, where somebody is from or
  whether they get public assistance.
- **It asks for** a name, an email, a phone number, the day they want to move
  in, how many people (1 to 20), where they have rented before, and
  references. Income is optional. "I agree to a credit check" is an answer:
  left unticked, the application still goes and reads "Did not agree to one".
- **Up to three files can be picked at once.** The good ones are kept, and the
  message names each one left out and why. Every Remove button names its file.
- **Files:** up to three, PDF, JPG, PNG or WebP, 10 MB each. The server reads
  each file's first bytes, so a program renamed to `.pdf` is refused. The box
  says "Don't send ID or your SIN."
- **Files are locked away.** They are stored like a job's résumés and open
  only for the site's admins and the agent whose property it is, always as a
  download. Nothing checks them for viruses, and the panel says so.
- **No files on a property from the public form.** Its poster has no account,
  so there is nowhere signed-in to open them. The form simply has no files
  box.
- **One application per person per rental.** A second one from the same email
  is told the same thing as the first, and nothing more is saved or sent.
- **The poster's email carries the answers** and how many files came. The
  applicant's says only that it arrived.
- **Limits:** nine an hour from one visitor and to one email address, sixty an
  hour to one rental, a hidden box only a bot fills, and the human check.

## The stages

Stages are for the poster. Nobody is emailed when one changes, with one
exception.

- **An enquiry:** New, Replied, Viewing booked, Done.
- **A rental application:** New, Contacted, Accepted, Not going ahead.
- **Somebody already emailed is shown the day it went,** and no tick box,
  because nobody is emailed twice.
- **The stage is kept when the email fails.** The message about it is orange.
- **Not going ahead asks first.** The question has "Email them too", unticked.
  Ticked, the applicant gets one fixed email: "Thank you for applying to rent
  [the property]. Your application will not be going ahead this time." It is
  sent once, however many times the stage is set.
- **A visitor never sees a stage.**

## Where the poster reads them

- **An admin's own property:** the dashboard's Messages, a tab for each kind. The poster's email has a link that opens the one it is
  about.
- **An agent's property:** the business dashboard. Each active or ended property has
  buttons with their numbers, such as "3 enquiries", "2 viewings" and "1
  application". Each opens a window of those people, where the agent sets a
  stage and downloads files. The window is in the address, so the email's link
  opens it. The email link in it starts an email with the property's name as
  the subject, and the phone number is a link that calls.
- **An agent's Viewings window** has the ones to come first, soonest at the
  top. The ones that have passed sit under them, latest first.
- **A property from the public form:** the email only. Its poster has no
  account.

## Views

How many times a property's page has been opened, all time, read from the
site's own traffic numbers.

- **In the dashboard:** a Views column on the Active and Ended tabs, a Views
  line on the open property, and Overview's "Most viewed", which counts the
  last 30 days of the properties that are up.
- **For an agent:** "Its page has had 73 views." on the property's card.
- **Overview also has "Enquiries this week":** the people who asked in the
  last seven days.

## When they are deleted

The background job that ends properties also deletes these.

- **90 days after a property ends:** its enquiries and viewing bookings.
- **30 days after:** its rental applications. Their files are queued and
  removed from storage.
- **The numbers stay.** A property keeps how many of each it had, so an old
  property still reads "12 enquiries" after the people are gone. The agent's
  window then says "No enquiries are kept for this property."
- **The dashboard gives the day.** Once a property has ended, each record's
  Details read "Deleted on Apr 4, 2027." Before that it says how many days
  after the end.
- **Deleting a property** deletes them all at once.
- **An admin can delete** an enquiry or an application from its row. A
  viewing booking has no delete: its visitor cancels it, or its time is
  removed.

## Edge cases

- **A property ends with viewings booked:** nobody is emailed. Its page says
  it is no longer available and the times take no more bookings.
- **A private-link poster wants an open house:** not in this build. An admin
  can add one for them from the dashboard.
- **A visitor books a time and asks a question too:** each is its own record
  in its own row.
- **The Real estate page is switched off or members-only:** the forms refuse a
  visitor who cannot open the page. A cancel link still works, because the
  link itself is the key.

## Where it lives

- `drizzle/0180_cms_real_estate_enquiries.sql`: the tables for enquiries, open
  houses, viewing times, bookings, applications and their files, the
  applications answer on a property, and the three kept numbers.
- `src/server/real-estate/enquiries.ts`, `times.ts`, `viewings.ts`,
  `rental-applications.ts`: the four records.
- `src/server/real-estate/visitor-forms.ts`: the hourly limits and the one
  check that a property is up.
- `src/server/real-estate/visitor-mail.ts`: every email here.
- `src/server/real-estate/property-counts.ts`: views and the kept numbers.
- `src/server/real-estate/open-house-calendar.ts`: the calendar file and feed.
- `src/lib/api/real-estate/visitor-forms.ts`: the five doors a visitor uses.
  Each is listed in `src/app/open-endpoints.ts` with its reason.
- `src/lib/api/real-estate/people.ts`: the admin's doors. An agent's are in
  `owner.ts` beside the rest of the business dashboard.
- `src/components/real-estate/public/`: `ask-about-property.tsx`,
  `book-viewing.tsx`, `apply-to-rent.tsx` and `open-house-lines.tsx`.
- `src/components/real-estate/real-estate-times-dialog.tsx`: the one window
  for open houses and viewing times, used by admins and agents.
- `src/components/real-estate/owner-people-dialog.tsx`: an agent's window of
  people.
- `src/routes/real-estate_.viewing.tsx`: the cancel page.
- `src/routes/api/v1/real-estate/application-files/$fileId.ts`: the guarded
  download.
- `src/lib/real-estate/real-estate-times.ts`: the rules for both kinds of time,
  read by the window, the page and the server.
- `src/server/real-estate/visitor-forms.test.ts` tests all of the above, and
  `src/components/real-estate/real-estate-windows.test.tsx` clicks through the
  times and Units windows. `owner-people-dialog.test.tsx` beside it covers an
  agent's window of people, and `public/visitor-forms.test.tsx` the forms.

## Trying it

- A property with open houses and viewing times:
  `http://eat-drink-toronto.localhost:3015/real-estate/semi-on-carlaw-avenue`
- A building, for "Which unit":
  `http://eat-drink-toronto.localhost:3015/real-estate/quay-lofts`
- A rental that takes applications:
  `http://eat-drink-toronto.localhost:3015/real-estate/one-bedroom-by-the-lake`
- The chip and Subscribe:
  `http://eat-drink-toronto.localhost:3015/real-estate`
- The rows: `http://localhost:3015/admin/real-estate?section=enquiries`,
  `?section=viewings` and `?section=applications`
- An agent's buttons: `http://localhost:3015/my/business/properties`
- `http://localhost:3015/my/enquiries`
