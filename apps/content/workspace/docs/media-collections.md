# Media collections

A collection is a named group of your own files, such as "B-roll", "Hooks" or
"Client work". The editor's Media panel can show one collection at a time, so a
long library shrinks to the files you want for this edit.

## Whose it is

- **One person's.** Each collection belongs to the person who made it. Nobody
  else sees it, and nobody else's files can go into it: the server checks every
  file id against its owner before adding it
  (`src/server/video/media-collections.ts`).
- **Names are per person.** Two people can both have "B-roll". One person
  cannot have "B-roll" and "b-roll ", because names are compared with capitals
  and extra spaces ignored. Trying says "A collection with that name already
  exists." and the name box turns red.
- **A file can be in any number of collections.** Adding it to "Hooks" leaves
  it in "B-roll".

## Deleting one never deletes files

Deleting a collection removes the collection and nothing else. Every file in it
stays in the media library and in any project that uses it. The confirmation
says so with the count, for example "The 12 files in it stay in your media
library. Only the collection goes." Taking a file out of a collection works
the same way: the file stays.

Deleting a file does take it out of every collection it was in.

## In the carousel editor

The carousel editor's Image panel lists the collections in its filter menu,
under "This carousel". A collection's pictures come from the whole library, and one
placed on a slide joins that carousel project's shelf. Making, renaming and deleting
collections stays in the video editor (see
[carousel-pictures.md](carousel-pictures.md)).

## Where the buttons are

Everything is in the editor's Media panel. The shell's Admin > Media page is
not touched, because it belongs to Custom Shell and the Video app may not edit
it.

- **Making one:** press the **+** at the top of the panel and pick **New
  collection**, or press **+ Add collection** at the foot of the panel's
  filter icon's menu.
- **Showing one:** the filter icon in the panel's header lists, under Show, This video
  only, All files, Uncollected, then each collection by name, each with how
  many files it would show. Uncollected shows the files that are in no
  collection, and only appears once a collection exists. It was a row of
  chips above the files until 29 Oct 2026, then a list in the header's filter
  menu, then briefly a footer under the files, until 5 Dec 2026 (see
  [media-panel.md](media-panel.md)).
- **Rename and delete:** right-click a collection in the filter's menu. This
  video only, All files and Uncollected are views, not collections, so they
  have no menu.
- **Putting many files in at once:** press **Select** beside the filter icon,
  tick files (or press **Select all**), then **Add to collection** and pick
  one. That is one request and one message, such as "Added 10 files to
  “Hooks”." Files already in it are counted apart: "2 were already in it."
- **Making a collection from a selection:** **New collection** at the foot of
  the same menu creates it and puts the ticked files in, in one go.
- **Taking many out:** while a collection is picked in the filter, the same menu
  offers **Remove from “Hooks”**.
- **Onto the timeline:** dragging any ticked file takes every ticked one, in the
  order they were filmed ([media-panel.md](media-panel.md), "Dragging several
  files").
- **Deleting many at once:** **Delete** under Add to collection deletes the
  ticked files after one window, which says how many clips in this video use
  them ("5 clips in this video use them."), or nothing about clips when none
  do. The files go one after another, each leaving the panel as it goes; one
  that fails stops there and says why.
- **One file at a time:** right-click a file and open **Collections**. Each
  collection has a tick beside it if the file is in it. Clicking one adds or
  removes just that one, and the menu stays open so several can be ticked.

## Another tab

The collections are fetched again whenever the tab is looked at again:
switching back to it, or clicking into its window. A collection made or
deleted in another tab shows up in the filter's menu then, without a reload. A
tab that sits on screen beside the other one, never clicked, keeps its old
list until it is clicked.

A fetch that fails keeps the collections already showing and says "Your
collections could not be loaded." with Try again. It says so once, and again
only after a fetch has worked in between, so looking back at a tab while the
connection is down never stacks up messages.

If the collection being shown is deleted elsewhere, the panel falls back to
All.

## Limits

- **Names** are up to 120 characters. Longer names are cut to fit, not
  refused.
- **The panel reads 30 files at a time** and loads more as it is scrolled
  (media-panel.md, "More files than fit"). Select all ticks the files loaded
  so far and says how many: "Select the 60 shown". The server takes up to
  100 files in one request.
