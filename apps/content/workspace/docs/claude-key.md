# Claude's key

A key that lets Claude Code read a video draft on the live site, and save its
cuts, subtitles, text, description and name, with the live database's port
closed. The walking-tour skill (`.agents/skills/Video/walking-tour-edit`) is
what uses it.

Tyler, 25 Dec 2026, on what the key may do: "Edit drafts only". On a draft that
is open in the editor: "Claude waits". On how long a key works: "Until you
switch it off".

## Making one

The ⋮ of Projects, under Claude. The key is an admin's own: each admin has one
key at most, and it reaches only that admin's videos.

- **Make a key** shows the key once, with Copy beside it. Leave it and the key
  is gone, because only its hash is stored. A lost key is replaced with a new
  one.
- **After that** it says when the key was made and when it was last used.
- **Make a new key** and **Switch off** ask first, because the key Claude holds
  stops working at once.
- **The buttons are in the view's grey footer,** under the words and the key
  (Tyler, 1 Jan 2027: "make sure bottom buttons in the 3 dot dropdown are in
  the footer"). While the key is read there is no footer.
- **Where it goes:** Tyler pastes it into `apps/content/.env.local.claude`
  himself. Git ignores that file. Claude never types it, prints it or asks for
  it in a chat.

An admin who is suspended, or is no longer an admin, is refused from the next
call on.

## What it opens

Five addresses, all under `/api/connect/claude/drafts`, with the key in the
`Authorization` header. They are the files in
`src/routes/api/connect/claude/`, and `claude-key.test.ts` fails if another
one appears there.

| Address | What it does |
| --- | --- |
| `GET /` | Lists the newest 300 videos: project, name, status, version, last change |
| `GET /<id>` | One draft: timeline, description, name, version, whether it is open in the editor, and the names of the project's other videos |
| `POST /<id>/timeline` | Saves the timeline |
| `POST /<id>/description` | Saves the YouTube description |
| `POST /<id>/name` | Renames the video |

The timeline comes with today's address of each file's 720p copy, which is how
the skill watches the footage. The other videos come newest first, each with
whether it is finished, so the skill can pick a question or a statement title
that doesn't repeat the last one's.

**It never** exports, posts, deletes, archives or makes a thumbnail, and it
reads no account, email, password or setting.

"Drafts" is what the key may do, not which status a video has. A video that was
exported or posted can still be read and saved, as it can in the editor. An
Archived one can't, and one in the Bin is "not found".

## What a save is refused for

All of these are checked with the draft's row locked, in the same step as the
save, so nothing can change in between (`saveToDraft` in
`src/server/content-app/claude-key/drafts.ts`).

- **It is open in the editor.** "This video is open in the editor. Close it,
  then save again." It counts a window editing it, seen in the last 90 seconds.
  One opened read-only doesn't count ([two-windows.md](two-windows.md)).
- **The timeline moved on.** A save sends the version it read. "The draft moved
  on to version 24. Read it again."
- **The words changed.** The description and the name sit outside the version,
  so their saves send the words they read, and are refused when Tyler has
  changed them since.
- **A file isn't his.** A clip, or a sticker's round picture, that brings in a
  file which isn't in his library is refused and nothing is saved. A clip
  already in the draft whose file is gone stays, as it does in the editor.
- **The stored timeline can't be read.** Reading it would give an empty
  timeline, and saving that back would lose the draft.
- **Words too long.** A name past 200 characters or a description past 20,000 is
  refused, not cut.
- **More than 120 calls in a minute.** The refusal says how many seconds to
  wait.

If Tyler opens the draft while a save is landing, the editor's own version check
catches it, as it does for two windows.

## Getting back what Claude replaced

Before every timeline save, the version it replaces is kept in History as
"Before Claude's save", whatever History's own hour and break rules say. If that
version can't be kept, the save doesn't happen. The version Claude leaves reads
"Saved by Claude". The description and the name have no history, so the skill's
report gives the old name.

History keeps 20 versions and never the same one twice, so many small saves
push older ones out. The skill saves once for each step, not once for each
line. See [project-history.md](project-history.md).

## The skill's script

`scripts/draft.mjs` in the skill lists, reads and saves. `read` writes the
timeline and the description to files, and each save sends the version and the
words **from that read**. Reading again just before a save would hide a change
Tyler made in between. Before it sends a timeline it checks that the footage has
no gap and every subtitle passes the check.

It sends the key to `https://content.barelycompany.com`. With
`CONTENT_URL=http://localhost:3029` it sends to local Content, which has its own
database and so its own key. Any other address without https is refused, and so
is a redirect.

## Where it lives

- `drizzle/0327_content_claude_keys.sql` — the `content_claude_keys` table, and
  History's new reason.
- `src/server/content-app/claude-key/` — `key.ts` makes and checks a key,
  `drafts.ts` reads and saves, `answer.ts` is the limit and the answers.
- `src/components/content-app/claude-settings.tsx` — the tab.
