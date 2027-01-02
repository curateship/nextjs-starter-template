# An open record and its ⋮

Every record that opens on the right in Content is the shell's shared record. What it
does everywhere is in the repo's `docs/shell/three-panel-pieces.md`. This file
holds only what is Content's own.

## The open record

- **Details is the first card** and holds every field as a line, changed there. Tyler
  picked this on 31 Dec 2026 ("Details and footer"), in place of a ⋮ in the header
  that held the fields as rows.
- **A player or a picture stands above Details,** on a video, a post or an idea.
  Under a video are its own buttons, Save to Vault and Open on YouTube, and it has
  no footer (Tyler, 1 Jan 2027: "Move the save to vault and open on youtube button
  here and remove the buttons in the footer including the tally open button").
  The player runs from edge to edge with square corners, and its buttons have 15px
  above and below them.
- **The footer** holds what can be done to the record, with the ⋮ last. The ⋮ lists the
  rest, and its eyes hide or show a button for everyone.
- **One coloured dot** after the name says how the record stands, and a click on it says
  why. No line of words stands above the cards.
- **A field left empty** reads "None" in grey.
- **Open on a network is a real link** that opens in a new tab, in the footer, in the ⋮, and
  under a player, so a middle click and "Copy link address" work on it.

- **One icon per line name,** the same on every record: Last edited is the clock with an
  arrow (`HistoryIcon`), Project the folder (`FolderIcon`), Status the circle with a dot
  (`CircleDotIcon`), and Added and Posted the calendar (`CalendarIcon`).

## The tabs in Details

Facts about one record are tabs in its Details, and blocks where you do something stay below.
Tyler, 1 Jan 2027: "Combine relevant blocks into one big block with horizontal tabs", and of
which ones, "Related ones". How the tabs work is the shell's, in
`docs/shell/three-panel-pieces.md`. Three tabs at most (Tyler, 1 Jan 2027: "max 3 tabs, the
extras should find a new location"), so the rest joined a tab or became a block below.

| Record | Tabs in Details | Below |
| --- | --- | --- |
| Project | General, Networks, Content | nothing |
| Account | General, Sign-in, History | Last read, which on a Reddit account is On Reddit with Last read, How Reddit sees it and Its comments, then a ban or clean-up, an emailed code, Phone number, Profile, On X, On LinkedIn |
| Browser profile | General, Connection, History | Newest mail, Accounts, Email, Backups |
| Proxy | General, Check, Address | Seller, Used by |
| Email | General, Sign-in, History | Mailbox, then Used by with Accounts, Emails and Signed in, then Link map |
| Ban | General, and Proxy when more than two lines are kept about it | the rest as it was |
| Phone | General, Connection | the phone's own controls |
| Vault idea | General, Numbers, and Post on a saved post | Tags, Notes, then Analysis with Why it works, Script and Title, then More ideas |
| Found video | General, Numbers | its ideas, Download |
| Format | General, Parts | Scripts, with Write and Saved |
| Tracked YouTube channel | General, Numbers, Money | Notes, which stays first |
| A channel's video | General, Numbers, Money | nothing |
| Tracked Instagram or TikTok account | General, Numbers, Growth | Notes, which stays first, Posts with Posting and Top, and Formats it repeats |
| Instagram or TikTok post | General, Numbers, Runs | Comments, Ideas |
| IG Keyword Tracker project | General, Looks for, Readers | Hidden creators |
| Video or carousel | General, Came from, Went out | Video stays first, then its own cards |
| A post in a network's Posts list | General, Numbers | nothing |
| Your own post that is up | plain lines | The post, with Words and Poll when it has a poll, then what people wrote under it |
| A reply you sent in Commenting | plain lines | Your reply, with Words and What it answers, then Replies under it |

- **A tab with nothing in it isn't drawn.** A project's Networks is the one exception, and says
  "No networks yet."
- **Every other record** has plain lines in Details and no tabs: an actor and the other assets, a
  voice, a hook, a flow, a run, a message, a thumbnail, an uploaded file and everything in
  Commenting.
- **Why something failed is a line of Details,** named Why and read whole, on a failed comment and
  a failed reply. It was a block of its own until 1 Jan 2027.
- **An edited reply** has a Last edited line in Details.
- **In the video editor** there is no Details, so Came from and Where it went out stay blocks.

## Questions and forms

Tyler, 31 Dec 2026: "All become dropdowns". None opens a window on a dashboard.

- **A question** drops from the button that asked. It names the record and says what goes
  with it, and its button names the thing: Delete video, Remove key.
- **A form** drops from its button too. What was typed stays after a click outside.
- **Delete is a bin, Remove is an ×.** A keyword is always Remove, and it asks first, since
  its posts can go with it.
- **Three stay windows,** because they show something large: a flow's full-size file, a
  channel's video player and a phone's live screen. The video, carousel and thumbnail
  editors keep their own windows.

## The ⋮ menus with tabs

Two are left: the project's (`social/projects/project-menu.tsx`) and the one for a video or
carousel in its editor (`content-app/draft-details/draft-menu.tsx`). They hold
settings, so they have tabs along the top. Tyler, 3 Dec 2026: "remove these borders and
there's an extra spacing in the bottom below delete", then "make sure all the 3 dot
dropdown share this ui".

- **First a grey box** of rows, each with its label on the left and what it holds on the
  right, then the actions with an icon, Delete last in red.
- **No lines** between the parts, and the last row ends 4px above the foot.
- `content-app/record-menu.tsx` has `RecordMenuBody` and `RecordMenuActions`, which
  both use.

A ⋮ of actions alone, such as a flow's in its builder, is the shell's plain
`FoldingMenu`, with no lines either.
