# Commenting: one block, a row per network

Commenting on other people's posts is one block on the Projects dashboard's
left page, **Commenting**, with a row per network: Reddit, X, Medium and
LinkedIn. A row opens that network's lists in the middle and right of the
Projects dashboard, every project's posts in one list, with To look at,
Replied, Skipped, Today, Sent and Keywords as tabs first in the middle's
header. A project's Promote shows each network's own posts alone.

Tyler, 27 Nov 2026: "I want to take out reddit commenting and x commenting as
a block feature." He picked the 14 commenting parts of
`workspace/tasks/Content/04-carousels-and-commenting-blocks.md` (Parts 18 to
31) and answered: "Only networks in use" and, for a guest sent from Project,
"No commenting". They were built as a block per network on 28 Nov 2026; the
same day he merged them: "comebine all the commenting block to one block
called "Commenting" and just have one link "Reddit, X, Linkedin, Mediun". and
all the existing links now will be tabs here", pointing at the empty left of
the middle's header, and of the list dropdown: "We dont need this dropdown
when we have the tabs".

Until 28 Nov 2026 commenting lived inside each project. Tyler, 5 Nov 2026:
"I think its better that commenting lives within its project", first as a
Commenting row on each network's card, then from 27 Nov 2026 as "Reddit ·
Commenting" in Promote's dropdown. Those rules are replaced by the ones
below.

## The Commenting block

- **Put on once.** The server puts the Commenting block on the page, after
  the Dashboards block and the Research block ([tools.md](tools.md)), the first time any project comments on Reddit, X,
  Medium or LinkedIn (`withCommentingBlock` in `src/lib/social/projects-dashboard-page.ts`,
  `getProjectsPageAndSections` in `src/server/social/projects-dashboard.ts`).
  The page row remembers it was put there (`sections.commentingBlockAdded`),
  so a block deleted afterwards stays deleted; "/" puts it back. A page
  saved with the four blocks of one network each is read without them.
- **Only inside a project that comments** (Tyler, 28 Nov 2026: "it should
  only appear when inside a project that has commetning enablked"): on a
  project's page or its Research, or on the lists with that project in
  Filter, and only while it comments on a network. On the Projects dashboard
  itself, on a project that comments on nothing, and on the lists showing
  every project's posts, the block is not drawn. It keeps its place on the
  page (`projects-page-panel.tsx` leaves it out).
- **Its rows:** the networks that project comments on, each its name alone,
  with how many of its posts wait on To look at
  (Tyler, 28 Nov 2026: "there should be an amount of to look at here";
  `readToLookCounts` in `src/server/content-app/commenting-counts.ts`, read
  again as the list showing changes). The network showing is picked, with the Dashboards
  block's bar; the Dashboards block then has none picked. With no network in
  use it says so.
- **Its ⋮** holds, above Move up, Move down and Delete block (Parts 23 and
  27):
  - **Jobs** and **Ideas** for the network showing, or the first row while
    none is. Ideas reads "Reddit ideas · about 1¢", its price from the saved
    writer, as every AI button does (`price-before-you-press.md`).
  - **Self-promotion threads**, Reddit's, while a project uses Reddit.
  - **Pause Reddit everywhere**, one row per network commented on. The
    block is Commenting, so the row names the network alone (Tyler, 28 Nov
    2026: "remove the word "Commenting" here").
  - Ideas and the threads belong to one project, so while every project's
    posts show they ask "which project?" first (`pick-project-dialog.tsx`),
    then put that project in Filter.
- **Delete block hides it,** and commenting carries on.
- **A row opens the lists** with that project in Filter (Part 25). Clear in
  Filter shows every project's, where the block is left out.

## Which projects show

A project shows in a network's lists only while it comments on that network
(Tyler, 28 Nov 2026: "Add another section here for commenting to check off
and only have the block appear on project that has it turned on"):

- **New project** has a **Commenting** section under Networks: Reddit,
  Medium, X and LinkedIn, none ticked. Ticking one ticks its network too,
  since commenting needs the network; unticking a network unticks its
  commenting.
- **The project's ⋮, Networks tab,** has a **Commenting** group with a switch
  per commenting network it uses (`setProjectCommenting`). Off, the project
  leaves that network's lists (Reddit's Sent and Failed among them), Filter,
  the counts and the block's rows; its
  keywords, finds and sent comments are kept. Taking the network off takes
  its commenting off too.
- **Stored** as `promo_projects.commenting_networks`
  (`drizzle/0259_content_project_commenting.sql`). A project made before it
  comments on every commenting network it used, so nothing left the lists.
  The sample comments on Reddit and X.
- **The block's rows** are the networks any project comments on, and the
  project summary's "to answer" links to the lists only while the project
  comments on that network.

## The tabs

- **A network's lists are tabs** first in the middle's one header: To look
  at, Replied, Skipped, Today, Sent and Keywords, LinkedIn's People before
  Keywords. They are Content's own tab row (`project-tabs.tsx`), whose line
  slides from tab to tab, the same as Viral's Vault, Hooks and Formats.
- **There is no list dropdown** on these lists (`NetworkTabs` in
  `src/components/content-app/network-panes.tsx` draws tabs whenever
  `commenting-page.tsx` says the lists are the Commenting block's). A
  project's Promote keeps its own dropdown.
- **Reddit's Today and Sent in the header** (Tyler, 28 Nov 2026):
  - Today's Posts and Replies sit left of Filter ("move these buttons left
    of filter button"), with Skip (N) or Check again (N) once rows are
    ticked.
  - Sent's search is first, in the header's search spot ("search comment in
    the wrong spot"), then Check (N) once rows are ticked.
  - Sent has no Sent and Failed tabs: the header's ⋮, last, holds **Failed
    comments · N**, and on Failed **Sent comments** back ("Add 3 dot dropdown
    here and move failed comments there. Remove this 2 tabs"). Failed is
    `?list=failed`.
  - They are drawn into the header through `HeaderActions`, above a
    `CrmTable` like every list ([list-header.md](list-header.md), "One table
    for every list"). The header's post search shows on the post lists alone.
  - X's, Medium's and LinkedIn's Sent keep their Sent and Failed buttons on a
    row under the header: their header already has a ⋮ of its own (More)
    while Filter names a project.
- **No spinner while a list loads** (Tyler, 28 Nov 2026: "remove the loading
  spinning"): its place stays blank until the rows arrive. A spinner on a
  button that is working, or beside a keyword being searched, stays.
- **In a narrow header** the tabs give way first and scroll sideways inside
  their row, so the header's buttons keep their place. Checked at 1600, 1280
  and 390 wide.

`src/components/content-app/commenting-blocks.tsx` draws the block and
`commenting-page.tsx` the lists it opens.

## Every project's posts in one list

- **The address** is the Projects dashboard's: `/admin/projects?commenting=reddit`,
  with `view=` the list (none is To look at), `project=` and `keyword=` from
  Filter, `open=` the post, comment or keyword on the right, `list=failed`
  Sent's Failed list, `replies=` and `comment=` a sent Reddit comment,
  `retry=` a failed comment's words back in its box, and `window=jobs`,
  `ideas` or `threads` (`src/lib/content-app/commenting-search.ts`).
- **Each row names its project** first on its line ("Taskly · r/SaaS · 2 hours
  ago"), on the posts, Today and Sent, while every project shows
  (`project-names.ts`).
- **Filter** has Project and Keyword (Parts 18 and 31). Keywords belong to
  a project, so a project picked lets the keyword go, and each keyword names
  its project while every project shows. The keywords dropdown in the header
  picks the same keyword.
- **The right column is the open post's project's.** Comment as lists that
  project's accounts; the description, voice and AI spend cap the drafts use
  are that project's. An account picked is kept per project, so one picked
  on Taskly's post is never used on another project's. The server refuses
  an account from another project on every network as well (Reddit's
  `accountForFind`, and the X, Medium and LinkedIn send paths in their
  `posting.ts`).
- **New keyword asks which project** while every project shows (the Project
  row first in the add box, `project-pick-field.tsx`); with one project in
  Filter it goes in that one.
- **How the lists are read:** Reddit's keywords, posts and Today read every
  project's at once, with no project named (`listKeywords`, `listFinds`,
  `readToday`; admin only; a test checks another person's never come back).
  X's, Medium's and LinkedIn's are read project by project and put together
  (`every-project.ts`), since each of their reads checks its one project;
  a person has a handful of projects.
- **Warnings name their project** (Part 30): "X is paused on Taskly", and
  several fold into one line with a count ("X is paused on 2 projects:
  Taskly, Deskfit"). The search accounts and the reader browser are every
  project's alike, so "There is no X search account" names none.
- **Your own posts stay on the project's page.** A Today row or a repost
  pointing at one of your posts opens the project's Promote on it; a quote
  post's reply from X's Posts opens X's block on Sent.

## Keywords

The last tab of a network's lists (Part 24) lists every keyword on that network, each with
its project, its kind and whether its timed searches are on. The keyword
picked shows on the right with what the keywords dropdown does to it:
Search again, its words' mark (Names you, Names a rival), a watched account's
bell, Timed searches on or off, Show its posts, and Remove. Pause commenting
for that keyword's project sits at the right panel's foot. New keyword asks
which project first. One list serves every network
(`commenting-keywords.tsx`); X, Medium and LinkedIn hand it their own reads,
words and add forms (`commenting-keyword-networks.tsx`).

## Pause commenting

- **On one project:** Pause commenting at the foot of the keywords dropdown,
  while Filter shows one project, and at the foot of a keyword's right panel.
  Tyler, 14 Nov 2026: "remove this pause thing. that belings in the keyword
  dropdown". It holds back that network's commenting on that project alone;
  the project's own posts, warm-up and readings carry on
  (`promo_projects.paused_commenting`, `drizzle/0229_promo_commenting.sql`).
- **Everywhere** (Part 26): Pause Reddit commenting everywhere in the block's
  ⋮ holds back that network's commenting on every project, and the block
  says "Paused on every project. Your own posts still go out." It is kept
  with the person's Projects page (`sections.pausedCommenting`), apart from
  each project's own pause, so resuming everywhere leaves a project paused on
  its own still paused.
- **What waits:** a Reddit comment and an answer to a reply, a Medium response,
  an X reply, quote or answer, a LinkedIn comment and a LinkedIn connection
  request (`COMMENTING_JOB_KINDS` in `src/lib/social/options.ts`).
- **Pressed while paused,** each is refused with "Commenting on Reddit is
  paused on this project. Resume it at the foot of the keywords dropdown
  first." or "Commenting on Reddit is paused on every project. Resume it in
  the Commenting block's ⋮ on the Projects page first."
  (`refuseWhileCommentingPaused` in `src/server/social/pause.ts`).
- **Pressed before the pause,** it waits in the queue and goes once commenting
  is resumed, and can still be cancelled.
- **Pause in a project's ⋮, under Networks,** is different: it stops the whole
  network on that project, posts and comments alike.

## Old addresses and notices

Every address that opened a network's Commenting inside a project now opens
its lists from the Commenting block with that project in Filter (Part 21; `commentingBlockSearch` in
`src/lib/social/project-address.ts`, run by the project route before it
loads): `?side=commenting`, Reddit's `?view=`, `?post=`, `?retry=`,
`?replies=` and `?comment=`, the other networks' commenting `?tab=`, and a
found post's `?open=`. `/admin/comments` opens Reddit's Sent from the Commenting block. The
bell's notices write the block's address straight away (`commentingHref`),
so a new reply, a comment gone, one that did not go out, Names you and a
watched account each open the block's list and item (Part 28). The project
summary's "2 to answer" opens the network's Today from the Commenting block with that project
in Filter (Part 29).

## Guests sent from Project

A guest has no commenting (Tyler, 27 Nov 2026: "No commenting"): commenting
is the owner's, like Accounts and Assets. A guest's Promote shows each
network's Posts, and an old commenting address shows them too.
[Guests sent from Project](project-guests.md) has the rest.

## The counts

- **No block row has one** (Tyler, 14 Nov 2026). The figure is still worked
  out by `loadProject` (`networkCounts`) for the project summary's "2 to
  answer". Reddit's is Today's posts and its unanswered replies; Medium's and
  X's are strong posts plus replies to answer; LinkedIn's adds the connection
  requests waiting.
- **Promote's dropdown** names each network alone, "Reddit", with how many
  of its posts need you (Part 22; `readPostCounts`).

## Reddit's lists

### The keywords

Tyler, 21 Oct 2026, with a picture of the chips taking two lines at three
keywords: "have to organize the keywords ui better". He picked one dropdown in
the middle column's header, for every network. On 5 Nov 2026 the list moved
to the project's left column, under the Commenting row. On 14 Nov 2026 it
moved back into the header, beside Select, with a picture of the header:
"the keywords for the reddit network should be moved here", "same as medium
and any other commenting link from the left panel".

- **Where it sits:** on Reddit, after Select and before the amber jobs
  warning. On Medium, X and LinkedIn, after Search posts and before Jobs.
- **The button** names the picked keyword with its count, or says All
  keywords. Medium, X and LinkedIn give All keywords a count too; Reddit
  does not. While the project has no keywords the button says Add keyword
  with a +, and opens straight on the add form.
- **In a header under 1,024px the button is a tags mark alone,** with no words
  and no arrow, named on hover, and with a dot while one keyword is picked. At
  1440 its words cut the Keywords tab to "Keywor" on Today, where Posts and
  Replies stand beside the tabs (Tyler, 19 Dec 2026, picking "Commenting's tabs
  fit on Today"). The button never shrinks under the search box. On a 390px phone
  Reddit's header is 2px too wide and its search box has no room left,
  measured 14 Nov 2026; at 430px everything fits.
- **The dropdown** has "Keywords · 3" as a quiet line with a + beside it,
  then All keywords, then a row per keyword with its post count. Picking a
  row lists that keyword's posts alone and shuts the dropdown; All keywords
  goes back to every keyword's posts in one ranked list, which is what shows
  when the screen opens. The picked keyword is in the address as
  `?keyword=<id>`, so a reload keeps it. A post row then names the keyword
  that found it, once the project has more than one.
- **In the Keywords tab's table** the keyword takes the room it needs, up to
  18rem, and Where takes the rest and is cut first. The picked keyword's panel
  puts a fact too long for its line under its label, so no subreddit breaks
  mid-word, and "Remove it and what it found" wraps rather than being cut.
- **A keyword's last search** shows on hover over its row ("2 hours ago ·
  Past week · All of Reddit", or "Watching · Newest first" for a watch). In
  the row it shows only while it searches (a spinner) or after it failed
  ("failed" in red, the reason on hover).
- **Three buttons on the row's right,** shown while the row is pointed at or
  holds the keyboard's focus, so a keyword's name has the dropdown's width;
  on a phone they always show. The timer switches its timed searches off and
  on (a timer while it searches by itself, a crossed-out timer while it only
  searches when pressed); the arrow searches again; the "⋮", in the shell's
  one dropdown look, holds **Remove**, which removes the keyword and
  everything it found, at once, with no question asked.
- **The + beside Keywords** turns the dropdown into the network's add form:
  for Reddit the words, subreddits, Reddit's order and how far back, with
  **Add and search**. A "Keywords" link with a back arrow over the form goes
  back to the list, and so does a save. Pressing Add and search with both
  boxes empty says what is missing and marks the box.
- **While a search waits or runs** its row spins. When the browser program is
  not running, nothing spins and its hover says "waiting". On Reddit the
  amber warning in the header says how many jobs are waiting and opens the
  Jobs window when pressed, on every network since 14 Nov 2026
  (`stalled-jobs.tsx`). It opens the same window as **Jobs** in the block's
  ⋮ ([The Jobs window](browser/jobs-dashboard.md)).
- **One dropdown draws every network's keywords.** It is
  `src/components/social/keyword-picker.tsx`; each network passes its own
  rows, its own "⋮" items and its own add form from its header.

### The posts

Since 12 Nov 2026 Reddit's posts are the dashboard's table (Tyler, of the
list before: "this is a crazy ui ... i dont even know what to look at"):

- **Columns:** Post, Where (the subreddit, when it went up, where Reddit put
  it such as "9th in Reddit's search", and the keyword when several are listed together),
  Upvotes and Replies. A long title is cut short with "…", so the figures
  always show; Where drops out first as the middle narrows, under 672px.
  Where shows its whole line ("r/officeworkers · Yesterday · 1st in Reddit's search")
  while the title still has room for about 30 letters; past that Where is
  cut with "…" and the title keeps the room. Its cap is the middle's width
  less 560px for the title, Upvotes and Replies, and never under 160px
  (`WHERE_CAP` in `finds-panel.tsx`). Before, one long Where line set the
  column's width for every row, so titles read "My lower ba..." beside
  blank space (polish batch 7, 30 Nov 2026). At 1440 the three sample posts
  now show 32, 38 and 36 letters.
- **Groups:** Strong fit, Possible and Low fit, each folding from its
  heading. The Upvotes and Replies headings sort by that figure, most first
  or, pressed again, fewest first; sorted, the list is one list with no
  groups, since sorting inside them would put the most-upvoted Low fit post
  under every Strong fit one. The Where heading sorts by subreddit, A to Z
  first (Tyler, 1 Dec 2026: "Every table header should be sortable"). The
  Post heading brings the groups back. A Commenting block's keywords sort by
  Keyword or Where the same way.
- **The open post** is dark with the small bar before it. A small
  speech-bubble mark after the title means the replies are already read.
- **Select** in the header, on To look at only, shows tick boxes; the
  ticked posts' "N selected" menu has Skip, one request, saying if any were
  left alone because they were already commented on.
- **A row's right-click menu** has Mass select, Skip (on To look at), Open
  on Reddit, and Block the subreddit in red (never for a post already replied
  to, nor for a guest). One post can also be skipped from the right panel.
- **When the browser program is not running,** a small amber warning sits
  in the header beside Select: the triangle and how many jobs wait (Tyler,
  12 Nov 2026: "this belong somewhere else so that it doesnt take up a row of
  space"). Pointing at it says the whole sentence; pressing it opens the Jobs
  window. A guest sees the warning with nothing to press.

### The comment box

- **Post comment** is greyed out only while it posts. Pressed with anything in
  the way, it posts nothing and the error toast says why: write the comment
  first, no account picked, the replies not read yet, a comment already
  waiting, too long, or a rule from the account's pace or warm-up. Until
  polish batch 16 it sat greyed out for those, with the reason only on hover,
  against the rule that a button is greyed only while it is working.
- **Who it posts as** is the **Comment as** row right above the box, the
  accounts dropdown ([The accounts dropdown](#the-accounts-dropdown)). Past the
  per-hour number, the amber warning shows above the box.
- **Check** shows once there are words to check. Write with AI says in its
  tooltip when no voice is picked and drafts are plain.
- **A narrow box shows the icons alone.** Below 20rem, Write with AI drops its
  words for its sparkle, and below 24rem Check drops its words for its shield,
  each with its name on hover. At a 1440px window the box is 261px, and with
  both words Post sat 7px past the box's edge, measured 15 Oct 2026.

### Today

**Today**, a tab of each network's lists, is the morning round: every project's Strong
fit posts, best first, and every reply to their accounts' comments waiting
for an answer, each naming its project, or one project's with Filter. It was
a page of its own across every project until Tyler folded it into the project
on 14 Oct 2026, and across every project again in the block since 28 Nov
2026.

- **Posts**: each with its subreddit, when it went up and its replies. The
  same post found by two keywords is listed once. Pressing a post's title or
  anywhere on its row moves to To look at with the post open beside the list,
  where Post sends from one of the project's accounts as always. Skip, on a
  row or for ticked rows, moves posts out of the way.
- **Replies**: each sent comment with replies the app has not answered, how
  many, and the newest one's words. Pressing a row opens its Replies window on
  the Sent tab. Check again, for ticked rows, reads the comments again.
  Replies only show once a check has read them.
- **Nothing here sends anything.**
- **The list is read when the tab opens**, with a spinner in its place until
  then. Narrower than 56rem, the subreddit and when it went up fold into the
  line under the title, and a reply's account into the line under its words.

The read is `readToday` in `src/server/social/today.ts`, which takes a
project, or none for every project's; the list is
`src/components/social/today/today-dashboard.tsx`.

### The accounts dropdown

The account that comments is picked from **Comment as**, the row right above
the comment box, the same words on every network. The label sits above the
dropdown, so the dropdown has the panel's whole width and "Pick an account"
is never cut short (it shared one line with the label until 28 Nov 2026). Tyler, 14 Oct 2026: "Accounts can be a dropdown in the right
panel to select accounts to use". Until then each account was a card in the
left column.

- **Each account** shows a dot, its name, and a line with its status and its
  comments today: "Ready · 0 of 6 today" for a young account, which has a daily
  limit, and "Ready · 3 today" for an older one. The dot is green for Ready or
  Working, amber for Warming up, red for Banned and grey for Not read yet; the
  status is always written beside it, so the colour is never the only sign. The
  picked one has a tick.
- **Under Important and Throwaway.** The accounts sit under "Comment as ·
  Important" and "Comment as · Throwaway". A project holds one kind only, so
  this is usually one heading.
- **Best to comment from first.** Awake with room left in today's pace comes
  first, then awake with no room, then asleep, then warming up (or never read),
  then banned. Accounts that tie keep their oldest-first order. This only
  orders the list. Nothing is picked for the person and nothing posts by
  itself. The rule is `commentReadiness` in `src/lib/social/account-status.ts`.
- **Hovering the picked account** shows its counts in plain figures: "3
  comments in the last hour, 11 today."
- **Add to this project** lists the accounts in no project and not retired.
  When every account is in a project, it says so and points at Manage
  accounts.
- **Take u/name out of this project** shows once an account is picked. Taking
  an account out keeps its comments and settings. Moving an account to another
  project means taking it out first.
- **Manage accounts** goes to [the Projects dashboard's Accounts](reddit/accounts-dashboard.md),
  filtered to Reddit, where an account is added, set by hand, paused, retired,
  and where its karma, age and last comment are.

The dropdown is `src/components/social/reddit/account-picker.tsx`.

### Who comments

Nothing is picked when the dashboard opens. Picking an account in the
dropdown above the box picks who comments.

- **No account picked:** the posts still show and drafts can still be written,
  but pressing Post comment posts nothing and says "Pick an account beside
  Post comment." in the error toast.
- **Post sends from the picked account,** never the first one. Every rule that
  guards Post follows that account: the warm-up refusal, the pace limit for
  young accounts, and waking hours on its own clock. The comment row stores
  that account, so the Sent tab and the Projects dashboard's Accounts
  count it against the right one. A comment waiting for that account's morning
  shows under the post with Cancel comment. Cancelling a comment that
  was still waiting puts its words back in the box.
- **The server checks the account too.** It must be the person's own, not
  retired, and in the post's project. An account from another project is
  refused with "That account is not in this post's project"
  (`accountForFind` in `src/server/social/projects.ts`).

## What holds it up

- **The page** is the project's own, `src/routes/_authenticated/admin/projects_.$projectId.tsx`,
  and `src/components/social/projects/workspace.tsx` draws the picked row.
- **The cards** are `ProjectNetworks` in `project-panel.tsx`.
- **The networks** are their own modules with `side="commenting"` or
  `side="posts"` (`medium-module.tsx`, `x-module.tsx`, `linkedin-module.tsx`).
  Reddit's Commenting is `reddit-module.tsx` and its Posts
  `reddit-posts-module.tsx`. Which tab belongs to which row is each network's
  `options.ts`; the two sides are named in `src/lib/social/sides.ts`.
