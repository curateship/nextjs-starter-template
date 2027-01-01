# A list in Content

Every list on a dashboard in Content is the shell's shared one, so a change to it
reaches all of them (Tyler, 31 Dec 2026: "one change for one changes for
all"). What it does everywhere is in the repo's
`docs/shell/three-panel-pieces.md`, under "A list". This file holds only what
is Content's own.

## The header

- **Left to right:** the tabs or the list's name, "N selected", the search box,
  Select, Filter, the list's own dropdowns, Grid and List, New (Tyler, 31 Dec
  2026, answering "How should a list's header look": "31 Dec shape"). This
  replaces the header of 27 Nov 2026, which had search as an icon and Select
  in the ⋮.
- **On a project's page** the header starts with the arrow back and the
  project's tabs, and ends with the project's ⋮ (`ProjectMenuButton`). Jobs is in
  that ⋮, on General, for every network that has jobs.
- **The list's own dropdowns** are for which list shows: Promote's network, a
  network's lists, Assets' kinds, Content's kind and status. A list draws one
  anywhere inside the header as `HeaderChoice`, and it lands after Filter.
- **A sentence about the whole list** is its `notice`, under the header: a paused
  network, no reading account yet.

## The pieces

| Piece | What it is for | File in `src/components/` |
| --- | --- | --- |
| `PageList` | The shared list, on a dashboard or on a project's page | `content-app/page-list.tsx` |
| `useLocalList` | A list read whole, which searches, sorts and cuts pages in the browser | `content-app/local-list.ts` |
| `OwnPostsList` | X's, LinkedIn's and Medium's own posts | `social/own-posts/own-posts-list.tsx` |
| `PlacesList` | Communities, groups and publications | `social/own-posts/places-list.tsx` |
| `PlainMiddle` | A middle that isn't a list, such as a rack's Shelf, under the same header | `content-app/list-header.tsx` |
| `WaitingMiddle` | The middle while its rows are read, or what went wrong | `content-app/list-header.tsx` |
| `ProjectFrame` | The three panels of a project's page | `social/projects/project-frame.tsx` |
| `ProjectsFrame` | The same for the editors', trackers' and commenting lists | `content-app/` |

## What holds for every list

- **Pages** follow the rows per page setting. Select all reaches every page.
- **The sort is remembered** in this browser, under the list's own key
  (`remembered-sort.ts`).
- **Filter's first choice says All.** "Any time" and "Any or none" stay, since they
  aren't All.
- **Nothing there is "None",** never a dash. "Not read yet" is for something nobody
  has read. A sound's or a file's missing length is still a dash.
- **A status is one coloured pill,** in the colours of the open record's dot.
- **Recent times are words, older ones a date:** "3 minutes ago", "Yesterday", "Dec 23,
  2026" (`list-time.ts`). The full date is on hover (`When`).
- **Big numbers** have a capital: "131K", "2.4M".
- **An empty list** says what is missing and has the New button under the line, but not
  for a guest who can't use it.
- **On a phone** a row has a second grey line with what its hidden columns say.

## Tabs of a list

Where there is no room for every tab, the rest go into the shell's ⋮ after them. On a
network opened from the Commenting block the tabs become one dropdown in a header
under 768px. Dropdowns in a narrow header show their icon alone, with the name on
hover (`IconChoiceMenu`), since their words read "A…" there.

## Moving between a project's tabs

Three things keep a click from flashing the page (Tyler, 27 Nov 2026: "why
does cliucking on promote flashes the page. and the overview amount kept
flashing as well"):

- **The frame stays.** `ProjectFrame` keeps the left panel and the dropdowns while the
  tab changes, and each list hands over its middle and its record.
- **The header is there while the list is read** (`WaitingMiddle`).
- **Overview's count is remembered** (`projects-left.tsx`).

## Lists that keep a table of their own

`src/components/content-app/dashboards-share-their-ui.test.ts` fails when a
dashboard draws its own table, ⋮, footer or window, and names the file. These
are allowed, each with its reason in the test:

- **A mailbox's mail** in Emails, grouped by sender, with a height and folds of its own.
- **Jobs,** a table inside a dropdown, with no record to open.
- **The video and carousel editors' left list** (`pieces-panel.tsx`), which keeps the
  editors' look.
