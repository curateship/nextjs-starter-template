# A site's home page rows

A site's home page is built in **Settings → Public pages → Front page**, the
shell's own builder, and it belongs to the site you are in. It was a second
builder of CMS's own, in Settings → Directory, until 27 Sep 2026; Tyler asked
why there were two places to build a page when the menu and the footer are built
in one place per site, and there was no good reason. There is one now.

The shell owns the row: its heading, the line under it, how wide it sits, where
it sits across the page, whether it is hidden, and which screens it draws on.
This app adds fourteen kinds of row to that builder, and this file is about those
fourteen. The shell's own kinds — plain text, a hero, the plans on sale,
testimonials, an FAQ, a logo strip and screenshots — are the same on every app
built from the shell and are documented once in the repo's `docs/shell/`.

## The fourteen kinds this app adds

- **Listings.** Cards for individual listings, narrowed to a category, ordered
  newest, featured only, top rated, A to Z or most viewed this week, and drawn
  as a grid, one under the other, or as a map with pins.
- **Category cards.** A card per category with its photo and how many listings
  sit under it.
- **Upcoming events.** The soonest events that are not over yet, as event
  cards.
- **Current deals.** The newest deals that are not over yet, with their
  headlines.
- **Latest posts.** Published posts, as post cards. What it shows is Newest,
  Most read this week, the posts of one series in order, or posts
  picked by hand in an order set by dragging. "The posts a row shows" below has
  the rest.
- **Festivals.** The festivals on now and coming up, soonest first, as the
  cards the Festivals page draws: the cover, the title, the dates and how many
  events. A featured one comes first among those on now, and first among those
  coming up. One that is over is never on the row.
- **Properties.** The newest properties for sale or for rent, as the cards the
  Real estate page draws: the photo, the price, the rooms and where it is.
- **People.** Cards for people, one role or every role, ordered newest, most
  viewed this week, or by name (`people-pages.md`).
- **Spotlight.** One person, large, with the start of their write-up. "The
  Spotlight" below has the rest.
- **Role cards.** A card per role, in the order of the Roles list, with how many
  people hold it. The photo is its most viewed person's, and without one the
  card is the role's colour. A role with nobody published has no card.
- **City tracker.** Places, one status or every one, ordered by latest change or
  opening soonest. The button beside the heading opens the City tracker page on
  the same choices (`city-tracker-pages.md`).
- **Kind cards.** A card per City tracker kind, made as Role cards are.
- **City tracker numbers.** One line: what opened and closed this month and what
  is being built. It hides itself when this month and last month are both empty.
- **Newsletter sign-up.** The box that joins somebody to the newsletter
  (`post-pages.md`). Its heading and line are the row's own. Left empty, the line is
  built from the main template's blocks. It has no other settings.

Upcoming events, Current deals and Latest posts are set up the same way: a
category or "every one of them", how many, 1 to 12, and how many columns.
The How many box can be emptied and retyped: it saves only a whole number
from 1 to 12, and anything else turns the box red with "From 1 to 12." under
it until it is fixed.
Festivals is how many and how many columns, with no category, because a festival
has none.
Properties picks For sale or For rent, then a kind or "Every kind", a
neighbourhood or "Every neighbourhood", how many, and how many columns. The
Kind box is left out on a site with no kinds, and the Neighbourhood box on a
site that named no neighbourhood category.
People picks a role or "Every role", an order, how many, and how many columns.
Role cards and Kind cards pick only the columns.
City tracker picks a status, a kind, an order, how many, and how many columns.
Its numbers have nothing to pick.
Listings adds an order and an arrangement; Category cards picks its categories
instead of filtering by one.

## The posts a row shows

- **Newest and Most read this week** can be narrowed to a category. Most read
  counts the last 7 days, and the newest fill whatever is left.
- **A post with "Keep off the home page" on** is left out of every row except one
  where it was picked by hand. A series row leaves it out too.
- **Newest keeps featured posts first**, as the Posts page does.
- **A picked post that is a draft is left out.**
- **How it looks:** photo cards, rows with a small photo, or titles only, and
  whether the first one is large. Each row has its own choice, and the Posts
  page's settings don't change it.
- **A row saved before 29 Dec 2026** is still Newest, photo cards, none large.
- **On a copied site** a row of picked posts or of one series becomes Newest,
  because neither comes across.

## The Spotlight

Tyler, 29 Dec 2026: "You, or it changes weekly".

- **With somebody picked** it shows that person until the pick changes. Once they
  leave the lists, the row goes back to changing by itself.
- **With nobody picked** it changes every Monday, by the site's clock, among
  people with a photo and a write-up. Whoever was shown longest ago is next, so
  nobody shows two weeks running while there is another choice.
- **The week's person is kept** in `directory_people_spotlights`, so somebody new
  on a Wednesday doesn't change it. When this week's person leaves the lists,
  another one takes over.

## How many columns

Every row that draws a grid of cards has a **Columns** box: **Fit the screen**,
or 1, 2, 3 or 4.

- **The number is a ceiling, not a promise.** A phone always draws one card per
  line whatever the row asked for, because four cards across a 390px screen is
  four slivers. The number is reached on a desktop, and a row asking for 4 goes
  1, then 2, then 3, then 4 as the window widens.
- **Fit the screen is what every row did before the box existed**, and it is
  what a row saved before then still does. Listings and Category cards fit four
  across at their widest; events, deals and posts fit three.
- **A row that is one card per line, or a map, has no Columns box.** The
  arrangement already decided. A number typed before switching to one of those
  is kept, so switching back to a grid brings it back.
- **The number never changes which records are read.** It travels with the
  row's saved fields to the browser rather than through the server's reader, so
  changing it does not clear the two-minute memory of what the row holds.

## The button beside the heading

Every one of these rows shows a handful of a longer list, so each carries the
way to all of it: **Browse directory**, **Browse events**, **Browse deals** and
**Browse posts**. The shell draws it as the page's main button at the end of the
row's heading line, and it carries the row's own filter — a row narrowed to
Cafés opens the browse page on Cafés. Festivals carries **Browse festivals**, which opens
`/festivals`. Properties carries **Browse properties**, which opens
the Real estate page on the row's tab with its kind and neighbourhood.
People carries **Browse people**, or **Browse chefs** and that role's page when
one is picked. A featured person gets no better place on these rows.
Category cards and Role cards have none: every card on that row is already a way in.

## Rules that hold for every one of them

- **A row fills the width of the page.** A row lines its contents up from the
  left, so a grid that did not ask for the whole width stopped short of the
  heading above it. Every public grid asks for it.
- **A row with nothing in it is dropped**, never drawn as a heading over an
  empty space. The app answers "nothing" and the shell leaves the row off.
- **A row follows the page it leads to.** A row of events is left off for a
  visitor who may not see the Events page, and the same goes for deals, posts,
  festivals, properties and the three rows of people. Festivals also need the Events page open
  (`festivals.md`). Every card on those rows leads to that page, so a row that survived
  would be a set of closed doors.
- **A map row needs a map key.** Without one it draws as a grid of the same
  listings, and the key is read when the page is drawn rather than stored with
  the row.
- **Each row is read on its own and remembered for two minutes.** Saving a
  listing, an event, a festival, a deal, a post, a property or a person clears
  that memory, so a record published a minute ago is on the page.
- **On a copied site** a People row keeps its role, because roles are copied. A
  Spotlight's pick is taken off, because people are not.
- **There is no limit on how many rows**, and no sample data: a site with
  nothing to show has no rows, not a row of examples.
- **A site with no rows draws its header and its footer with nothing between
  them.** It does not fall through to the deployment's own front page any more.

## Where the code is

`src/lib/layout/grid-columns.ts` turns a column count into the classes a grid
draws with, and holds the rule that a phone gets one card.
`src/lib/directory/front-page-kinds.ts` decides what one of these rows may
hold, and the editor panel, the public component and the server's reader all
clean what they are given through it. `src/app/options.ts` registers the fourteen
kinds with the shell and `src/app/server-options.ts` registers what fills them.
The panels are `src/components/directory/front-page-row-panels.tsx`, the public
side is `src/components/directory/public/front-page-row-content.tsx`, and the
reads are `src/server/directory/front-page-row-readers.ts`.

The rows themselves live in the site's own settings, with its menu and its
footer, so there is no table and no migration when a kind gains a field. The
old builder's table, `directory_front_page_sections`, was dropped by
`drizzle/0108_cms_drop_directory_front_page_sections.sql` after
`scripts/move-home-page-rows.mjs` moved every row onto its site's front page.

## Most viewed this week

A Listings row's fifth order (Tyler's pick, 24 Nov 2026: "Popular this week
row"). Picked in the row's Order box, after A to Z.

- **The last seven days, today included,** counted from the same daily
  figures Admin → Listings' Views column reads, by each listing's current
  address. An admin's own visits are never counted
  (`src/routes/api/v1/traffic/view.ts`).
- **A listing needs at least 5 views that week to rank.** Below that, a quiet
  week would fill the row with listings seen once.
- **The newest fill whatever is left,** so the row is never half empty, and a
  week nobody visited shows the newest listings.
- **It moves within two minutes.** The row is kept for two minutes like every
  front page row, then read again.
- **Where it is in the code:** `POPULAR_MIN_WEEK_VIEWS` and
  `POPULAR_WEEK_DAYS` in `src/lib/directory/front-page.ts`, and the
  `week_views` part of the query in
  `src/server/directory/front-page-row-readers.ts`.
