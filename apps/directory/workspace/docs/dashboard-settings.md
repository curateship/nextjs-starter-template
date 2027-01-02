# The settings in each dashboard's left ⋮

Every setting of this app is in the left ⋮ of the dashboard it is about. Until 1
Jan 2027 they were three pages under Settings: Directory, Listing badges and
Newsletters.

## Rules Tyler set

- **"Move settings in settings page into appropriate 3 dot dropdown settings"**
  (1 Jan 2027).
- **"Never put direct redirect links in this 3 dot dropdown"** (31 Dec 2026). So
  nothing in the ⋮ leaves the dashboard, and the keys open their steps in place.
- **The AI keys stay in Settings, AI.** Every app uses them.

## What is where

A row says its answer beside its name. An on or off row flips right there. A row
with one box drops it under itself, and a row with more opens a view with a back
arrow.

| Dashboard | Rows before the toggles | Toggles and their rows |
| --- | --- | --- |
| Listings | Claims, Time zone, Clear cached pages | **Directory page:** Page, Title and intro, Listing order, Category cards, Map, Search by town. **Listing pages:** Neighbourhoods, Messages, Badges. **Deals and awards:** Deals title and intro, Deals sign-up box, Awards title and intro. **Member and business dashboards:** Member title and intro, Business title and intro |
| Events | Time zone | **Events page:** Page, Title and intro, Festivals title and intro, Sign-up box |
| Jobs | Pay shown | **Jobs page:** Page, Title and intro, Sign-up box |
| Posts | Time zone | **Posts page:** Page, Title and intro, Cards, Large first post, Posts on top. **Post pages:** Cover image, one for each extra, Sign-up box |
| Real estate | Time zone | **Real estate page:** Page, Title and intro, Sign-up box. **Properties from owners:** Who can add, Property fees, Payment rate |
| People | None | **People page:** Page, Title and intro, Cards, Suggestions, Messages, Badges, Sign-up box |
| City tracker | Time zone | **City tracker page:** Page, Title and intro, Cards, City, Introductions, Sign-up box |
| Newsletters | Time zone, Never repeat, Who is writing | **The AI:** Model, four prompts, Banned words, Monthly cap. **Sign-up boxes:** one for each place |

- **Cover photo and Plans** are in the same tab (`shared-dashboards.md`).
- **Time zone is one answer for the whole site,** shown on six dashboards. It asks
  before it changes, because every day and time on the site moves with it.
- **A sign-up box is one answer** shown twice: on its page's dashboard and on
  Newsletters.
- **Page** switches the public page on and off, the same as Admin → Pages.
- **While a page is off,** its dashboard says so above the list.

## The public pages' titles and intros

- **Eight pages have their own:** Events, Festivals, Jobs, Deals, Awards, Real
  estate, People and City tracker. Directory and Posts already had theirs.
- **An empty box means the words the page started with,** so no site changed until
  somebody typed.
- **The title** is the heading, the browser tab and the trail on that page. The
  trail on a page under it, such as one job, keeps the plain name.
- **The member and business dashboards** have a title and intro too, saved with the others.
  `front-dashboards.md` says where each shows.
- **Limits:** 60 characters for a title and 200 for the line under it.
- **Events always keeps its line about the time zone,** under whatever is typed.
- **Saved in** `directory_settings.page_words` (migration 0193, which only adds the
  column). `src/lib/directory/page-words.ts` has the starting words.

## Keys

- **Two Google keys,** one under Map and one under Search by town. Each row has the
  steps to get one, a Test, and Remove.
- **Test** tries the saved key with Google and says what Google answered.
- **Neither key is sent back to the browser whole,** apart from the map's own, which
  every visitor's browser needs to draw the map.

## An address that opens one row

- **`?setting=`** on a dashboard opens its ⋮ at that row, such as
  `/admin/listings?setting=town-search`. `src/lib/directory/setting-names.ts` lists
  every name. Closing the ⋮ takes it out of the address.
- **`?setting=settings`** opens the ⋮ and no row.
- **The old addresses forward:** `/admin/settings/directory` to Listings' ⋮,
  `/admin/settings/listing-badges` to its Badges row, and
  `/admin/settings/newsletters` to Newsletters' ⋮ (`settings.moved` in
  `src/app/options.ts`).
- **A warning about a setting opens its row.** `SettingLink` in
  `src/components/directory/setting-link.tsx` does it, on this dashboard or another.
- **A list that waits for something switched off says so:** Claims, suggested people,
  and properties when owners can't add any. Requests sent before still show.

## Copying a site

- **Every setting comes along,** with each category and type as the copy's own. The
  titles and intros do too, so check them for the old city's name.
- **What stays behind:** both Google keys, who is writing, the mailing address and the
  sign-up boxes.

## Where it is in the code

- `src/components/directory/dashboard-settings/`: one file for each dashboard with
  many rows, `small-settings.tsx` for the rest, `shared-rows.tsx` for the rows
  several have, and `site-settings.tsx`, which reads them all once.
- `src/server/directory/site-settings.ts` reads them. Each saves through the door it
  always had.
- The rows themselves are the shell's (`docs/shell/three-panel-pieces.md` in the
  repo).
