# Posts

Each site has a Posts page. An admin writes dated posts in Admin → Posts, and
visitors read them at `/posts`, with each post at `/posts/<address>`.
`posts-dashboard.md` covers writing and publishing, and `post-pages.md` covers
what readers see.

## Rules Tyler set

- **Posts can show listing cards inside the body.**
- **Posts share the directory's categories.** They are filed through the same
  `category_relationships` table as listings, with the content type
  `post`.
- **Posts get their own table.** The shell's written pages are not widened:
  a written page is only a title, an address and a body, and stays that way.
- **CMS has its own writing box for posts.** Chosen on 17 Sep 2026 over a
  stack of separate text boxes and over changing Custom Shell first. The
  shell's editor only allows its own fixed list of blocks, and an app never
  edits a shell file.
- **No comments, no author pages, no scheduled publishing** in this version.
- **Only posts have the new writing tools** (29 Dec 2026: "Posts only"). An event
  keeps the writing box it had.
- **Everything readers see waits for Update** on a published post (29 Dec 2026).
- **Guides are posts** (29 Dec 2026, "Go for 1", to folding Guides into Posts).
  The Guides row, the Guides page, a guide's own page and the Latest guides row
  are gone, and a post has the map a guide had (`post-pages.md`).
  - **Each old guide became a post** of the kind Guides, with its places in the
    same order (`drizzle/0186_cms_guides_into_posts.sql`). One that was published
    waits at Ready and a draft at Writing, so none is public until somebody
    publishes it.
  - **An old `/guides` address opens nothing** (Tyler: "the old guides are just
    test, dont need to forward them").

## What a post is

- **The table:** `posts`, from `drizzle/0080_cms_posts.sql`, with the columns
  `drizzle/0184_cms_posts_dashboard.sql` adds.
- **The address:** unique on its own site. Two sites can each have a
  `best-bakeries`. A title typed on a new post writes the address until the
  address is typed in directly, and a clash is numbered, like
  `best-bakeries-2`.
- **Draft or published:** a new post is a draft. A draft is never readable by
  a visitor, by its address or anywhere else.
- **The published date:** set the first time a post is published and kept
  after that, so taking a post down and putting it back does not move it. An
  admin can pick an earlier day.
- **One kind and one series at most**, and as many categories as fit.
- **Deleting a site** deletes its posts. Deleting a post removes its category
  tags, its pins and its place in a series. The listings and categories it
  pointed at stay. Deleting a category removes it from its posts, and from a
  change waiting for Update. The warning before the delete counts those posts
  separately from the listings.
- **A link typed without https:// is given it.** "example.com" becomes
  `https://example.com`, and "joe@diner.com" becomes an email link. Anything
  else says "That isn't a web address." under the box. `linkAddress` in
  `src/lib/posts/link-address.ts` holds the rule, for events too.

## Listing cards

- **What is stored:** only the listing's id. The name, photo and rating are
  read from the listing each time the page is drawn, so a renamed listing
  shows its new name.
- **When a card is skipped:** a listing that is a draft, deleted, or on
  another site draws nothing, and the rest of the post is unchanged. The
  editor says so on the card: "a draft, so the post skips it", or "It was
  deleted".
- **While the directory page is switched off**, posts show no cards, because
  each card links to a listing page that would not open.
- **Limits:** 100 cards per post. A card sits between paragraphs, never inside
  a list or a quote.
- **A hidden card takes no number**, so readers never see 1, 2, 4.
- **The rules for the body** are in two files. `src/lib/posts/post-body.ts` is
  what an event may hold: the shell's written page, plus cards.
  `src/lib/posts/post-blocks.ts` adds the blocks only a post may hold.

## Person cards

"/" in the words has Person card, for somebody on the People page (Tyler's pick,
29 Dec 2026).

- **What is stored:** only the person's id. The card draws their photo, name and
  role as they are when the page is read.
- **When it is skipped:** a draft, somebody off the lists or deleted, or while the
  People page is closed to the visitor. The editor says so on the card.
- **On their page,** "Posts about Anna Lee" shows up to six published posts that
  hold their card, newest first. `directory_post_people` keeps who is in each
  post, so their page never opens every post's words. A change waiting for Update
  doesn't count until it is updated.
- **A template keeps no person cards,** as it keeps no listing cards.
- **The link box** finds people and roles by name too.

## Featured posts

Featured is a free editorial switch. Featured listings and events are bought
through Stripe. A featured post is not, and switching it on creates no plan,
checkout or paid spot.

- **A featured post goes to the top of `/posts`** and first in a home page row
  that picks the newest.
- **Several go newest first among themselves**, then the rest follow.
- **A category row stays about its category.** A featured post from another
  category does not join it.
- **Everywhere else keeps newest first:** category pages, the feed, More to read
  and Most read.
- **How long it lasts:** with no end, through one last day, or between two days
  every year, which may run over New Year. The days are the site's own.
- **It is worked out when the page is read**, so nothing has to run at midnight.
  `isFeaturedOn` in `src/lib/posts/post-featured.ts` and `featuredOnDay` in
  `src/server/posts/cards.ts` are the same rule, for the browser and the
  database.
- **No mark on the public card.** A featured post is moved, not labelled.

## How often a post is read

- **A view is one opening of the post's page**, reported by the same small ping
  every public page sends. An admin's own visits are not counted, and neither are
  robots. Open a post signed out to see the number move.
- **Views follow a post to a new address.** The tracker counts by address and day,
  so `post_addresses` keeps each address a post has had and the days it held it.
  When another post takes an old address, the views from before that day stay with
  the first post. Until 29 Dec 2026 a rename started the count again.
- **Listings and events keep the old rule.** Their counts stay with the address.
- **The days are UTC days**, as the tracker writes them. A day nobody opened the
  post has no row, and none is made up for it.
- **Every Most read list uses these numbers.** `src/server/posts/addresses.ts`
  adds them up.
- **A very busy day can lose a post's views to "(other)".** The tracker keeps 200
  different addresses a day per site. That is the shell's tracker, and it applies
  to listings and events too.

## Where posts appear

A published post appears in all of these and a draft in none of them.

- **`/posts`, its own page, and the pages of its kind and series**
  (`post-pages.md`).
- **Category pages:** the 6 newest posts filed under a category, under its
  listings, with "All posts about Pizza" when there are more. Settings can put
  them above the listings, three of them, so the places stay in sight. A pinned
  post is first. A category's listing count does not change.
- **The feed** at `/feed.xml`, mixed with listings, events and jobs,
  newest first.
- **The sitemap:** posts are in numbered files (`sitemap-files.md`). Kinds and
  series are in the flat part.
- **Whole-site search:** the title, summary and words, captions included, and a
  series by its title and introduction.
- **Search suggestions** on the directory (`directory-search-suggestions.md`).
- **A home page row** (`home-page-rows.md`), unless the post is kept off the home
  page.
- **The search-engine block** (`BlogPosting`). Its modified date is the last
  Update, not the last save.

## How long a post takes to read

- **"4 min read" is the body's words at 200 a minute**, rounded to the nearest
  minute and never below one, because "0 min read" says nothing and a post with
  three words still has to be opened. Questions, boxes and tables count.
  Listing cards don't.
- **It is worked out when the post is saved** and kept in `read_minutes` on
  `posts`, so drawing a page of cards never fetches twelve article bodies to
  print twelve small numbers. The rule is in `src/lib/posts/read-time.ts`.
- **Posts written before 25 Sep 2026 all say "1 min read"** until they are next
  saved. The column started at 1 for every existing post rather than counting
  words in SQL, which would not have agreed with the helper that counts them
  everywhere else. Opening a post and saving it fixes its figure.

## The Posts page's on/off switch

`/posts` is a page on the Pages screen, so it can be switched off or kept for
members like any other page.

- **Switched off:** `/posts` and every post page are not found.
- **Members only:** a signed-out visitor is sent to sign in.
- **Anything but open to everyone:** posts leave the feed, the sitemap, search
  and category pages. None of those advertise a page the visitor could not
  open.
- **How fast:** the Posts pages follow a switch change at once. Category pages,
  the feed and a post's listing cards can take up to two minutes, because the
  public page cache keeps an answer that long and the Pages screen belongs to
  the shell, which does not clear it.

## Things to know

- **Dates are the site's own day.** The server works the words out in the
  site's time zone and sends them finished, so the server and the browser print
  the same day. A post published at 9pm in Toronto shows that day's date on the
  Posts page, on its own page and in a home page row, wherever it is read from.
  Until 29 Dec 2026 these were UTC days.
- **A written page can no longer be made at `/posts`.** The page check refuses
  any address a coded page answers on. A written page made at `/posts` before
  this existed is hidden behind the Posts page.
- **A written page under `/posts/`**, such as `/posts/about`, can still be
  saved, but the post route answers that address first, so it never shows.
  Refusing it would mean editing the shell's written-page check.
- **Copying a site** ("new site from existing") copies the kinds, post templates, own
  fields and settings, and no post or series.
- **Locally**, the feed and the sitemap only answer on a site's own address,
  like `http://my-project.localhost:3015/feed.xml`. Plain `localhost` answers
  404 for both.
