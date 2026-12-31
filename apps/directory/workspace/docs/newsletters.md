# Newsletters

A site can send a newsletter built from its own content. A template says which
blocks go in. Writing a draft fills each block from the site, and the AI writes
the words. Nothing is sent until an admin reads the draft and clicks Review and
send. The task is `workspace/tasks/newsletters/01-newsletters.md`.

- `newsletters-dashboard.md`: Admin → Newsletters, a draft, Needs you and
  Subscribers.
- `newsletter-templates-and-blocks.md`: templates, every block and its settings.
- `newsletter-drafts-and-the-ai.md`: how a draft is written, checked and paid for.

## Tyler's rules (30 Dec 2026)

- **Sending:** "A newsletter should never send by itself. Its always a draft and
  review". Every way of writing one ends in a draft with no send time. A draft he
  schedules in Review and send goes at that time, because that is his own click.
- **Emails to him:** "I dont want any emails to me regarding draft ready etc..".
  No email and no bell notice. A waiting draft shows in the dashboard only.
- **Blocks:** "Every content type should have a block, more will be added in the
  future".
- **The Intro:** "just a block that greet, maybe some weather update or
  mentioning some major events". The weather goes in only "if its worth
  mentioning like if there is a blizzard today or if the day as an unusual nice
  weather".
- **What counts as new:** since the last sent newsletter, newest first. A place
  stays out for the next 2 newsletters after it was in one.
- **The AI's cap** starts at $25 a month.
- **Newsletters show only in Newsletters,** never in CRM → Broadcasts.

## Shared with the CRM

He chose "Shared underneath".

- **A newsletter is a row in the shell's `broadcasts` table** and a template is a
  row in `broadcast_templates`. Both carry the mark `app_area = 'newsletters'`,
  which keeps them out of every CRM list.
- **The CRM's sender mails it.** Unsubscribe links, bounces, opens and clicks are
  the shell's. Directory has no sending code of its own.
- **A subscriber is a person in CRM → Subscribers with the tag "Newsletter".**
- **A broadcast to "Everyone subscribed" still reaches newsletter subscribers.**
- **Directory's own tables** start with `newsletter_` and hold only what the shell
  has no column for: the left page, the settings, one row for each draft, the
  drafts being written, and the right-click choices.

## Each site is on its own

- **Templates, prompts, banned words, the cap and subscribers belong to one site.**
- **Copying a site** offers "Copy newsletter templates and AI settings". It takes
  the templates, prompts, banned words, cap and Never repeat number. It leaves
  behind subscribers, newsletters, the month's spend, the business name, the
  mailing address and the sign-up boxes, which are the other site's own.

## What a site starts with

- **One template, "Weekly newsletter",** with one Intro block between a Header and
  a Footer.
- **One automation, "Friday newsletter", switched off:** every Friday at 9:00,
  then Write newsletter draft.
- **Both are made once,** the first time an admin opens the dashboard. A site that
  deletes them never gets them again. That admin's AI allowance pays for the
  drafts the automation writes.
- **No link is added to the left menu.** An admin adds `/admin/newsletters` in
  Settings, as with every other dashboard.

## Before a first real send

- **The site needs its own Newsletter from address and Resend key** in Settings →
  Email (`docs/shell/contacts-and-sending.md` in the repo).
- **It needs a business name and a mailing address** in Settings → Newsletters →
  Who is writing. Review and send stays shut without them.

## What Canada's anti-spam law asks

Looked up on 30 and 31 Dec 2026, from a search tool's summaries of these pages and
not from the pages in full. This is not legal advice.

- **Every commercial email** has to say who sent it, give a mailing address, give
  a phone number, an email address or a web address too, and carry an unsubscribe
  link. The contact details have to work for 60 days after sending, and an
  unsubscribe request has to be honoured within 10 business days
  ([CRTC questions and answers](https://crtc.gc.ca/eng/com500/faq500.htm),
  [CRTC guide](https://crtc.gc.ca/eng/com500/guide.htm)).
- **What the app does about it:** the Footer block prints the business name and
  the mailing address, and always needs its Unsubscribe link. Counting the
  email's own links as the web address is our reading, and no page says so.
- **A sign-up has to be opt-in.** A box that is ticked already doesn't count, and
  an email box somebody fills in and sends does
  ([CRTC bulletin 2012-549](https://crtc.gc.ca/eng/archive/2012/2012-549.htm)).
  Ours asks for a typed address and then a click in an email.
- **A sign-up form has to say who is asking:** the name the business goes by, a
  mailing address, a phone number, email or web address, and that people can leave
  ([section 4 of the regulation, as printed in 2012](https://gazette.gc.ca/rp-pr/p2/2012/2012-03-28/html/sor-dors36-eng.html)).
- **Our boxes don't print a mailing address yet.** They show the site's name and
  "Unsubscribe any time". Printing the address from Who is writing on public pages
  is Tyler's call, to make before the boxes go live. Justice Canada's current copy
  of the regulation could not be opened, so check it for later changes.

## Two outside services

- **Open-Meteo** gives the weather and finds the city. Its free service is for
  [non-commercial use only](https://open-meteo.com/en/terms), so a live site that
  earns money needs its paid plan or another source. Tyler has not chosen yet. The
  weather tick on the Intro block switches it off for one template.
- **Gmail cuts off a long email** past about 102 KB of HTML, by
  [HubSpot's](https://knowledge.hubspot.com/marketing-email/review-and-decrease-the-size-of-marketing-emails)
  and other email companies' help pages. Google doesn't publish a number. The draft
  measures itself and warns. Resend may lengthen links to count clicks, which was
  not measured, so an email close to the limit may still be cut.
