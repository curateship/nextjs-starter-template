# The Posts dashboard

Admin → Posts, at `/admin/posts`, is one three-panel dashboard laid out as the
Events dashboard is (`events-dashboard.md`). Task posts/01, built 29 Dec 2026
from its mock (https://claude.ai/artifact/VVACFtX2edyEC2ywuGDENq). `posts.md`
holds Tyler's rules and what a post is. `post-pages.md` holds what readers see.

- **Getting to it:** no menu links to it until an admin adds `/admin/posts` in
  Settings, the same as every other dashboard of this app.
- **Where the code is:** `src/components/posts/posts-dashboard/`. The frame is
  `posts-dashboard.tsx`, each row is a file in `sections/`, and the post on the
  right is in `post/`.
- **The address:** `src/lib/posts/posts-dashboard-search.ts`. Posts is the row
  with no `section`, and an unknown one opens it. The open record is `?open=`.
  An old link with `?status=draft` opens the Writing tab.

## The rows

- **Overview:** widgets, no right panel. Published this month, Views this week
  and Unfinished posts on top, then Rising and falling and Nobody opens. Most
  read in 30 days can be swapped in.
  - **Rising and falling** sets the last 7 days against the 7 before: the five
    posts that gained most and the five that lost most. A post up for less than
    14 days is left out, because it has no week before to compare.
- **Posts:** five tabs, Published, Needs you, Ready, Writing and Idea, each with
  its count.
  - Published starts with the newest date. Ready, Writing and Idea start with the
    last saved.
  - **Needs you** holds the posts waiting on an admin, each with its reason in
    amber: Ready to publish, Change waiting, what is missing, or Time to check
    again. Ready posts come first, then a change waiting for Update, then ones
    that need work, then ones due a check. They stay in
    Published or Ready too, so the tab counts add up to more than the posts.
    It was a block on the left page until Tyler asked for the tab on 29 Dec 2026.
    Every heading sorts, and the server sorts the whole list.
  - **Status** is a column of chips left of Kind: an amber one for each reason the
    post is on Needs you, or a green "Ready" when a published post needs nothing
    (Tyler, 29 Dec 2026).
    A post says the same on every tab. Idea and Writing posts aren't checked, so
    theirs is a dash. A list too narrow for the column, such as on a phone, has
    the status under the title, in coloured words.
  - **Search** finds a post by its title or its address. A new title waiting for
    Update is found too, and so is the title readers still see.
  - **Filter:** Show (Needs work, Time to check again, Nobody opens), kind,
    category, series, and which days the Views column counts.
  - **Mass select:** Set a category, Set a kind, Publish, Unpublish, Feature,
    Stop featuring, Delete (`changing-many-records.md`).
  - **A copy** is a draft called "Best patios (copy)", with no views and no
    published date.
- **Series:** several posts told in order. Each has a title, an introduction, a
  cover, and its posts, which are dragged or moved with the arrows. A post is in
  one series at most, so adding it to a second one asks first. Deleting a series
  leaves its posts alone.
- **Kinds:** the site's own list, such as News or Interviews, each a name, a
  colour and an address for its page. Deleting one leaves its posts with no
  kind, and the question counts them first.
- **Post templates:** headings, and any words under them, that a new post can start
  from. A site holds up to 50. A post never changes when its
  template does.
- **Custom fields:** the site's own post fields. It is the Listings dashboard's
  Custom fields row with a list of its own.

The Dashboards block's ⋮ hides any row but Overview and drags them into order.

## Stages

- **Four stages:** Idea, Writing, Ready, Published (Tyler, 29 Dec 2026: "The
  same four everywhere"). A post's `status` is still draft or published, and
  every public read goes by that alone. `stage` says how far a draft has got.
- **Drafts from before the stages** are at Writing. A post taken down goes to
  Ready.
- **Stage, in the post's ⋮,** moves it. Between the first three it saves at once.
  Into Published it asks "Publish Best patios?" and out of it "Take down Best
  patios?" (Tyler: "Ask first").
- **There is no board** (Tyler, 29 Dec 2026: "remove the board feature"). The
  tabs show the same stages.

## The left page

One page of blocks per site, shared by its admins, in `directory_post_pages`.

- **Dashboards:** the rows above. It cannot be deleted.
- **Categories:** a click narrows the Posts row to one.
- **Nothing suggests what to write.** A What to write next block and widget did,
  until Tyler had them removed on 29 Dec 2026: one click made a post, and the
  list changed under him.

## The post on the right

- **The panel is the words**, edge to edge. Everything else is in the header's
  ⋮, on three tabs: General, Cards and Google, and Views.
- **"/" on an empty line** opens the list of blocks. There is no Add button on a
  post or a post template (Tyler, 29 Dec 2026: "remove add button").
- **The big window** opens from "Big window" at the foot, beside the Outline. It has a wide column
  and the outline always open beside it.
- **There is one editor, not two.** The panel and the big window draw the same
  one, so there is one copy of the words, one undo and one save
  (`usePostEditor` in `src/components/posts/post-document-editor.tsx`).
- **It saves itself** 700ms after the last change. The line on top of the words
  says "Saved", "Readers still see the old version", or what is stopping the
  save, with the word count beside it (Tyler, 29 Dec 2026: "Put it on top
  instead"). A post with no title is not saved, and neither is
  an address that is half typed or taken.
- **Publish, Update and the rest save first.** When something can't be saved, the
  question shuts and nothing goes up, because the line on top says what to fix.
- **What a post still needs** is one amber sentence under that line, such as "No
  cover, no category". It wraps when it runs out of room and is never a row per
  reason (Tyler, 29 Dec 2026: "this shouldnt be 2 row. text should wrap").
- **The icon beside the ⋮** opens the post as readers will see it. A draft opens
  a page only admins can open, with a bar on top saying so and what readers
  won't see, such as a card whose place is a draft. A live post with a change
  waiting opens the same page, showing the change.

### Update

- **Typing on a published post never changes what readers see.** It is kept
  beside the post, in `pending`, until Update is pressed (Tyler: "Everything
  readers see").
- **The arrow beside Update** offers "Small fix", which puts the change up and
  leaves the Updated date alone, and "Throw away changes", which asks first.
- **What waits:** title, address, words, cover with its focus, shape, video and
  credit, summary, categories, kind, the site's own fields, the short title and
  the two boxes for Google.
- **What works at once:** Featured, Pin, Keep off the home page, the series, the
  published date and Unpublish. They say where a post shows, not what it says.
- **Unpublish keeps a waiting change** in the draft, and says so.
- **An old address forwards from the moment of Update**, never while somebody is
  typing. If another post took the address while the change waited, Update stops
  and asks for another. Unpublish keeps the old one and says so.
- **Nothing public reads `pending`.** `src/server/posts/publishing.test.ts`
  proves it against the pages, search, suggestions, the feed and the sitemap.

## Writing

- **"/" offers this list:** Picture, Gallery, Video, Listing card,
  Heading, Questions and answers, Highlighted box, Button, Table, Sign-up box.
  A block goes in at the cursor, and the next thing typed goes inside it.
- **Pictures** have a caption, words for a screen reader, and a credit with an
  optional link. A gallery holds 2 to 12.
- **A video** is a YouTube, TikTok or Instagram link.
- **A listing card** is Large, or Small, one row with a small photo. Its Number
  switch counts it among the numbered cards.
- **The Link box takes a name** as well as an address. It offers this site's
  listings, events, posts, deals, jobs, properties and categories that a
  visitor can open, and saves the page's short address, so a rename doesn't
  break it.
- **The outline** lists the headings. Dragging one, or its arrows, moves its
  whole section, down to the next heading of the same or a higher level.
- **"640 words, 3 min read"** changes as he types, by the card's own rule.
- **"Save as a template"** in the ⋮ copies the headings and words. It leaves out
  listing cards, pictures and videos.
- **Only posts have these.** An event keeps its own writing box, and the server
  drops every one of these blocks from an event
  (`src/lib/posts/post-blocks.test.ts`).

## The ⋮

- **Categories:** over the box are up to six chips, the categories this post's
  places share most. One click adds one, and nothing is added by itself.
- **Photo:** under the upload are the photos of the places in the post. One
  picked there starts with the place's name as its credit. Deleting a listing
  leaves its photo files alone, so the cover stays.
- **Focus:** the spot every crop keeps in view. A new photo puts it back in the
  middle.
- **Shape:** Wide strip, Taller, or Full width of the page. Cards don't change
  shape.
- **Video:** plays at the top of the post in place of the photo.
- **Featured:** off, on with no end, until a day, or every year between two
  days. `posts.md` has the rule.
- **Pin:** first under "Posts about Pizza" on that category's page. One pin for
  each category, so a new one replaces the old and says which. The pin goes when
  the post leaves the category.
- **Keep off the home page:** no row picks it. A row where it was picked by hand
  still shows it.
- **Published date:** today or an earlier day, never a day to come. A draft can
  have one set too, and the first publish keeps it.
- **Cards and Google:** a picture of the Google result and of a shared link, two
  boxes for Google's title and description, and a short title of up to 80
  letters that cards use. Empty boxes show in grey what is used instead.
- **Views:** by day for 7 or 30 days, or by month for a year.

## Posts that need somebody

- **Needs work:** no cover, no category, no summary and no first sentence to
  stand in for one, a listing card readers can't see, or a link to a page on
  this site that no longer opens. Only Ready and Published posts are checked. An
  old address that forwards is fine, and links to other sites are never checked.
- **Time to check again:** published, updated or checked over a year ago. A post
  featured every year also joins in the 30 days before its season, when nobody
  has looked at it since the last one ended.
- **"Still right"** clears it for another year, and readers see "Checked
  Dec 29, 2026".
- **Nobody opens:** published over 30 days ago with no views in the last 30.
- **None of it stops a post going out.** The rules are in
  `src/lib/posts/post-upkeep.ts`.

## How it is stored

- `drizzle/0184_cms_posts_dashboard.sql`: `post_kinds`, `post_series`,
  `post_templates`, `post_settings`, `post_category_pins`, `post_addresses`,
  `directory_post_pages`, and the new columns on `posts`.
- `drizzle/0185_cms_newsletter_sign_ups.sql`: the emails waiting for their
  confirm link.
- `drizzle/0186_cms_guides_into_posts.sql`: turns each old guide into a post.
- **All three are owed on live** until the next deploy runs them.
- **Copying a site** takes the kinds, post templates, own fields and settings. No post
  and no series comes across.
