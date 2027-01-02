# Assets

Assets is the actors and the clothing, backdrops, props and hair looks they
are dressed and placed with. It was the Actors page, a link of its own in the
left menu. It is now a row of the Projects dashboard and a tab of every
project.

Tyler, 28 Nov 2026: "Merge actor to project. CHange "Actor" to "Assets" and
put that link in the project's dashboard and in the individual project, put
the assets tab here" (pointing after Accounts in a project's header).

## What his words set

- **It is on the Projects dashboard and in every project.** It is a row of
  the Dashboards block, and a tab after Accounts in a project's header.
- **It is not in the left menu.** The Actors link is taken out of every menu
  once (`CONTENT_OLD_ITEM_IDS`, round `drop-actors`, in
  `src/lib/content-app/menu.ts`).

## How "Assets" was read

- **Assets is the name of the page**, which holds more than actors. The
  actors are still called actors: the first tab inside Assets is Actors,
  then Clothing, Backdrop, Props, and Hair and makeup.
- **Nothing stored was renamed** (`video_actors`, `video_extras`), so no
  saved actor, extra or first frame changes.

## Where it is

- **The Projects dashboard:** the Assets row in the Dashboards block, after
  Messages. It opens the five kinds as tabs first in the middle's header, the
  way the Viral row opens Vault, Hooks and Formats. The address is
  `/admin/projects?section=assets`, with `&asset=clothing` (or `backdrop`,
  `prop`, `hair`) for a kind other than Actors. The row has no count, since
  Assets is read when it shows, as Viral's lists are. Its ⋮ hides and moves
  it like any other row; a saved order from before Assets existed puts it
  last.
- **A project's page:** Content, Promote, Accounts, Assets, Flow. The kind
  is a dropdown after the search icon, as Accounts' network is, since the
  project's tabs already fill the header. Its last choice there is Voices,
  which was a tab of its own until 30 Nov 2026 (Tyler: "for projects. move
  voice into assets"). The address is `?pane=assets`, with `&asset=` for the
  kind or `voices`. A guest has no Assets tab.
- **Every project shows every asset.** An actor belongs to no project and is
  used in any of them, so the list is the same on the dashboard and in each
  project, as Voices is.

## The screen

- **The middle** is the kind's cards: the picture, the name, and one line
  (an actor's status and how many pictures its sheet holds, an extra's
  description). A picture that will not load shows the kind's icon, a person
  for an actor and a shirt for an extra, on the card and on the right, not
  the browser's broken-image box with the name as text (`CoverImage`, as
  Research's thumbnails use). Search covers the name, the description and an actor's tags.
  Select is in the header, and right-clicking a card offers Mass select and Delete.
- **Filter** on Actors has Status: All, Active, Inactive.
- **The right panel** holds the card picked (`?open=`). The first card opens
  on arrival, so the panel is never empty while the kind has any.
- **An actor on the right** has Details with two tabs, then its Character sheet
  card with the main image first and marked Main. General holds Name, Status,
  Description, Voice, Tags and Added. Next image holds Model, Reference photo and
  the project whose look a new image is made in. Next image was a card of its own
  under the sheet until 1 Jan 2027 (Tyler: "Consolidate them into as one blocks
  with 3 tabs that make sense"). Re-pose · $0.04 at the foot makes a new main image from the
  description. The look is used only by that image, so it is never saved.
  Voice's note, when no voice can be listed, links to Settings → AI.
- **An extra on the right** has Name, Description, Type, Added and Image. Draw with AI
  at the foot draws a new picture from the description; the old one stays in
  Media. Its price is in the line above the button, "Draw with AI makes a new
  picture from the description, for $0.04.": on the button it ran past the
  narrowest panel at 1280 (polish batch 15).
- **Everything on the right saves itself** 700ms after the last change, as a
  voice does, so picking another card never drops what was typed. A name or
  a description left empty is not saved, and the box turns red. An extra is
  never saved without a picture.
- **New actor (or New clothing, New backdrop, New prop, New hair look)** is
  a dropdown with Name, Description and an optional picture from Media, the
  same box as the editor's New actor (`ai-clip-new-actor.tsx`). For an actor
  the picture is a reference photo, and Create actor · $0.04 always draws.
  For an extra a picture from Media is used as it is and Create costs
  nothing; without one, Create · $0.04 draws it from the description. The
  new card opens on the right, where the voice and the rest are set. The
  price is one picture at the default model (`ASSET_DRAW_CENTS` in
  `src/lib/video/assets.ts`).
- **Select** belongs to one kind: switching kinds turns it off and clears
  the ticks.
- **Delete** is in the right panel's footer, on a right-click, and on Select's
  menu. It asks first. Deleting an actor removes its first frames in every
  project and the AI clips made from them; deleting an extra keeps its
  picture in Media.

## Old addresses

`/admin/video-editor/actors?tab=prop` sends you to
`/admin/projects?section=assets&asset=prop`, so a bookmark lands on the same
kind. The editor's Extras button's "Make one" link and the Read a script with
AI form's "Give it one in Assets" both lead to Assets on the Projects
dashboard.

## The code

- Kinds and their names: `src/lib/video/assets.ts`.
- The list: `src/components/video-assets/assets-section.tsx`, which reads
  the actors, the extras and the video projects itself and keeps them for
  the next visit (`content-assets`).
- The right panels: `actor-record.tsx`, `extra-record.tsx`, and
  `actor-sheet-card.tsx` for the sheet.
- The dashboard row: `assets` in `PROJECTS_SECTIONS`
  (`src/lib/social/projects-dashboard-search.ts`) and its branch in
  `projects-dashboard.tsx`.
- The project tab: `pane: "assets"` in `src/lib/social/project-address.ts`,
  `ProjectPaneColumns` in `src/components/content-app/network-panes.tsx`, and
  the tab in `project-top.tsx`.
