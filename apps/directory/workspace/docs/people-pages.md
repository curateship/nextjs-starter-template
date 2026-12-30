# What visitors see of people

The People page, a page for each role, one person's page, and every other page
people show on. `people.md` holds Tyler's rules.

- **One switch decides everything.** People show nowhere on the site until the
  People page is open to that visitor, in Settings → Public pages. It starts
  switched off. That covers lists, faces, search, suggestions, the sitemap, the
  feed, share pictures, home page rows, saves, claims and the badge
  (`src/server/directory-people/access.ts`).
- **While the Directory page is closed to a visitor,** nobody's page or card
  names a listing as their place, because the link would open nothing.

## The People page

`/people`, with the heading "People" and one bar to search by name and by place.

- **Groups:** a heading per role with 4 people under it and "See all". Somebody
  shows once, under their main role. Featured people come first, then the most
  viewed in 30 days. "More people" at the end is for anybody with no role.
- **One list instead,** 24 a page, as soon as anything is searched, filtered or
  sorted, and on a site where everybody has the same role.
- **Filters:** role, area and the site's own fields, each with how many people it
  would show. An area counts people who serve it and people whose listing is in
  it, each once.
- **Sort:** Name, Newest, Most viewed, and Nearest once a place is typed.
  Somebody with no place comes last under Nearest.
- **The map** puts one pin on each place, with everybody there behind it, and
  draws at most 100 people. A line under it says how many have no place. It
  needs the site's map key.
- **All of it lives in the address,** so a narrowed page can be sent to somebody.
  A role or area that no longer exists is dropped, and is not an error.

## A role's page

`/people/role/<address>`, such as `/people/role/chefs`.

- **The page says how many, and shows the role's introduction.** The same
  filters, minus the role.
- **Fewer than 3 published people** keeps it out of the sitemap and asks search
  engines not to list it. Links on it are still followed.

## Cards

- **Three styles:** squares, tall portraits and a compact list. A list of one
  role uses that role's style. A list of several uses the one in Settings →
  Directory → People, which starts at squares: the People page, a category page,
  a festival's "Who's appearing", home page rows and recently viewed people. The
  People box on a listing, an event and a post is always the compact list.
- **No photo** draws initials on the main role's colour. Every picture reads its
  focus dot. The photo on a person's page is as tall as it is on a computer.
- **"New"** shows for 7 days after somebody is published. It stays quiet for the
  first 30 days after the site's first person, or everybody would be new at once.
- **A tick** marks a page the person looks after themselves. Its hint says "This
  person looks after their own page.", on a card too. It never says their training was checked.
- **A bookmark** saves a person to a list, as it saves a listing. Somebody taken
  off the lists stays in the saved list, greyed, with the reason. The compact
  list inside a listing, an event or a post has no bookmark.

## One person's page

`/people/<address>`.

- **The band:** the name, the roles, the main button and Save. The trail
  is Home, People, the main role, and the name.
- **The narrow card:** the photo, phone, website, social links, Save to phone
  contacts, Message, Is this you?, and Report a problem. On a phone it comes
  first.
- **"Save to phone contacts"** downloads a contact card with the name, roles,
  phone, website, photo and first place. A private email is never on it.
- **Beside it:** the one line, the write-up, other names, areas, the site's own
  fields, Where to find them, Upcoming events, more photos, "Also at" each of
  their places, and the share buttons.
- **"Where to find them"** shows the address and whether the listing is open now.
  A place closed for good says so.
- **Under it:** posts about them, "More people like this" (same role, then the
  nearest) and recently viewed people. Recently viewed is kept in the visitor's
  own browser and shows the 4 most recent.
- **The share picture** at `/people/share-image/<address>` holds the photo, the
  name and the main role.
- **Google gets plain `Person` details.** Its "profile page" details are for
  people who belong to the site itself, such as its authors, so they are not
  used.

## Around the site

- **A listing's page:** a "People" box after its events, 8 rows and then "See
  all", which opens `/people?at=<listing>`.
- **Listing cards:** three faces and "+4", on the directory and the category
  pages only (Tyler, 29 Dec 2026).
- **A category's page:** a row of people at its listings, after the listings.
- **The directory's search** finds a place by who works there. The card says
  "Dr. Anna Lee works here". Places that match by their own words come first.
- **Suggestions under the search box** offer up to 3 people
  (`directory-search-suggestions.md`).
- **Site search,** the feed and the sitemap have people. In the sitemap they are
  in numbered files (`sitemap-files.md`).
- **Events and festivals** name who is there (`events.md`, `festivals.md`).
- **Posts** can hold a person card, and name people they are about
  (`posts.md`).
- **The home page** has three rows for people (`home-page-rows.md`).
- **A name in a listing's write-up becomes a link** to the person's page. Only a
  whole name of two words or more, with the same capitals, only the first
  mention, and only somebody linked to that listing. The saved words don't
  change.
- **"Opening next"** on a person's page holds the City tracker places they are
  behind that are still to open (`city-tracker-pages.md`).

## Reporting a problem

The link on a person's page opens the same window as a listing's
(`listing-problem-reports.md`). Its reasons are Wrong details, No longer works
here, "This is me and I want it taken down", and Something else. Asking to come
down needs an email address. The page stays up until an admin decides (Tyler, 29
Dec 2026).

## Where it lives

- `src/server/directory-people/public.ts` reads the pages, `cards.ts` the cards,
  `public-filters.ts` the filters and orders.
- `src/components/directory-people/public/` draws them.
- `src/routes/people*.ts(x)` are the addresses.
