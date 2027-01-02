# The Newsletters dashboard

Admin → Newsletters, at `/admin/newsletters`. What it shares with the other
dashboards is in `shared-dashboards.md`, and `newsletters.md` holds the rules.

- **The rows on the left:** Overview, Newsletters and Subscribers.
- **Three tabs over the list:** Newsletters, Needs you and Templates (Tyler,
  30 Dec 2026: "needs you and templates should be tabs here not in the blocks"). The ⋮ after them
  drags them into order for the whole site.
- **The Overview's cards:** Needs you, which counts every line of that tab, Subscribers, The AI this month
  beside its cap, Last sent with its opens and clicks, and Sign-ups by box for the
  last 30 days and for all time.

## The Newsletters tab

- **Columns:** subject, status, template, written and progress.
- **Status in Filter:** All, Drafts, Scheduled, Sent and Skipped.
- **A draft being written** shows as a "Writing…" row. When it fails, the row says
  why and no half-made draft is left.
- **Right-click or tick rows** to skip, bring back or delete drafts. A sent or
  scheduled newsletter can't be deleted here.

## A draft on the right

- **The email is the CRM's own editor.** The subject and the grey line after it are
  typed in place, and every change saves itself.
- **Details:** status, template, the dates it covers, who or what wrote it, the
  blocks left out as empty, what the AI cost, and who it goes to.
- **To check** lists what needs a look before sending. It is worked out from the
  draft as it is on screen, so a line goes the moment its cause is gone:
  - **A record that changed** since the draft was written, such as an event that
    was cancelled or a listing that closed. Remove takes the place out. Fill again
    brings in what the site says now.
  - **A name that matches nothing on the site.** Link it, Remove it, or "It's
    fine". Review and send stays shut until each one is settled.
  - **A banned word** the AI used anyway.
  - **An email long enough for Gmail to cut off,** and by how much.
  - **A draft written without the AI,** with the reason and Write it with the AI.
- **Review and send** opens the shell's own dropdown with "Only certain tags:
  Newsletter" chosen. With changed records in the draft it names them first and
  still opens. It is always a button in the footer: it has no eye in the ⋮, so nobody
  can hide it.
- **Once scheduled,** the button says "Do not send it", which makes it a draft
  again.
- **Once sent,** the newsletter can't be changed, and its numbers show above it.
- **The ⋮** has Save as a template, Skip this draft and Delete.

## Needs you

- **It lists,** in this order: Add who is writing, then for each waiting draft the
  draft itself, its changed records and its unknown names, then each right-click
  pick the main template has no block for.
- **A click opens the draft** at the block the line is about.
- **Only the newest 5 waiting drafts are read.** Writing a draft skips the one
  before it, so more than one waiting is rare.

## Subscribers

- **Everybody in CRM → Subscribers with the tag "Newsletter".** The sign-up boxes
  have given that tag since Posts was built.
- **New contact and Import from CSV** are the CRM's own forms, and put the tag on.
  Tags somebody already had are kept.
- **Take off the list** removes the tag and leaves the person in the CRM. The
  Unsubscribe link in an email takes them off every email from the site.
- **Where they joined** is the box they signed up in, "Import" or "Added by hand".
- **A click opens the CRM's own contact panel.**

## Right-click choices on the other dashboards

- **"Put in the next newsletter" and "Keep out of newsletters"** are on the rows
  of Listings, Events, Deals, Posts, Real estate, Jobs, People and City
  tracker, and for many rows at once in the "N selected" menu
  (`changing-many-records.md`).
- **Put in** holds until a newsletter with that place in it is sent. A skipped
  draft doesn't use it up. The place goes first in its block, and Never repeat
  doesn't stop it.
- **Keep out** holds until "Allow in newsletters".
- **The open record says which one is set.** The lists show no mark.

## Its settings

In the left ⋮ (`dashboard-settings.md`), and every answer saves itself:

- **Time zone,** which is the whole site's.
- **Never repeat:** how many newsletters a place is left out of, from 0 to 12.
- **Who is writing:** the business name and the mailing address. Review and send,
  To check and Needs you open this row when it is empty.
- **The AI:** the model, the four prompts with Try it, the banned words and the
  monthly cap (`newsletter-drafts-and-the-ai.md`). A prompt opens a box wider than
  the ⋮, so the words have room.
- **Sign-up boxes:** one switch, heading and line for each place a box shows
  (`post-pages.md`).

## Where it is in the code

- `src/components/newsletters/dashboard/`: the dashboard, the lists, the draft and
  the template.
- `src/server/newsletters/`: everything behind it. `needs.ts` is Needs you,
  `subscribers.ts` the list, `picks.ts` the right-click choices.
- `src/lib/newsletters/check.ts`: every rule under To check, tested in
  `check.test.ts`.

## Two things of the shell's that look like faults

- **Test newsletters don't reach the Outbox.** Without a working Resend key the
  shell only writes "would send" to the server's log. The Outbox holds the other
  emails, such as a sign-up's confirm link.
- **The Header block shows "CMS" in the editor** and the site's name in the sent
  email. CRM → Broadcasts does the same.
