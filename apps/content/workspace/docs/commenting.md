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
    posts show they ask "which project?" first (`pick-project.tsx`),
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
  Keywords. Tabs that don't fit go into a ⋮ after them, and under 768px they are
  one dropdown. A project's Promote keeps its own dropdown.
- **The header is the same on every network** (1 Jan 2027, with the three-panel
  design): tabs, search, Select, Filter, New keyword, and a ⋮. It is the shared
  list's ([list-header.md](list-header.md)).
- **The ⋮** is for what acts on the whole list:
  - On X, Medium and LinkedIn: Search every keyword now, the ideas, AI spend, and who is
    hidden. LinkedIn adds Who we sell to and Groups. It acts on every project
    listed, so it is there with no project in Filter too.
  - On Sent: **Failed**, with its count, and **Sent** back. Failed is `?list=failed`.
- **Today's Posts and Replies** are a dropdown after Filter, kept in the address.
- **No spinner while a list loads** (Tyler, 28 Nov 2026: "remove the loading
  spinning"): its place stays blank until the rows arrive. A spinner on a
  button that is working stays.
- **Why nothing new comes in** is one line under the header: a paused network, no search
  account yet, or jobs that wait because the browser program isn't running.

`src/components/content-app/commenting-blocks.tsx` draws the block and
`commenting-page.tsx` the lists it opens. X, Medium and LinkedIn share
`src/components/social/commenting/commenting-module.tsx`, and hand it what their network
reads, says and does (`x-commenting.tsx`, `medium-commenting.tsx`,
`linkedin-commenting.tsx`). Reddit's is `reddit-module.tsx`.

## Every project's posts in one list

- **The address** is the Projects dashboard's: `/admin/projects?commenting=reddit`,
  with `view=` the list (none is To look at), `project=` and `keyword=` from
  Filter, `open=` the post, comment or keyword on the right, `list=failed`
  Sent's Failed list,
  `retry=` a failed comment's words back in its box, and `window=jobs`,
  `ideas` or `threads` (`src/lib/content-app/commenting-search.ts`).
- **A Project column** shows while every project is listed, and goes once Filter names
  one (`project-names.ts`). On a phone the project is on the row's grey line.
- **Filter** has Project and Keyword (Parts 18 and 31). Keywords belong to
  a project, so a project picked lets the keyword go, and each keyword names
  its project while every project shows.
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

The last tab of a network's lists (Part 24) lists every keyword on that network, with
its project, where it looks, how many of its posts wait on To look at, its last search and
its status: On, Off, Searching or Failed. One list serves every network
(`commenting-keywords.tsx`); X, Medium and LinkedIn hand it their own reads,
words and add forms (`commenting-keyword-networks.tsx`).

- **A click opens it on the right.** Details holds its project, where it looks, its timed
  searches (On or Off), its mark (Names you, Names a rival) and a watched
  account's bell, each changed on its line. Its footer has Search again, or Read
  again on a watched one, Show its posts, and a ⋮ with Pause and Remove.
- **New keyword** is the header's button on every list, and its form's button says Create
  keyword. It asks which project first while every project shows. With both boxes
  empty it says what is missing and marks the box.
- **Remove** is an × and asks first, because what it found goes too. On X, Medium and
  LinkedIn only what no other keyword found goes. On Reddit every post found under
  it goes. Until 1 Jan 2027 it went in one click.
- **The keywords dropdown** in the header is gone since 1 Jan 2027. Filter's Keyword picks
  one keyword's posts, in the address as `?keyword=<id>`, and this tab does the rest.

## Pause commenting

- **On one project:** Pause Reddit on Taskly, in the ⋮ of any of that project's
  keywords. It holds back that network's commenting on that project alone;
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
  paused on this project. Click Resume on one of its keywords, in Keywords,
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

### The posts

- **Columns:** Post, Project (while every project is listed), Where (the subreddit),
  Posted, Upvotes and Replies. Columns drop out before a title is cut, and on a
  phone the subreddit, upvotes and replies are a grey line under the title. Until
  1 Jan 2027 one Where column held the project, the subreddit and the time.
- **Groups:** Strong fit, Possible and Low fit, each folding from its
  heading. Sorted by any column the list is one list with no groups, since
  sorting inside them would put the most-upvoted Low fit post under every Strong
  fit one. The Post heading brings the groups back.
- **The first post opens by itself** on the right. The post is its panel's first card and the
  comment box comes after its replies.
- **Skip** is in the open post's footer, in a row's right-click menu and under
  Select, which says if any were left alone because they were already commented on.
- **The ⋮** has Open on Reddit, and Block the subreddit in red (never for a post already
  replied to).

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
  each with its name on hover. The Post button never passes the box's edge. At a 1440px window the box is 261px, and with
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
  many, and the newest one's words. A click opens the comment on the right, with
  its replies and the answer boxes. Check again, for ticked rows, reads the
  comments again.
  Replies only show once a check has read them.
- **Nothing here sends anything.**
- **The list is read when the tab opens.** In a narrow list the subreddit folds into the
  line under the title, and a reply's account into the line under its words.

The read is `readToday` in `src/server/social/today.ts`, which takes a
project, or none for every project's; the list is
`src/components/social/today/today-list.tsx`.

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
