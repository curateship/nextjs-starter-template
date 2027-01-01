# What readers see of the posts

The Posts page, a post's own page, the pages for a kind and a series, the card
they all draw, and the sign-up box. `posts.md` holds Tyler's rules.
`posts-dashboard.md` holds writing and publishing.

## The settings

They are two toggles in the left ⋮ of Posts
(`src/components/directory/dashboard-settings/posts-settings.tsx`). Each choice
saves itself. A site that never opened them has the starting answers.

- **Posts page:** its name, one line under the name, how posts look, whether the
  first one is large, and whether posts go above the places on a category page.
  - **The name** also changes the trail, the browser tab, "See all posts" and
    "Posts about Pizza". The address stays `/posts`, and Admin still says Posts.
  - **The look** is photo cards, rows with a small photo, or titles only. It is
    one choice for the Posts page, kind pages, series pages and category pages.
    Each home page row has its own (`home-page-rows.md`). More to read keeps
    photo cards.
- **Post pages:** a switch for the cover, and one for each extra below. Every
  one starts on (Tyler, 29 Dec 2026: "On, each with a switch").

## The Posts page

- **The band at the top** has the name, the line, a search box, a category, a
  kind, and Newest or Most read. All of it is kept in the address.
- **Only categories and kinds with a published post are offered.**
- **Newest** keeps featured posts first. **Most read** is views alone, over the
  last 30 days, because 7 are too few to order a whole list.
- **The first post is large** on the first page only, and not while somebody is
  searching, filtering or sorting by Most read.
- **12 posts a page.** Nothing found says so, with Clear filters.
- **A kind's page** is `/posts/kind/<address>`, with search and sort. **A
  series' page** is `/posts/series/<address>`, its published parts in order.
  Both exist only while they have a published post, both can go in the site's
  menu, and both are in the sitemap. An old address of either forwards.

## A post's page

The words sit straight on the page with nothing drawn around them. A contents
list is in a card on the right.

- **The words are a column about 70 letters wide.** Galleries, tables and a full
  width cover may be wider. A post with nothing beside it sits in the middle.
- **The cover** is a wide strip, taller, or the full width of the page, and on a
  phone the full width one runs to both edges of the screen. A cover video plays
  in its place.
- **The cover can be turned off** with Cover image in the left ⋮ of Posts. It leaves this page only. Cards,
  home page rows and shared links still draw it.
- **Under the title:** the kind, the published date, "Updated" or "Checked" with
  its day, the minutes to read, and the categories. "Updated" comes from Update
  only, never from Small fix. "Checked" replaces it when it is newer.
- **"Part 2 of 5 in Pizza month"** shows when more than one part of the series is
  published. Drafts are not counted.
- **The summary** is printed when somebody wrote one. The first sentence stands in
  for a missing one on cards, on Google, in shared links and in search, and not
  here, where it would show twice.
- **A picture opens large** on a click, with arrows through the post's others.
  The arrow keys, a swipe and Escape work. A listing card's photo is a link to
  the listing, so it isn't one of them.
- **A video loads its player only when it is clicked.**
- **A table wider than a phone scrolls inside its own box**, never the page.
- **The site's own fields** that are filled in show under the words.

### The extras, each with its switch

- **Places at a glance:** a folding list of the places in the post, in order. It
  needs three. A click jumps to the card.
- **Map of the places:** the post's places as pins, above its words, in the post's
  order. A click on a pin opens that place's card.
  - **It needs two places with a map pin,** and the Directory page's map switched
    on with its key. Without them the post has no map and no gap where one would be.
  - **No coordinates leave the server** while the map or this switch is off
    (`src/server/posts/map.ts`).
- **Contents on a phone:** a button in the corner that opens the headings. It
  needs two, and it goes away at the end of the words so it never covers the
  sign-up box.
- **Reading line:** fills from the start of the words to their end. It sits under
  the site's header when the header stays on screen.
- **Bigger text:** three sizes for the words, kept in the reader's browser.
- **Share buttons:** Copy link, Share, Facebook and Email, under the title and at
  the end. Share opens the phone's own list, and shows only where the browser has
  one. Copy link says "Copied" on the button. The address shared is the site's
  own, never the admin's.
- **Next and previous post:** by published date, or the parts before and after in
  a series.
- **Most read beside a post:** up to five from the last 7 days, on a wide screen.
  With fewer than three there is no card.
- **Sign-up box at the end:** see below. Its switch is Sign-up box, in
  the left ⋮ of Posts and of Newsletters.

### The Edit button

- **It shows only in a browser that has opened a post from Admin.** An admin
  signs in at the platform's address and that sign-in never reaches the site's
  own, so this page can't tell an admin from a reader.
- **How it knows:** the link from Admin carries a mark. The page keeps it in that
  browser and takes it out of the address at once, so a copied link never hands
  it on.
- **It is only a link.** Somebody who fakes the mark reaches a page that asks
  them to sign in.

### The contents list

- **It is a card headed "On this page"**, one line per top heading, and it sticks
  while the post scrolls past. The line being read is marked. A post with no
  headings has no list.
- **On a phone** it sits above the post when "Contents on a phone" is off.
- **Each heading's address is made from its own words**, like `#where-to-start`,
  so a copied link still lands there after a paragraph is added above. The same
  heading twice is numbered. A heading with no words is left out.
- **The rules are in `src/lib/posts/post-headings.ts`**, and the list and the
  words both read them.

## More to read

Every post page ends with three more posts, drawn as photo cards.

- **From the post's own categories first**, newest first, then topped up with the
  site's newest.
- **Three or nothing.** A site with one or two other posts shows no block.
- **Never the post being read, a draft or another site's.** Featured posts are not
  lifted here.
- **The rule is `morePostsToRead` in `src/server/posts/public.ts`.**

## The card

- **The photo fills the card** and the title sits in white over the bottom of it,
  with the site's name and the published date under it. A shade rises from the
  bottom, because a pale photo would swallow the white words.
- **The label is the kind, or the category when there is none** (Tyler: "Kind, or
  category if none").
- **One tag at a time.** New shows for 7 days after the published date, and
  Updated for 7 days after an Update. New wins. A post given an earlier date is
  not New.
- **The short title** is used here when there is one. The post's page, Google and
  search keep the full title.
- **With no cover** the card uses a YouTube cover video's still, then the first
  of its categories that has a photo. With neither it is a plain card with the
  same words.
- **The spot picked under Focus** stays in view in every crop.
- **The whole card is one link**, so the keyboard reaches it in one stop.
- **No line above the name and date on a photo card.** The Divider lines setting
  is a faint tint that can't be seen on a photograph. Tyler's call on 1 Oct 2026,
  after seeing it both ways.
- **The site's name is where a byline would be.** Posts have no author, and Tyler
  chose the name over an empty line on 25 Sep 2026.

## A shared link's picture

- **The cover**, or the YouTube still.
- **With neither**, a drawn picture with the post's title and the site's name, at
  `/posts/share-image/<address>`. It is drawn only while the Posts page is open to
  everyone.
- **The drawn picture is an SVG**, as it is for every kind of record in this app.
  Facebook's and X's own lists of picture types may leave SVG out. That was not
  checked, so look at a real shared link before counting on it.

## The sign-up box

- **Where on a post:** at the end of every post, or where the Sign-up box block is.
  A post with the block shows it there only, whatever the switch says.
- **Where else:** the City tracker, Events, Deals, Real estate, Jobs and People
  pages, the foot of every public page, and the home page as a row
  (`home-page-rows.md`). Not on a role's page or a neighbourhood's page.
- **One switch for each place,** with its heading and the line under it, under
  Sign-up boxes in the left ⋮ of Newsletters. Each page's own dashboard has its
  box too, and it is the same answer. The home page's box is only its row.
- **Never two on a page.** The footer leaves its own out when the page above it
  has one.
- **The line under the heading** is built from the main newsletter template's
  blocks, such as "Events, openings and closings, new places and deals." It starts
  "Every week:" while an automation that writes the newsletter is on. A line typed for
  that place wins.
- **How somebody joins:** they type an email, get a message, and click its link.
  Only the click puts them in CRM → Subscribers, with the tag "Newsletter" and the
  box they came from. Tags they had are kept.
- **Somebody who opted out before** is back on the list only through that click.
- **The same answer for every address**, so nobody can test who is on the list.
- **The link works for three days.** The box has the human check, takes 60 tries
  an hour for a site, and 3 an hour for one address.
- **With no email sending set up, no box shows on the live site.** On this Mac it
  always shows. The message goes to Admin → CRM → Inbox → Outbox, where its link
  can be clicked.
- **One system for every box.** `src/server/newsletter/sign-ups.ts` does the
  joining and `src/server/newsletters/boxes.ts` says which boxes are on.
- **What the law asks of a sign-up form** is in `newsletters.md`. Ours doesn't
  print a mailing address yet, which is Tyler's to decide.
