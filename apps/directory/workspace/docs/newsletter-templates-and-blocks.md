# Newsletter templates and blocks

## Templates

- **The Templates tab** lists them, and one opens in the same editor as a draft.
- **One is the main one,** marked Main. Write a draft and the automation step use
  it unless another is picked. It can't be deleted until another is made main.
- **Blocks are dragged into order,** and "/" or the + between two blocks adds one.
- **A template shows the site's real places,** picked by the same code that fills a
  draft. The AI is not asked, so looking is free. A block with nothing to show says
  so, and a draft leaves it out.
- **Send a test on a template** mails that same view.
- **Save as a template,** on a draft, keeps the blocks, their order and their
  settings. Places and the Intro's words are left out. Rich text, Button, Header
  and Footer keep their words.
- **Two templates can't share a name.** A copy is numbered.

## The blocks

| Block | What it shows |
| --- | --- |
| Intro | A greeting, a paragraph or two, and up to five highlights |
| Listings, Events, Deals, Posts, Real estate, Jobs, People | That content type |
| City tracker | Places by status. Just opened, Opening soon, Under construction and Closed are ready-made entries in the add list |
| Voting is open, Winners | Readers' choice awards |
| Festival coming up | Festivals in the block's dates, with their first events |
| Numbers | One line of counts, each with its own tick. A zero is left out |
| Send us something | Links to the site's own forms, each with its own tick |

- **A block fills only from a page open to everyone,** because anybody can read an
  email. A page that is switched off or for members keeps its block out of the add
  list, and a template that has it says "Switched off on this site".
- **It reads what the public pages read,** so a draft, a private event, a
  members-only deal and a hidden address never get in.

## A content block's settings

- **From when:** since the last sent newsletter, or the last 7, 14 or 30 days.
  Events and festivals look ahead: the next 7 days, this weekend, the next 14.
- **Which places:** category, neighbourhood, type, kind, role or status, whichever
  the content type has. One that is deleted later drops off, and the block says so.
- **AI picks the best,** off to start. The AI chooses from up to 30 places and says
  why.
- **Words by:** the AI, or the site's own words. A prompt and a model of its own.
  "Try it, about 1 cent" is in the grey footer of that view, and what the AI wrote
  shows under the boxes.
- **The look:** heading, how many (5 to start), images, card style, a button under
  each place, a "See all" link, background and space. Events add Group by day and
  an "Add to calendar" link.
- **A place with no photo is words only** inside a photo block, never a grey box.
- **"See all" carries the block's narrowing** in the address, and drops it when the
  page has no such filter.

## The Intro

- **The highlights come from the blocks under it:** right-click picks first, then
  featured events and festivals, then what the AI finds noteworthy.
- **The weather** is a tick, on to start. The AI is told about it only on a day
  with 15 cm of snow, freezing rain, a thunderstorm with gusts of 70 km/h, wind of
  90 km/h, a high under minus 20 or over 32 Celsius, or a high at least 7 degrees
  above the usual. On any other day it is told nothing, so it can't mention it. The
  numbers are in `src/lib/newsletters/weather.ts`.
- **The city** is the name in City tracker's settings.

## Adding a block for a new content type

The two halves are joined by a `Record` over the same keys, so a missing half fails
the type check.

- **`src/lib/newsletters/block-types.ts`:** its key, words and settings, with its
  icon in `block-kinds.ts`.
- **`src/server/newsletters/sources/`:** one file that finds its places, listed in
  `index.ts`.
- **Nothing else is needed** for a block that shows places. The settings box, the
  drawing and the email HTML (`src/lib/newsletters/email-html.ts`) are shared.
- **What only the editor shows never goes in the HTML.** Why a place was picked,
  marked names and banned words are drawn around it by
  `src/components/newsletters/block-drawing.tsx`. Tests hold that.
