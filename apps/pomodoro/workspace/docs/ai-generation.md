# AI backgrounds and sounds

A Pro member types what they want and gets it a minute or two later: an animated
background from Google's Veo, or an ambient loop from ElevenLabs. Five
backgrounds and twenty soundscapes a month.

## Hidden until it goes live

Tyler, 15 Nov 2026: "I want to hide the ai features for pro users because this
feature is not ready to go live but it will eventually. I just want to hide it
for now. Can you add a setting to hides it from pricing and dashboards."

On screen an AI sound is a "sound", like every other (Polish 6, part 64, 1 Jan
2027). The stored kind stays `soundscape`, and so do the notices already sent.

It is the AI generation row in Flowfly's left ⋮ (`ai.generation` in `src/lib/pomodoro/app-settings.ts`). It
starts off. Off, nobody sees the feature, admins included, so turning it on
is also how an admin tries it out:

- **The plans page** (`/plans`) drops "AI sounds, 20 a month" and "AI
  backgrounds, 5 a month" from the Pro cards. The headline line, the line
  after paying and the page's link preview say "Pro adds every sound and
  background, hosting rooms, your own uploads and your full history." That is
  Tyler's approved sentence with only the AI clause taken out
  (`proSummary(ai)` in `src/lib/pomodoro/pro.ts`).
- **Settings → Plan** has no "AI credits this month" card, and a free
  account's line uses the same shorter sentence.
- **My uploads** (`/uploads`) has no "Generate your own" card and no
  "Generate with AI" button, and the line under the title no longer says "or
  made with AI". A `?prompt=` link still loads the page and the words leave
  the address, with nothing to scroll to.
- **The server refuses as well as hides.** A generation request from a tab
  left open, or sent by hand, is refused with "AI generation is not turned
  on yet." and takes no credit. A 5-background or 20-sound pack cannot be
  bought, so nobody pays for credits they cannot use. 10 GB more space is still
  for sale.

What stays the same: files already made keep their "AI" mark and stay in the
grid, a generation already queued finishes, the admin's AI usage list is
unchanged, and the shell's own `/pricing` page is untouched (nothing in the
product links to it, and it is a shell file).

## What a member sees

"Generate your own" is one card under the uploads on each tab of My uploads
(`/uploads`, moved off `/backgrounds` and `/sounds` on 10 Oct 2026), drawn to Tyler's Sounds design of 7 Oct 2026. Its heading reads
"GENERATE YOUR OWN" with an orange "PRO", and this month's counter sits beside
it ("20 of 20 left this month"). Under it come the sentence saying what it
does, the three suggestions as pills, and a list of what has been asked for
and how it went. The prompt box runs along the card's foot under a full-width
divider, with no frame of its own, and the orange Generate button at its
right end. Clicking a suggestion fills the box and puts the cursor in it. A finished one is an ordinary upload, so it
appears in the grid above and the list just says "In the grid above".

Nothing is pressable until the server has answered, and a shut control always
says why:

- A guest is told to sign in on a Pro plan.
- A free account is told AI generation is a Pro perk.
- **A server with no provider key says so plainly** rather than taking the
  request and failing a minute later: "AI backgrounds are not switched on yet."
  or "AI soundscapes are not switched on yet." A member cannot reach the
  provider settings, so the line no longer tells them about operators and
  keys. Operators see the keys on Settings → AI in the admin.
- A member who has used the month's allowance is told when the next lot arrives.
- **Credits that could not be loaded say so, with Try again.** The window
  shows the shared error row in the card, and Generate's reason reads "Your AI
  credits could not be loaded, so Generate waits until they are." Generate used
  to stay grey with no reason for good, because a failed load never counted as
  an answer (`media-generator-section.tsx`).

**A prompt that is too short does not grey the button out.** Prompts need 5
characters (`PROMPT_MIN_LENGTH` in `src/lib/pomodoro/generation.ts`). Pressing
Generate on fewer says "Describe it in a few more words." under the box, marks
the box `aria-invalid`, and sends nothing. Typing clears the line. The button
used to go grey with no reason at all, the one shut control in the product that
did not say why.

**A failed line has Try again.** Pressing it puts that line's prompt back in the
box, replacing whatever was there, and moves the cursor into it. It does not
send on its own; Generate still does that. A failed generation is refunded, so
the only cost of trying again was retyping it. Lines that worked or are still
running have no button, and neither does a failed line while the box is shut
(a free plan or no provider), because the words would have nowhere to go.

## More on each line (task 06, 10 Oct 2026)

Each line under the box says what was asked for, what happened to it, and
what can be done next.

- **Make another** on a finished line puts its prompt back in the box and
  the cursor in it, the same as Try again on a failed one. Nothing is sent
  until Generate. It is hidden while the box is shut (a free plan or no
  provider).
- **Make a matching sound** on a finished background, and **Make a matching
  background** on a finished soundscape, open the other tab of My uploads
  with the same prompt in that generator's box. The words travel in the
  address (`/uploads?kind=sound&prompt=…`), and the page takes them out again
  once the box has them, so a reload does not fill it twice.
- **A waiting line says where it stands**: "2 ahead of you, about 4
  minutes", or "Next in line" (`describeQueuePlace` in
  `src/lib/pomodoro/generation.ts`). The worker takes the oldest request of
  either kind first, one at a time, so everything older than it, waiting or
  being made, is ahead of it. Each one ahead adds its kind's typical time: 2
  minutes for a background, 30 seconds for a soundscape. A Veo render can take
  longer, so it is "about". The line updates on the panel's 5-second re-read.
- **The line shows what was chosen** before the prompt: the style, "From my
  picture", or "Background and sound".

## Style pills

Anime, Watercolour, Real film and Pixel art sit under the background's
suggestions, one at a time; pressing the lit one again turns it off. The
style's words go inside the prompt frame, after "locked camera … no text",
so a style adds a look and never lifts a rule (`backgroundPrompt` in
`src/server/pomodoro/generation-providers.ts`). The list is
`GENERATION_STYLES` in `src/lib/pomodoro/generation.ts`. Soundscapes have no
styles.

## Starting from your own picture

"Start from" under the styles lists the member's own ready pictures, with
"Words only" first. Picked, the picture is sent to Veo with the prompt as the
film's first frame (`instances[].image` with `bytesBase64Encoded` and
`mimeType`). Veo's predictLongRunning call refuses `inlineData` ("isn't
supported by this model"), tried against the live API on 10 Oct 2026. It
costs one background credit, the same $0.40.

- **Only the member's own picture.** The server checks it is theirs, a
  picture, finished and not in the bin when the request is accepted, and the
  worker checks again before sending it, because it can be deleted while the
  request waits (`src/server/pomodoro/generation-pictures.ts`).
- **A picture gone by then** fails the request with "The picture was deleted
  before it could be used." and the credit comes back. Nothing reaches Google
  and nothing is booked on the AI usage page.
- **The picture is shrunk to 1280 pixels on its long side** and sent as a
  JPEG, because the film is 720p anyway and a 10 MB photo would be most of
  the request.
- The menu only appears once the member has a picture to offer.

## A whole look from one prompt

The tick "Background and sound, from one prompt. Uses one credit of each."
sits on both generators while the other kind's provider is set up and the
member has a credit of it left. Ticked, Generate makes a background and a
soundscape from the same words.

- **Both credits are taken in one transaction**, backgrounds first, and both
  are refused together when either kind is used up. Nothing is queued unless
  both are (`requestGenerations` in `src/server/pomodoro/generation.ts`).
- **Each half is refunded on its own.** A failed soundscape gives back the
  soundscape credit; the background still finishes and is charged.
- **The bell waits for both.** The first half to finish says nothing. When
  the second finishes, one notice says "Your AI look is ready." with "Press
  Use both on My uploads." If one half gives up, the other is announced on its
  own as any file is. Both halves are locked in a fixed order before either is
  settled, so a pass finishing one half and a pass giving up on the other
  cannot both stay quiet.
- **Use both** on the look's line puts the background and the sound into the
  member's personal room in one press. It is offered only while both halves
  are ready and neither is in the bin.
- **It is ready when the slower half is**, which is nearly always the Veo
  film.

## Soundscapes run two minutes

ElevenLabs is still asked for 30 seconds, so a soundscape still costs $0.06.
The worker then crossfades the clip into itself until it runs two minutes:
five 24-second copies, each joined over 6 seconds, exactly 120 seconds
(`seamlessLoopPlan` and `transcodeUpload` with `loop` in
`src/server/pomodoro/media-transcode.ts`). The file's end also runs into its
own start, so a player looping it hears no join either. Measured on a test
tone cut mid-wave: the biggest sample-to-sample step in the finished file was
under twice an ordinary one, where simply repeating the tone four times
jumped 8.6 times at each join. Before this, shuffle moved on every 30 seconds.

## The credit rule

**A member is never charged for a file they did not get.** That is the whole
point of the ledger, and it is the one thing with tests against a real database.

A credit is taken the moment the request is accepted, not when the file arrives.
Taking it up front is what stops twenty videos being queued while the first is
still rendering. The row is locked for the length of the transaction, so two
requests sent at the same moment cannot both read "one left" and both take it.

A failed attempt goes back in the queue once, because the usual cause is a
provider having a bad minute. When the attempts run out the request is marked
failed **and the credit is handed back in the same transaction**, so the ledger
can never show somebody charged for nothing. A failure that trying again cannot
fix — no provider key, no FFmpeg — skips the retry and refunds straight away.

A refund raises `refunded` rather than lowering `reserved`, so the ledger still
records that the attempt happened. `reserved - refunded` is what has been spent.

The monthly numbers come from the plan (`monthlyBackgrounds` and
`monthlySoundscapes` in the Pro perks), so a plan can move them without a code
change. A free plan has zero of each, which is what makes the panel say it is a
Pro perk.

## Bought credits

A Pro member who has used the month's can buy a pack: 5 backgrounds for $5 or
20 soundscapes for $3 (task 07, Tyler's prices of 10 Oct 2026; how buying
works is "Buying more" in [Pro perks](pro-perks.md)).

- **Bought credits never reset** and are spent only after the month's free
  ones are gone. The counter shows them apart: "3 of 5 left this month, 5
  bought left", or "None left this month, 5 bought left".
- **They live in their own ledger**, `pomodoro_pack_usage`, with the monthly
  ledger's rule: what is left is every paid pack's credits less `reserved -
  refunded`. Each request records which pot paid for it (`pot`, migration
  0146), so a failed generation refunds the pot it came from.
- **A refund in Stripe takes back what is still unspent.** A refunded pack
  stops counting, so 5 bought with 1 used leaves 0, never minus 1.
- **They need Pro to spend**, like the monthly ones. A member whose Pro lapses
  keeps the bought credits for when they come back.
- **Buy more** appears beside "You have used this month's AI generations"
  once both the month's and any bought ones are gone, while payments are
  switched on. The bell's "No AI backgrounds left this month." notice adds
  "Or buy 5 more on My uploads." and links to the generator.

## What happens after Generate

The request goes in `pomodoro_generations` and the `pomodoro-generations` worker
picks it up on the shell's fifteen-second loop, one per pass. One, because this
is the slowest thing the app does: a Veo render can take minutes, and the room
clock rides the same loop. Two people asking at once means the second waits.

The worker calls the provider, runs the result through the same FFmpeg step
uploads get (video to 720p without sound, audio loudness-normalised), then
stores it through the same path as an upload — the shell's media library, the R2
bucket, and a `pomodoro_media_uploads` row. From the picker's point of view
there is no difference between something a member made and something they
uploaded, so picking it, playing it and deleting it are all one code path.

A finished file is named after its prompt, cut to 80 characters at a word
break (`nameFromPrompt` in `src/lib/pomodoro/upload-labels.ts`), and can be
renamed, tagged and shared from its cog like any upload. Its card on My uploads
carries an AI mark. It used to be named after its stored file, with ".mp3" on
the end. See [My uploads](my-uploads.md).

Provider keys come from the shell's AI settings (Settings → AI), not from this
app's own environment, so an operator fills them in once and every AI feature
can see them.

## What it costs, and where an operator sees it

Every attempt that reaches a provider is one row on the shell's AI usage page
(Settings → AI, then AI usage), beside every other AI call, filed under
"pomodoro background" or "pomodoro soundscape" with the member and the model.
Tyler asked for this on 7 Oct 2026, because the Google bill was the only place
the spend showed.

- **A finished background is 8 seconds of `veo-3.1-lite-generate-preview`,
  $0.40.** Google's Gemini API price page lists Veo 3.1 Lite at $0.05 a second
  at 720p, checked on 7 Oct 2026.
- **A finished soundscape is 30 seconds of `eleven_text_to_sound_v2`, $0.06.**
  ElevenLabs' API price page lists sound effects at $0.12 a minute, checked on
  7 Oct 2026.
- **The prices live in the shell's price list**, `src/lib/ai/ai-models.ts`,
  added in custom-shell first and copied here. When a provider changes its
  price, that list is the one place to change, and the comment beside each
  line says the date it was checked.
- **The cost is booked the moment the provider hands the file back**, because
  that is when it charges. A file that then fails in FFmpeg or storage still
  shows as spent, and the member gets their credit back as before.
- **An attempt the provider refused or never finished is a failed row at $0**,
  with this app's own reason (`PROVIDER_TIMEOUT`, `PROVIDER_REQUEST_FAILED`),
  never the provider's words. An error that is not one of this app's codes
  is filed as `PROVIDER_FAILED`, because it can carry a piece of the
  provider's reply. A retry is a second row.
- **A missing key records nothing**, because nothing reached a provider.
- **The member's limit is still the monthly credits above.** The worker never
  checks the shell's dollar allowance before a render, so a render is never
  refused by it. The spend does count toward that allowance and its warnings
  if a plan ever sets `aiDollars`; Tyler chose that on 7 Oct 2026. No plan sets
  one today.
- **One gap:** a Veo render that times out on this side may still finish and
  be billed by Google. It shows as a failed row at $0, so the usage page can
  read slightly under the Google bill.

The recording is `src/server/pomodoro/generation-spend.ts`, called from the
worker, and the models and lengths both requests and the meter read are
`GENERATION_MODELS` in `src/lib/pomodoro/generation.ts`.

## Every request, for an admin

Flowfly → Library → AI generations lists every background and soundscape a member
asked for (admin task 06, 8 Oct 2026): a preview once the file exists, who
asked, the prompt, the provider and model, whether it worked (with the reason
it failed), and when.

- **The provider is the kind's, not the row's.** The table does not store
  which provider made a file. Every background is Google's Veo and every
  soundscape is ElevenLabs, from `GENERATION_MODELS`, so the page names the
  kind's current one. If a model ever changes, older rows will show the new
  name. The AI usage page has the model each attempt was billed for.
- **Delete removes the file and keeps the request.** The file goes through the
  shell's `deleteMediaAsAdmin`, and anything using it falls back the way a
  member's own delete does (see [Your own backgrounds and sounds](own-media-uploads.md)).
  The request stays on the page with its prompt and result, marked "File
  deleted", because the schema sets `media_id` to empty when the file goes.
- **A request with no file has nothing to delete.** Its row has no bin, and a
  ticked one is counted as kept.
- **The credit is not given back** and the member is not told.
- **One log row per press**, resource `generation_files`, naming the files.

## The bell

A finished background or soundscape says so in the bell, with the prompt
underneath, and leads to the page it was made on. One that gave up says the
credit is back. Both are written in the same transaction as the credit being
counted or refunded. The bell also warns once at one credit left and once at
none left, per month and kind, and the none-left notice names the day they come
back. See [Notifications](notifications.md).

## What Veo accepts

Every AI background failed until 10 Oct 2026, before Google made anything,
because the request asked Veo to allow adults in the film. Tried against the
live API that day:

- **Words alone take `personGeneration: "allow_all"`.** "allow_adult" and
  "dont_allow" are refused ("currently not supported").
- **A starting picture takes `"allow_adult"`.**
- **A refusal is written to the worker's log** with Google's own sentence
  ("veo refused the request 429 …"), so a used-up quota or a changed rule can
  be found. The member still reads only the plain sentence.
- **Veo needs a Google account with billing on.** Without it Google answers
  429, "You exceeded your current quota", for every background, and the
  member's credit is kept for a retry. Seen on Tyler's Gemini key on 10 Oct
  2026.

## What the provider is never allowed to do

The two adapters in `generation-providers.ts` are the only code in this app that
talks to an outside service, and both are written on the assumption the reply is
not to be trusted.

- **The download address must be Google's own.** Veo's reply has changed shape
  between versions, so the code walks the reply looking for a URI rather than
  reaching for a fixed path — and only accepts one on
  `generativelanguage.googleapis.com`. Google answers that address by sending
  the download on to its own storage (its guide downloads with `curl -L`),
  so exactly one hop is followed, only to a `googleapis.com` or
  `googleusercontent.com` address, and without the key. Any other hop, or a
  second one, fails the render.
- **A provider's own error text never reaches the member.** Those name models
  and quotas, which tells a member nothing and an attacker something. Every
  failure becomes one of a handful of plain sentences.
- **The member's prompt goes inside a frame**, so the result is usable as
  scenery: locked camera, no text, nobody talking at you.

## Where the code lives

- `src/lib/pomodoro/generation.ts` — the kinds, the suggested prompts and the
  wording, browser-safe.
- `src/server/pomodoro/generation.ts` — the ledger and the queue.
- `src/server/pomodoro/generation-providers.ts` — Veo and ElevenLabs, and
  the prompt frame with its style.
- `src/server/pomodoro/generation-pictures.ts` — the pictures a background
  may start from.
- `src/server/pomodoro/generation-worker.ts` — one job per tick, registered in
  `src/app/server-options.ts`.
- `src/server/pomodoro/generation-spend.ts` — the rows on the AI usage page.
- `src/lib/api/pomodoro/generation.ts` — two server functions, both guarded.
- `src/components/pomodoro/buy-button.tsx` — Buy more, shared with the space
  purchase.
- `src/components/pomodoro/media-generator-section.tsx` — the panel.

Tables `pomodoro_generation_usage` and `pomodoro_generations` are migration
0092. Migration 0145 adds a request's style, starting picture and look, and
0146 its pot and the bought-credit ledger.
