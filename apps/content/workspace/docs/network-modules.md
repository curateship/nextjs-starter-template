# Networks as modules

A project picks the social networks it is promoted on, and each network is a
module on the project's dashboard. The network is a choice of the dropdown in
the one header of the project's Promote tab, and picking it fills the middle
and right columns with that network's panels (since 27 Nov 2026; before then
it was a row in the project's left column). No network has a screen of its
own in the left menu.

Tyler, 14 Oct 2026: "Project first" meaning that social networks are modules
so that means we don't have reddit on its own route that sit in the sidebar.
What we'd do is add a project a select what social network this project will
use. If I select reddit and Instagram then there will be a section on the left
panel. If I click on reddit then the middle and right panel will show reddit
panels. If I click on Instagram then the middle and right sidebar will show
instagram panels."

## Tyler's rules, 14 Oct 2026

- **Reddit's screens belong to Reddit's module.** "all of reddit's subnav (all
  belongs to reddit) right now can be collapse into reddit's module. Today and
  comments can be part of the views tabs. Accounts can be a dropdown in the
  right panel to select accounts to use. Jobs can be a button in middle header
  panel that opens up a modal"
- **Comments is not a left menu screen.** "Why would reddit comments be on the
  sidebar?" Still true: commenting is a block on the Projects dashboard's
  left page since 28 Nov 2026, never a left menu link; before then a row of each
  network's card inside the project (below).
- **Each network keeps its own keywords inside the project.** Reddit's
  keywords carry subreddits and Reddit's order, and Instagram would search by
  hashtag.
- **Only built networks can be added.** Reddit, since 16 Oct 2026
  Instagram and TikTok (`workspace/tasks/Phone farm/06-instagram-and-tiktok.md`),
  since 21 Oct 2026 Medium (`workspace/tasks/Medium/01-medium-features.md`,
  [The Medium module](medium/medium-module.md)), since 22 Oct 2026 X
  (`workspace/tasks/X/01-x-features.md`, [The X module](x/x-module.md)), and
  LinkedIn (`workspace/tasks/LinkedIn/01-linkedin-features.md`,
  [The LinkedIn module](linkedin/linkedin-module.md)), since 18 Nov 2026
  Threads, and since 26 Nov 2026 YouTube
  (`workspace/tasks/YouTube/01-youtube-features.md`,
  [YouTube](youtube/youtube-module.md)).
- **Voices and Accounts serve every network,** so they are sections of the
  [Projects dashboard](projects-dashboard.md), not part of any network's
  module. Accounts has a tab per network (Tyler, 15 Oct 2026: "I think
  accounts should be on its own dashboard with platform filtering"). They sat
  under Projects in the left menu until 12 Nov 2026.

## Two sides of each network

Tyler, 5 Nov 2026: "Every middle panel clicking from the left panel should
show my own posts but reddit, medium, x and linkedin are showing search to
comments." Then: "I think its better that commenting lives within its
project. Make each network have its own card and inside that cade have 2
rows, one for posts and one for commenting". So each network has two sides.
Since 28 Nov 2026 they live in two places (Tyler, 27 Nov 2026: "take out
reddit commenting and x commenting as a block feature"):

- **Posts,** your own posts on it, on the project's Promote, the network
  named alone in its dropdown
  ([A project's own page](projects-dashboard.md#a-projects-own-page)).
- **Commenting,** other people's posts its keywords found, the network's row
  of the Commenting block on the Projects dashboard's left page, every
  project's in one list, its lists as tabs
  ([Commenting: one block, a row per network](commenting.md)): To look at, Replied,
  Skipped, Today, Sent, LinkedIn's People, and Keywords. Instagram, TikTok,
  Threads and YouTube have no commenting.

Medium, X and LinkedIn draw both sides from one module, with `side="posts"`
for a project's page or `side="commenting"` for the block, so their panels
are written once. Reddit's commenting is `reddit-module.tsx` and its posts are
`reddit-posts-module.tsx`. Which tab is on which side is each network's
`options.ts`; a link from a post of yours to a commenting list opens the
block with the project in Filter, and one from the block to your own post
opens the project's page.

## A project's networks

- **Each network shows its real logo** (Tyler, 28 Nov 2026: "Use real social
  logos"), in the text's colour so it follows light and dark: in the ⋮'s
  Networks tab, Promote's network dropdown, and Research's socials
  (`NETWORK_ICONS` in `src/lib/social/network-icons.tsx`). The paths are the
  shell footer's, copied since a shell file does not export them, and
  Reddit's is Simple Icons'. Until then they were lucide's stand-ins: a
  camera for Instagram, an @ for X, a briefcase for LinkedIn.

- **Promote's dropdown** lists them in the order the project's ⋮ sets under
  Networks (Move up), leaving out the hidden ones.
- **Add a network**, in the project's ⋮ under Networks, offers the networks
  Promo has built that the project does not use yet.
- **Each icon in that tab names itself** on hover and keyboard focus: Move up,
  Hide from Promote (or Show on Promote), and Take off this project.
- **The X beside a network** in that tab takes it off. The server refuses while the
  project still holds that network's accounts or keywords, and says how many
  of each: "My project still holds 2 Reddit accounts and 1 keyword. Take its
  accounts out and remove its keywords first, then take Reddit off."
- **New project** asks for the networks with the name, none ticked to begin
  with (Tyler, 27 Nov 2026: "Create new project should open up a popover and it unselect all the networks as default"): Reddit, Instagram, TikTok, Medium,
  X, LinkedIn, Threads and YouTube to pick from. Under them, **Commenting**:
  Reddit, Medium, X and LinkedIn to comment on, none ticked, each ticking its
  network too ([Which projects show](commenting.md#which-projects-show)).
- **Pause** on a network's row pauses that network on this project alone: its
  accounts send nothing and do not warm up, and the project's other networks
  keep running. Added with Medium (part 5), on every network's row. Commenting
  has a Pause of its own that holds back only the comments.
- **The number on a row** is your posts on it that need you: failed ones and
  drafts not sent yet.
- **A project with no network** shows "This project uses no network yet" in the
  middle column and nothing to post from.
- **The picked network is in the address** (`?network=reddit`), so a reload
  keeps it. With none named, the project's first network is shown.

Reddit's keywords are `promo_keywords`, shaped for Reddit (subreddits,
Reddit's sort order and time window). Medium's are its own,
`promo_medium_keywords`: a tag, search words, a publication or a writer. X's
are `promo_x_keywords`: search words, a hashtag or a watched account.
LinkedIn's are `promo_linkedin_keywords`: search words, a hashtag, or a
watched person or company page.
Instagram and TikTok have no keywords: Tyler, 16 Oct 2026, "Skip the searching
for posts to answer. IG and tiktok is not reddit."

## Instagram's and TikTok's module

One module serves both, `src/components/social/phone-apps/app-module.tsx`:

- **The middle column** is two tabs, **Posts** (every photo and video the
  project posted on the network, with its numbers) and **Comments** (what
  people wrote under them). `?view=comments` is the Comments tab, and
  `?comment=<id>` an open comment. **Jobs** opens the same Jobs window as
  Reddit's, and **New post** opens the new post in a popover under it.
- **The right column** is the project's accounts on the network, or, with a
  comment open, the comment and the answer to it.
- [Instagram and TikTok accounts, and the daily reading](instagram/accounts-and-the-daily-reading.md),
  [posting](instagram/posting.md) and [comments on your posts](instagram/comments.md)
  have the rest. Direct messages are on their own dashboard for every network
  ([the Projects dashboard's Messages](messages-dashboard.md)).

## Reddit's module

Reddit's screens that used to sit under Projects in the left menu were folded
into the project on 14 Oct 2026, and on 5 Nov 2026 they split between the two
rows of Reddit's card, Posts and Commenting. The accounts are on their own dashboard for every
platform.

| Was | Now |
| --- | --- |
| Today, a page across every project | **Today** in Reddit's lists from the Commenting block, every project's ([Today](commenting.md#today)) |
| Comments, a page across every project | **Sent** in Reddit's lists from the Commenting block, with its Failed list ([What happened to your comments](reddit/sent-comments.md)) |
| Posts of your own, a list under Comments | Reddit's **Posts** row, with Failed beside it and New post in the header's popover ([Posts of your own](reddit/your-own-posts.md)) |
| Reddit accounts, a page | The **Accounts** section of the Projects dashboard, every platform's, with a tab per network; **Manage accounts** in the accounts dropdown goes there filtered to Reddit ([The Projects dashboard's Accounts](reddit/accounts-dashboard.md)) |
| Jobs, a page | The **Jobs** window, from **Jobs** on the project ⋮'s General tab or the Commenting block's ⋮ ([The Jobs window](browser/jobs-dashboard.md)) |
| Account cards in the left column | The **Comment as** dropdown above the comment box ([The accounts dropdown](commenting.md#the-accounts-dropdown)) |

- **On Posts** Reddit shows Posts and Failed, New post in the header's
  popover, and the project's Reddit accounts on the right. The Failed list is
  `?list=failed`.
- **Commenting** is Reddit's lists from the Commenting block's: To look at, Replied, Skipped, Today,
  Sent and Keywords, at `/admin/projects?commenting=reddit`, the list as
  `?view=` (none means To look at), and Sent's Failed list as `?list=failed`.
- **The Jobs window** reads its list when it opens, with a spinner in the
  window until then. It lists every job, not this project's alone, because one
  reader browser searches for every project. The open window is in the address
  as `?window=jobs`, and Done or Escape shuts it and reads the queue again.
- **Jobs**, on the project ⋮'s General tab since 27 Nov 2026 (Tyler: "Move
  jobs button here"), shows how many jobs are running or waiting beside its
  name.

## Your own posts: New post's popover and the right panel

Tyler, 2 Dec 2026: "The promote tab new posts button should open up a popover
on click to add. The right panel should be something else useful or leave it
blank." This replaced the rule of 5 Nov 2026 that New post wrote in the right
column on every network, and, for Promote alone, the rule that a right panel
is never empty.

- **New post is the header's + and a popover under it** on every network:
  YouTube, Instagram, TikTok, Threads, X, LinkedIn, Medium and Reddit. It
  holds the network's own form, unchanged (`YoutubeComposer`, `PostComposer`,
  `NewPostForm` in `x-posts.tsx` and `linkedin-posts.tsx`, `NewArticleForm` in
  `medium-articles.tsx`, `RedditNewPostForm`). All eight go through
  `social/new-post-popover.tsx`: as wide as a side panel at most, scrolling
  inside, and kept mounted while shut, so what was typed is still there when
  it opens again, until the page is left or something is posted. Opening it
  puts the cursor in the form's first box; Escape or a press outside shuts it
  and hands focus back to the +; a press in something it opened, such as the
  media library or a dropdown, does not shut it. Posting shuts it and starts
  the form afresh, and on X, LinkedIn and Medium the new draft opens on the
  right.
- **The long forms keep Post at the foot** (YouTube, the phone apps and
  Reddit): who posts and the Post or Upload button stay at the popover's
  bottom while the form scrolls under them (`NewPostFooter`, Tyler, 2 Dec
  2026: "The upload button should have a sticky footer"), with no line above
  them ("remove the dividder in the footer").
- **No post open, the right panel lists the project's accounts on that
  network** (`social/promote-accounts-panel.tsx`): each account's name, where
  it runs, whether it is signed in or needs a person, and its last post in
  this project. With no account on the network it is blank under its header
  ("YouTube accounts"). The jobs waiting stay on Jobs in the project's ⋮,
  since that count covers every project. A list with no posts says "Press New
  post to upload one", where it pointed at the right panel. On a phone the panel row's
  Right shows it; nothing opens it by itself.
- **Each right panel's header** is an icon and a name in the card heading's
  weight, as every right panel in Content is: "New YouTube video", "New
  Instagram post", "New post", "People", "Post" with no post picked ("Story" on Medium),
  a comment's "<name> under a video by <channel>". On a narrow screen the arrow back takes
  the icon's place. A header that shows a record's save state or its own
  buttons, as a Medium draft's does, is unchanged.
- **An empty list carries its own New button** under its line: "No posts of
  your own yet. Press New post to write one." on Reddit, X, LinkedIn and
  Medium, and the Accounts dashboard's "No accounts yet" with New account
  (`EmptyLine` in `src/components/content-app/empty-line.tsx`). In a narrow
  header the New button is "+" alone, so the line names a button a phone
  could not see.
- **YouTube's new video form** keeps inside the right panel at its narrowest:
  the template dropdown no longer holds 224px. Its button says "Write with
  AI", as Reddit's New post does, and still writes the title, description and
  tags; "Write title and description" was cut to "descr…" there.
- **X's missing search account** shows as a notice with an amber sign, like
  the paused-network notice above it, not in red as an error, and keeps its
  Settings → Behaviour link. X's, LinkedIn's and Medium's empty lists say
  "Press Add keyword for…", pointing at the button on the right, not "above".

## The tables inside the middle column

Today's and Sent's tables on Commenting, and Reddit's Posts and Failed on
Posts, are the shell's dashboard table drawn inside the
column, without their own rounded edge and outline, and they fold their
columns by the column's width rather than the window's. Measured on 15 Oct
2026, every column of Sent takes 1,287px, against a middle column of 710px at
a 1440px window and 1,035px at 2000px, so:

- **Sent** shows every column from 82rem. Narrower, the account and when it
  was sent fold into a line under the post's title. Narrower than 68rem, the
  subreddit, whether it is still there, its upvotes and its replies fold into a
  second line.
- **Posts, Failed and Today** fold their account, subreddit and dates into the
  line under the title narrower than 56rem.

At 1280, 1440 and 2000px windows nothing is past the column's edge. On a phone
the tables scroll sideways inside their own frame.

- **Their headings are the grey of every other list in Content** (Tyler,
  28 Nov 2026: "the table header has different shade of gray"): since 1 Dec
  2026 every network's list is the same `CrmTable` as every other list
  ([list-header.md](list-header.md), "One table for every list"), measured as
  one colour (250, 250, 250) on YouTube, Reddit, Accounts and Flow.
- **Coming back to Promote draws the last list at once** (Tyler, 28 Nov 2026:
  "when clicking on the tab, the table refreshes. This doesnt happen with
  other tables"). Each network's module keeps what it last read for this
  browser tab, by network and project (`useKeptState` in
  `src/lib/hooks/use-kept-state.ts`), shows it straight away and reads again
  behind it, as `useLoad`'s `remember` does for Content's other lists. Only
  the first visit after a reload says "Reading…". YouTube, Instagram,
  TikTok, Reddit, X, Medium and LinkedIn all keep theirs; X's, Medium's and
  LinkedIn's lists on the Commenting block do too.

## Old addresses

Only `/admin/comments` still sends on. The reply and removal notices still
write it, because the address is worked out when it is pressed and so follows
the account if it moves to another project. `/admin/today`, `/admin/jobs` and
`/admin/reddit-accounts` are gone since 13 Nov 2026
([Old addresses](old-addresses.md)).

| Address | Lands on |
| --- | --- |
| `/admin/comments?replies=<id>` or `?comment=<id>` | The Reddit block's Sent, with the project the comment's account is in now in Filter, and that Replies window or comment open |
| `/admin/comments`, `?tab=failed` | The Reddit block's Sent, every project's, and that list |
| `/admin/comments?tab=posts` | Reddit's Posts on the only project, or the Projects dashboard |

The project page's own old commenting addresses (`?view=today` and the like)
open the network's lists from the Commenting block too
([Old addresses and notices](commenting.md#old-addresses-and-notices)).

A comment from an account that is in no project now shows in no Sent tab.
It is still stored, and shows again once its account is put in a project.

## What holds it up

- **The column** `promo_projects.networks`, a list, added by
  `drizzle/0216_promo_project_networks.sql`. That migration gave every project
  made before it Reddit, and took Today, Comments, Reddit accounts and Jobs out
  of every saved left menu, wherever they sat. Voices stays.
- **The list of built networks** is `src/lib/social/networks.ts`, read by both
  the screen and the server.
- **The server**: `addProjectNetwork`, `removeProjectNetwork` and
  `projectForOldComments` in `src/server/social/projects.ts`.
- **The page**: `src/components/social/projects/workspace.tsx` picks the
  network, `project-columns.tsx` is the three columns any network fills, and
  `src/components/social/reddit/reddit-posts-module.tsx` is Reddit's posts.
  Reddit's commenting block's lists are `reddit-module.tsx`, drawn by
  `src/components/content-app/commenting-page.tsx`. Promote's dropdown is
  `networkChoices` in `workspace.tsx`, and the ⋮ `project-menu.tsx`. The Jobs window is `jobs-window.tsx` and the dropdown
  `account-picker.tsx`, beside it. Instagram's and TikTok's module is
  `src/components/social/phone-apps/app-module.tsx`.
- **The old address** `/admin/comments` is
  `src/routes/_authenticated/admin/comments.tsx`, which only sends on.
