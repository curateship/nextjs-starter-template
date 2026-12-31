# How a newsletter draft is written

## Three ways to start one

- **Write a draft,** on the dashboard, with a template and the dates to cover.
- **Write a draft from it,** at the foot of a template.
- **The "Write newsletter draft" step** in Automations
  (`directory-automations.md`).

All three run one function, and none of them sends.

- **One draft at a time for a site.** A second click says one is being written.
- **It is background work.** It starts at once in the server that got the click,
  and the background pass picks up one that server lost.
- **The older unsent draft is skipped,** never a scheduled one. It can be brought
  back, changed and sent.

## Which places go in

1. **Keep out** is settled first, then right-click picks, which go at the front of
   their block.
2. **Never repeat:** a place in one of the last 2 sent newsletters stays out.
   Skipped and unsent drafts don't count. "Voting is open" is left alone, because
   voting lasts longer than a week.
3. **Newest first,** up to the block's number, inside its dates.
4. **A place shows once.** The block higher up keeps it and the lower one takes its
   next. A City tracker place and its listing count as one, and so do the days of
   one repeating event.

- **"Since the last sent newsletter" counts from when that one was written,** not
  from when it went out. A place that went up while a draft waited for its review
  would otherwise be in neither.
- **With none sent yet** it means the last 7 days.
- **Dates picked in Write a draft** replace what Events and festivals show. They
  replace the other blocks' dates only once the first picked day has started.
- **What a draft holds is a copy** of each name, photo, link and fact. What is
  reviewed is what goes out, and To check says when the site has changed since.

## What the AI does

- **It writes** a line for each place, the Intro, the subject and the grey line
  after it. It is given facts from the site and told to make nothing up.
- **It reads the last three sent newsletters** to copy the voice, never the content.
- **It gives back the names it used.** Each is matched to a record in the draft,
  then on the site, and linked. One that matches nothing is marked, in a
  highlight too.
- **The banned words** go to it as a rule, and code checks its answer afterwards:
  whole words, any capitals, never inside a real name or the site's own words.
- **A block's own prompt wins** over the main prompt where the two disagree.

## When the AI can't answer

- **The draft is still written,** with each place's own words, no Intro, and a
  subject built by rule, such as "This week in Toronto: Winter Night Market and
  13 more".
- **It says why:** no key, the month's cap, the admin's allowance, or the provider
  failing. Write it with the AI is there for later.

## Changing an open draft

- **Fill again** brings in today's places. It asks first when the block was changed
  by hand.
- **Write again** takes a short note, such as "shorter", and changes the words
  only. Put back returns the ones from before, once.
- **Swap, Remove and Add a place** search that content type. Kept-out places are
  left off. A new place gets its line from the AI unless the block skips the AI.
- **The answer goes to the editor,** which saves it as it saves typing. The server
  never writes under somebody who is editing.
- **While one is on its way,** the rest of the draft can still be changed. A
  heading or a setting changed in that same block stays. To check's buttons and
  Review and send wait for it.
- **Only a draft is filled or written.** On a scheduled newsletter those buttons say
  to click "Do not send it" first, so the AI's words are always reviewed. Typing
  over its words still works.
- **Write it with the AI** is offered until its words are saved in the draft. Close
  the draft before they arrive and the offer is still there.

## What it costs

- **The admin who clicked pays,** or the automation's author, from their AI
  allowance in the shell.
- **The site's cap** adds up every Newsletters call in the calendar month, by the
  site's time zone. An empty box is no cap. Try it and Write again count too.
- **A draft's Details** show what it cost, rewrites and swaps included.
- **The figures are added up from the AI meter's tokens,** because the meter rounds
  each call to a whole cent.
- **About 9 cents a draft on Claude Sonnet 5 is an estimate** from the app's price
  list. No draft has been written by a real AI yet: this Mac has no key.

## Where it is in the code

`src/server/newsletters/`: `drafts.ts` writes one, `jobs.ts` runs it, `fill.ts`
picks the places, `ai-write.ts` holds the instructions, `ai-ask.ts` is the one door
to the AI, `names.ts` matches names, `open-draft.ts` is Fill again to Swap, and
`changes.ts` compares a draft with the site. Tests never call the AI, Open-Meteo or
Resend: `test-newsletters.ts` makes the site they run on.
