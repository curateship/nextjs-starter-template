# Carousels made from a video project

A carousel can remember the video project it was made from. The video project
lists those carousels, and deleting it asks what happens to them.

This is the "made from" link, `project_id`. Which carousel project holds a
carousel is a different thing, `carousel_project_id`
([carousel-project-carousels.md](carousel-project-carousels.md)).

## How a carousel joins a project

- **Make a carousel** from a project's first frames (the AI clip panel) makes
  a carousel made from that project, in that same project (since 27 Nov
  2026; until then the window asked which carousel project).
- **Writing one with AI** from a project's script does the same (see
  [carousel-writing.md](carousel-writing.md)).
- **Copies** stay in the same project: a duplicate, a copy in another shape
  and a translated copy.
- **A carousel started blank or from a template** is made from none.
- **Saved as** `project_id` on `video_carousels` (`drizzle/0138`).

## Where the project shows them

The video editor's AI clip panel has a Carousels card under "Made in this
project", listing each carousel with its first picture and slide count. A
click opens it in the carousel editor.

## Deleting the project

Deleting a project in Content deletes its own carousels with it, with no
question (Tyler, 27 Nov 2026: "Merge Carousels into projects";
[content-app.md](content-app.md), "One project"). A carousel in another
project that was made from this one's videos stays there, made from none.
The window below is Video's own video projects list, which Content does not
show.

Tyler, 20 Oct 2026: asked each time.

- **The delete window** says how many carousels the projects have, and offers
  "Keep the carousels, with no project" or "Delete the carousels too".
- **Nothing is picked to start.** Pressing Delete before choosing says to
  choose first.
- **Keep** leaves each carousel in its carousel project, made from no video
  project.
- **Delete** removes them with the project. Their kept exports stay, as they
  do when a carousel is deleted from its list (see
  [carousel-exports.md](carousel-exports.md)).
- **A project with no carousels** gets the old window, with no question.
