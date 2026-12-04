# A picture for every project and flow

Every project and every flow has a picture of its own, like a channel's
logo. It is drawn as a rounded square beside the name wherever a project or
flow is listed or picked. Tyler, 3 Dec 2026: "i want to add a picture for
project and flow". The task is
`workspace/tasks/Content/08-project-and-flow-pictures.md`.

## Tyler's answers, 3 Dec 2026

- **Shape:** "Rounded square", on rows, pickers and cards alike.
- **One picture:** "One square picture". A project has one picture, cropped
  square. The wide 16:9 picture the summary showed before is gone.
- **In the right panel's header:** "replace the icon with the picutre
  instead", then "remove this" of the bigger picture under it. The picture
  stands in the header where the folder or flow icon was, and nothing else in
  the panel repeats it. A flow's header has no node count under its name
  ("Remove this nodes count"); the Flows table keeps its Nodes column.
- **Renaming in the header:** "i should be able to cliuck on the name on the
  right panel and rename the project or flow". A click on the name beside the
  picture turns it into a box: Enter or a click away saves, Escape keeps the
  old name (the shell's `RecordFrame` `onRename`). A flow's Name field below
  follows the new name.
- **Where it comes from:** "Upload from computer", "Your media library" and
  "Remove".
- **No picture:** "One grey for all". A grey tile with the name's first
  letter takes its place, the same grey for every project and flow.
- **The drawn sky:** "Letter tile". A project whose cover was the sky shows
  the letter tile.
- **A wide picture set before crops:** "Centre crop", until it is cropped
  again.
- **Cards:** "Smaller, 4-5 per row". **First view:** "List".

## Changing it

- **A project:** press the picture in the Projects list's right panel
  header, before the project's name. There is no row for it in the project's ⋮: the Cover
  photo row left on 28 Nov 2026 (Tyler: "Remove the row"), and the picture
  changes where it shows.
- **A flow:** press the picture in the flow's right panel header, on the
  Flow row's Flows tab.
- **With no picture**, the press opens the media library, where a picture is
  uploaded or picked. An upload asks for its own crop first, as every upload
  does; Use original keeps the whole file.
- **With a picture**, the press opens a menu: Change picture, Crop, then
  Remove picture in red.
- **The crop window** opens after every pick and from Crop: the picture with a
  square on it, dragged to move and pulled at its corners to zoom. Save
  changes saves the picture and its square together. Cancel saves nothing.
- **Remove picture**, and the media library's own Remove, take the picture
  off. The file stays in the media library, so nothing asks first.
- **Only the owner's uploads.** The server refuses an address that is not one
  of the person's own images: "That picture is not one of your uploaded
  images."
- A guest sent from Project sees a project's picture but has no Projects list,
  so cannot change it.

## Where it shows

- **The right panel's header:** in place of the icon, for a project and a
  flow, with the letter tile when there is none, and no count under the
  name. The same on every project's right panel: the Projects list's, the
  Editors block's and both trackers' ("make sure they all follow the same
  ui"). Only the Projects list's changes the picture; No project keeps its
  folder.
- **The Projects table:** before each name, then the pin of a pinned project.
- **The Flows table:** before each flow's name.
- **The Projects and Flows grids** (below).
- **Every project picker:** Save to a project on a run's last step, Add to
  project, Which project? (the Commenting windows, IG Research and the
  trackers' tallies), a keyword's Project, an account's Project row, the
  trackers' Project row and Project dropdown, and Viral's New idea, Copy to
  another project, Write a post for Promo and share page. Their No project
  choice has no tile.
- **The Overview:** every row that names a project (Found today, Drafts in
  progress, Runs waiting on you, Posts that need you, Bans, Archive room,
  Results) has the project's picture first.
- **The Editors block's tables** and the **YT Channel Tracker and IG Account
  Tracker Projects tables:** before each project's own pictures or channels.
- **No project** has no picture and no tile, in every list.

## The grids

The Projects table and the Flows table have the Grid and List icons Content's
lists have, after the search. Both open in List the first time, and this
browser remembers the pick for each (`content-projects-layout`,
`content-flows-layout`).

- **Cards** are at least 10rem wide and fill the middle: five across a
  laptop's middle panel at 1440 pixels, four on a narrower one.
- **A Projects card:** the picture, the name with the pin before it, its
  accounts and posts, Last post or "No posts yet", and "3 banned" in red when
  a ban hit its accounts in the last 30 days.
- **A Flows card:** the picture, the name, the description's first line, its
  runs and Last run, and "1 thing to fix" in red when something stops it.
- **Clicks** are a row's: one click shows it on the right, a double click goes
  in, and a right-click opens its menu
  ([one-click-two-clicks.md](one-click-two-clicks.md)). With Select on, a
  press ticks a project card.

## How it is kept

- **A project:** `promo_projects.image_url` is the picture's address, as it
  always was ("" for none, "sky" for the drawn sky), and `image_crop` is the
  square (`drizzle/0275`). A new picture joins `cover_images`, the pictures it
  has had.
- **A flow:** `video_flows.image_url` and `image_crop` (`drizzle/0275`).
  Duplicate copies both, for a project and for a flow.
- **The crop** is the square's place as shares of the picture's width and
  height, each from 0 to 1. It is never a new file: the lists move and size
  the picture inside its square (`pictureCropStyle` in
  `src/lib/content-app/record-picture.ts`). Null shows the middle square.
- **The pickers, the Overview and the tables** hold only a project's id and
  name, from many tables, so they look the picture up from one read of every
  project's picture per page (`src/lib/content-app/project-pictures.ts`),
  read again after a picture changes or a project is duplicated. A project
  made since the read shows its letter until the next page. No project shows
  no tile: the lists leave it out by its own flag.
- **The drawing** is `RecordPictureTile` and the changing is
  `RecordPictureEditor`, both in
  `src/components/content-app/record-picture.tsx`; the cards are
  `src/components/content-app/record-cards.tsx`.
