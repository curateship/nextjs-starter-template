# A project holds its carousels

A project holds as many carousels as you like, the way it holds videos
([project-videos.md](project-videos.md)). What a series shares is set once on
the project. Since 27 Nov 2026 a carousel project is no longer a thing of its
own: it is a project's carousel side, the row of `video_carousel_projects`
under the project's own id, made, named and deleted with the project (Tyler:
"Merge Carousels into projects, I can create a video, now I want to be able
to create a carousels"; [content-app.md](content-app.md), "Carousels").

## Tyler's rules

- "carousels and videos need to have the same pattern and it has to follow
  coding standards"
- "why would we combine them both in projects when they're completely
  different things" (1 Nov 2026). Replaced on 27 Nov 2026 by "Merge
  Carousels into projects": one project holds both, each in its own editor,
  and Content lists both as drafts.
- His picks, 1 Nov 2026: the picture shelf, the look, the caption footer and
  the templates are set once per carousel project. All of a person's existing
  carousels go into one carousel project. Making a carousel from a video
  project asked each time which carousel project to use until 27 Nov 2026;
  it now goes in the same project.

## What belongs to the project, and what to each carousel

- **Set once on the project:** its picture shelf, the look a new carousel
  starts with, and the caption footer, from the project ⋮'s Carousels tab on
  Content ([archive.md](archive.md)). The name is the project's own.
- **Set on each carousel:** its slides, shape, caption, name, pin, archive,
  history, exports and the template mark. Its status, Draft, Exported or
  Posted, is worked out from its exports and posts
  ([content-status.md](content-status.md)).
- **Where it is stored:** the project is a row of `video_carousel_projects`.
  Each carousel's `carousel_project_id` names it. A carousel's `project_id`
  still means "made from this video project"
  ([carousel-projects.md](carousel-projects.md)); the two never mix.

## Opening a project

- **Which carousel opens:** the one you had open last in that project. The
  first time, the first in the Carousels tab, which is the last edited.
  Remembered per person on the server, in
  `video_carousel_project_last_carousels`.
- **The address:** `/admin/video-carousels/<project>?carousel=<carousel>`.
- **Old addresses** from before carousel projects named the carousel itself
  (`/admin/video-carousels/<carousel>`). They are sent on to the carousel's
  project with `?carousel=`, so every old link still opens it.
- **A project with no carousels left** shows "has no carousels" with a New
  carousel button. Opening it never makes a carousel.

## The Carousels tab

- **First on the carousel editor's rail**, ahead of Slides, and picked when
  the project opens.
- **The same panel as the Videos tab** (`PiecesPanel` in
  `src/components/video-assets/pieces-panel.tsx`): Select, filter (sort,
  status, archived) and + in the header, drafts above exported above posted,
  Load more past 200,
  and a row menu with Rename, Duplicate, Move to project, Pin, Archive, the
  statuses and Delete. A row's right-click is Mass select, Duplicate and
  Delete, as on the Videos tab (Misc 4, 5 Dec 2026). On a finished carousel
  Delete reads Move to the Bin and doesn't ask
  ([project-videos.md](project-videos.md)).
- **Its own extra:** "Offer as template" in the row menu
  ([carousel-templates.md](carousel-templates.md)). There is no Add to
  project: a finished export goes into the project's Archive by itself.
- **New carousel (+)** opens the New carousel window, which asks for a name
  and a shape, or a template, or what AI should write from. It never makes a
  carousel by itself.
- **Duplicate** puts the copy in the same project, just under its original.
- **No Move to project** since 27 Nov 2026 (Tyler: "Remove it"): a carousel
  stays in the project it was made in.

## The picture shelf

- **One per project.** A picture uploaded, dropped or kept from Pexels in any
  of the project's carousels is on the shelf in all of them. Pictures already
  on any of its carousels' slides show there too.
- **Stored in** `video_carousel_project_media`.

## The look and the caption footer

Set from the project ⋮'s Carousels tab on Content, each a row that saves
itself ([archive.md](archive.md), "The middle panel"). Until 27 Nov 2026 they
were a cog on the carousel project's row.

- **The look:** font, text colour, largest text size, line height, letter
  spacing, the box behind the text, the outline and the slide background. A
  field left empty keeps the usual starting value.
- **The largest text size** is the size of the biggest words on the new
  carousel; the rest keep their size against it, so an AI draft's headline
  stays bigger than its body. A box may then need resizing; the editor says
  when words run past their box.
- **What uses it:** a blank carousel and one written by AI start with every
  text layer and slide number in the look, and every slide in the background.
- **What does not:** a carousel from a template keeps the template's design,
  and copies (duplicate, another shape, a translation) keep their original's.
  Changing the look never changes a carousel already made.
- **The caption footer**, such as hashtags or a sign-off, goes at the end of
  every new carousel's caption, where it can still be changed. Copies keep
  their original's caption as it was. AI "Write caption" puts the footer back
  under what it writes.

## Making a carousel from a video

The first-frames window in the AI clip panel, and a template's "Make it a
carousel too", put the carousel in the same project, with no question. The
carousel still remembers the video project it was made from.

## The move to carousel projects

Migration `drizzle/0146_video_carousel_projects.sql` did it.

- **Every person with carousels** got one project, "My carousels", holding
  all of them. Each carousel's shelf was joined into the project's.
- **Left for one release:** the old per-carousel shelf, `video_carousel_media`.
  Nothing reads it.
- **For the deploy window**, while the release before 0146 still runs: a
  carousel it makes goes into that person's last edited carousel project (or
  a new "My carousels"), by the trigger `carousel_project_for_carousel`; a
  picture it uploads is copied onto the project's shelf by
  `carousel_media_to_project`.
- **Owed:** a later release drops `video_carousel_media` and both triggers.
