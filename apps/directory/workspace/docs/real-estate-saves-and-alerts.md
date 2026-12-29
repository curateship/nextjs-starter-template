# Saved properties, alerts and the daily email

A signed-in visitor can save a property, ask to hear about new ones, and hear
when a saved one changes. All of it arrives as one real estate email a day at
most. Task real-estate/01, Parts 39 to 41. `real-estate-featured.md` covers
featured properties, the other half of the same slice.

## The rules from the task file (Tyler's picks, 22 Dec 2026)

- **"One real estate email a day at most"**, by the site's own calendar,
  naming every new match. A property in two alerts shows once.
- **Emails about a saved property are "On to start with."** The first save
  says so, and every email has a stop link.
- **Saved properties never show on a public profile,** even inside a public
  list.
- **An ended property stays in the list,** greyed, saying Sold, Rented or No
  longer available.

## Saving a property

- **Where the button is:** a bookmark on the photo of every property card,
  bottom right, and a Save button beside Compare on a property's page.
- **It opens the visitor's own lists,** the same lists their saved listings
  are in. A list holds listings and properties side by side. The menu also
  makes a new list.
- **Somebody signed out** is sent to sign in, and comes back to the same page
  with the Save menu open ("Finishing after signing in" in
  `directory-saves-featured-outreach.md`).
- **Only a property that is up can be saved.** Anything else answers "That
  property is not available to save." Taking a property out of a list works
  for an ended one too.
- **The bookmark is an outline until the property is saved, and filled from
  then on.** The button on a property's page says Save, then Saved. Both ask
  once the page has drawn, the way a listing's bookmark does
  (`directory-page-layout.md`). The lists are still read when the menu opens.
- **The menu says what saving means:** "We'll email you if its price drops or
  it sells. Every email has a stop link." The line shows while the property is
  in a list and those emails are on.
- **A deleted property leaves every list** with no trace.

## The Saved page

`/saved-listings` shows each of the account's lists, site by site, with its
listings and then its properties.

- **A property's line** is its photo, title, price and address. A hidden
  address stays without its number.
- **An ended property is greyed** and says what its own page says: Sold or
  Rented where its poster chose to show that, No longer available otherwise.
  It shows no price. It keeps its photo only where its page still has one.
- **The counts under a list's name** name both, "6 listings, 2 properties".
- **A public list that holds a property says "Properties stay off your
  profile."** under its name.
- **Each site with real estate emails has a Real estate emails card** under
  its lists. The card is described below.

## What an admin sees

Admin → Listings → Saved lists.

- **The count column is Saved,** and counts listings and properties together.
- **An open list has a Properties card** when it holds a property, with a
  remove button on each. An ended property is greyed there too.
- **The line on top says "10 in the list"** when the list holds both, because each
  card already counts its own and the longer words do not fit on one line.
- **Another site's admin sees none of it.**

## Alerts: "Email me new ones"

The button sits beside Filters on the Real estate page.

- **A click keeps what is in view as an alert:** the tab, the kind, the
  neighbourhood, the lowest and highest price, and the bedrooms.
- **It does not keep** the search words, the order, the map, the distance,
  Bathrooms, Free by, Furnished, Pets allowed, open houses this weekend, who
  listed it, or the site's own field filters.
- **The button's hint says so.** It names what an alert keeps, and when one of
  the others is on it adds which: "It can't use Pets allowed, so you hear
  about more than you see here."
- **One kind and one neighbourhood per alert.** Somebody who wants two
  neighbourhoods makes two alerts.
- **The button is lit while an alert for exactly that tab and those filters
  exists.** It then reads "Emailing you new ones", and a click on it deletes
  that alert.
- **Somebody signed out** is sent to sign in, and comes back to the same tab
  and filters.
- **20 alerts at most for one account on one site.** The next answers "You
  have 20 alerts here already. Delete one on your saved page first."
- **The same tab and filters twice is one alert.**
- **A kind or a neighbourhood the site no longer has is dropped,** so the
  alert narrows by what is left, as the page itself does.
- **Only properties that go up after the alert is made are emailed.** What
  was already on the page is never sent.

## The Real estate emails card

On the Saved page, one card per site. Deleting a list on that page asks by the
list's name, and says the listings and properties in it are not changed.

- **The switch "Email me when a saved property changes"** is on to start
  with. Off, a change is never emailed, and a change made while it was off is
  not told later.
- **Every alert is a line** in the words of its filters, "For rent, Condo,
  Leslieville, up to $2,500 a month, 2+ beds". A click opens the Real estate
  page on that tab and those filters. The bin beside it deletes the alert.
- **Why it is on the Saved page and not the account page:** the account page
  belongs to the shell, and the shell has no place there for an app's own
  card. The task file says "on their account page". The Saved page is where
  the properties themselves are.

## What counts as a change to a saved property

- **A price drop,** worked out the way `real-estate-property-page.md` says,
  while the property is up. The line reads "Price dropped from $989,000 to
  $949,000".
- **A new open house that is still to come.** The line reads "Open house Sat,
  Jan 10, 2 to 4 PM".
- **Sold or rented.** The line says what the property's own page says, so it
  reads Sold or Rented only where the poster chose to show that.
- **A property that is taken down or runs out of days sends nothing.**
- **Only changes made after the property was saved count,** and after the
  switch was last turned on.

## The one email a day

One email per account per site per day, holding the new matches and the
changes together.

- **It waits for an hour of quiet.** The email goes once the newest thing it
  would name is an hour old, so ten properties posted in one sitting are one
  email.
- **One a day by the site's own calendar.** An email late one evening in
  Toronto does not use up the next morning's.
- **A property in two alerts is named once.**
- **A property that ended before its email is left out** of the new ones.
- **A hidden address stays hidden.**
- **Each part names 25 at most.** With more new matches the email says "More
  matched than this email names" and links to the Real estate page.
- **Nothing is sent while the Real estate page is switched off.** The email
  waits, and goes once the page is back.
- **A send that fails is tried again** on a later look, ten minutes on.
- **The server looks every 10 minutes.**
- **The subject says what is inside:** "New on Eat Drink Toronto: Brick
  house, $899,000" for one new property, "Brick house: Sold" for one change,
  and counts for more, "2 new properties and 1 update on Eat Drink Toronto".
- **The button opens the one property,** or the Real estate page when the
  email names more than one thing.

## The stop link

Every real estate email ends with "Stop real estate emails from <site>".

- **The link opens a page with one button, Stop these emails.** Clicking the
  button stops every real estate email from that site for that account: its
  alerts there are deleted and the switch goes off.
- **Opening the link alone changes nothing.** A mail scanner opens every link
  in an email, and one of those must not delete anybody's alerts.
- **An inbox's own Unsubscribe button stops them at once,** with no page.
- **Saved properties stay saved,** and the switch on the Saved page turns the
  emails back on.
- **No sign-in is needed.** The link is signed, so it only ever stops the one
  account's emails it was made for.
- **A changed link stops nothing** and answers "That link did not work".
- **An inbox's own Unsubscribe button works too.** It sends the same address
  without opening a page.
- **Other sites are untouched.** Each site has its own alerts, its own switch
  and its own link.

## Where it lives

- `drizzle/0181_cms_real_estate_saves_alerts_featured.sql`: a saved item may
  hold a property, the alerts, and one row per account per site that holds
  the switch and the day of the last email.
- `src/server/directory/saves.ts`: lists and saved items, for listings and
  properties. `src/server/real-estate/saves.ts` is the property's own rules on
  top: only one that is up, on the site visited.
- `src/server/real-estate/alerts.ts`: alerts and the switch.
- `src/server/real-estate/alert-mail.ts`: the email's words, the stop link
  and the look every 10 minutes, which `src/app/server-options.ts` starts.
- `src/lib/real-estate/real-estate-alerts.ts`: an alert's words and address,
  and the rule that lights the button.
- `src/lib/api/real-estate/saves.ts`: the doors. The one a signed-out visitor
  reaches is listed with its reason in `src/app/open-endpoints.ts`.
- `src/routes/api/real-estate-mail-stop.ts`: the stop link's address.
- `src/components/directory/public/save-dropdown.tsx`: the save menu both
  kinds use. `src/components/real-estate/public/save-property.tsx` and
  `email-me-new-ones.tsx` are the two buttons, and
  `src/components/real-estate/real-estate-mail-card.tsx` is the card.
- **Tests:** `src/server/real-estate/saves-alerts.test.ts`.

## Trying it

The local test account has two properties saved that are up, two that ended,
and two alerts, on Eat Drink Toronto. No email is sent locally for them.

1. Open http://localhost:3015/real-estate while signed in, and click the
   bookmark on a card's photo.
2. Click "Email me new ones". The button lights. Click it again to delete the
   alert.
3. Open http://localhost:3015/real-estate/semi-on-carlaw-avenue and click
   Save. The button then says Saved.
4. Open http://localhost:3015/saved-listings for the saved properties, the
   greyed ended ones and the Real estate emails card.
5. Open http://localhost:3015/admin/listings?section=saved and click the list
   for its Properties card.
