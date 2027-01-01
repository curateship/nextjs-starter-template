# What visitors see of City tracker

`city-tracker.md` holds the rules behind it.

- **One switch decides everything.** Places show nowhere on the site until the
  City tracker page is open to that visitor, in Settings → Public pages. It
  starts switched off. That covers the pages, search, suggestions, the sitemap,
  the feed, share pictures, home page rows, category pages, saves, tips, the
  line on a listing and the Just opened tag
  (`src/server/city-tracker/access.ts`).
- **A draft reaches nobody** but an admin's preview.
- **While the Directory or People page is closed to a visitor,** no place links
  to a listing or names a person.

## The City tracker page

`/city-tracker`, with a search box and one line of numbers: "In December: 12
opened, 5 closed. 31 being built now."

- **Each number opens its list:** the month's page, or the page narrowed to what
  is being built. While this month is empty the line is last month's.
- **Four groups:** Opening soon, Open, Under construction, Closing and closed,
  with four places each and "See all". What opens soonest comes first in the two
  still to open, and what changed last in the other two.
- **One list instead,** 24 a page, as soon as anything is searched, filtered or
  sorted.
- **Filters:** status, kind, neighbourhood and the site's own fields, each with
  how many it would show. They live in the address, and one that is gone is
  dropped.
- **Sort:** Latest change, Opening soonest, Name and Most viewed. Opening soonest
  leaves out what has opened.
- **The newsletter box** says "Get city news by email", and whoever joins is kept
  with the source "City tracker". Its switch and words are Sign-up box
  in the dashboard's left ⋮ (`post-pages.md`).

## The other pages

- **A page per status:** `/city-tracker/status/opening-soon`, `just-opened`,
  `under-construction` and `recently-closed`. The last starts with "Closing
  soon".
- **A page per kind:** `/city-tracker/kind/condos`.
- **A page per month and per year:** `/city-tracker/month/2026-12` and
  `/city-tracker/year/2026`. Something cancelled is named apart and never
  counted as closed. A month with nothing in it has no page. A date that names
  only a season or a year is under "Sometime in 2026".
- **Busiest neighbourhoods:** `/city-tracker/neighbourhoods` counts the last 12
  months. It reads the same history as every other number and is not kept for an
  hour, so the two never disagree.
- **Fewer than three places** keeps any of these out of the sitemap and asks
  search engines not to list it.

## A place's page

`/city-tracker/<address>`: the name, status and date, photo, facts, summary,
write-up, timeline, more photos, people, news links and share buttons.

- **"Before this"** names what was there. The closed place says what it is
  becoming, once that one is published.
- **With no summary typed,** the line is made from the fields: "A condo in
  Leslieville, opening spring 2027." No AI is used.
- **"Opens in 12 days"** shows from 60 days out, for an exact day only.
- **For Google** it is a plain schema.org `Place`. `LocalBusiness` is for a
  business a customer can visit, which a building site is not.

## Cards

- **Photo cards, squares or a compact list.** A list of one kind uses that kind's
  style. A list of several uses Cards in the left ⋮, except a month's page,
  which is always photo cards.
- **One label beside the status,** the first that fits: the last day, the
  countdown, "Was due", then "Updated" for 7 days after a change.
- **No photo** draws the kind's icon on the status's colour.

## Send a tip

`/send-a-tip` has a page switch of its own and needs the City tracker page open
too. It asks what happened, the name, where it is and an email, and takes a date,
a link, a few words and one photo. Nothing reaches the site until the link in the
email is clicked. The limits are the ones Suggest a person has
(`src/server/directory/form-limits.ts`).

## Around the site

- **A listing's page:** "On City tracker: opened December 2026". On a closed
  listing it never says what is coming next.
- **"Just opened"** on a listing's card for 30 days, wherever the card is drawn.
  With a rough date it counts from the date's last day or from the day it was
  marked open, whichever is earlier. The tags for a whole page of cards are one
  read. On a written post and an award it needs the page open to everyone,
  because those pages are kept for every visitor alike.
- **A category's page:** "What's changing in Leslieville", up to eight places,
  then "See all".
- **A person's page:** "Opening next", with what they have still to open.
- **Search, suggestions and the feed** show the status beside the name.
- **The home page** has three rows (`home-page-rows.md`).
- **Saved lists** hold places. A place that is unpublished drops out and comes
  back. Saving sends no emails.
- **Report a problem:** Wrong details, It has opened, It hasn't closed, and
  Something else. "It hasn't closed" needs an email.
- **Renaming** a place or a kind forwards its old address.
