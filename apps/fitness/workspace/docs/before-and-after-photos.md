# Before and after photos

Photos is a view inside each program's dashboard
(`/programs/<id>?view=photos`), the Photos tab in the middle panel. Photos
belong to the person, not the program, so every program shows the same photo
days. It keeps dated front, side and back photos
with that day's bodyweight and tape measurements, and compares any two days.

## Privacy, which comes first

These are the most private thing in the app.

- **Only the owner sees them**, plus a coach the owner has accepted and
  switched photos on for. Nobody else, admins included.
- **A photo never gets a public address.** The browser only ever sees
  `/api/fitness/photos/<photo day>/<front|side|back>`, and that address checks
  who is asking on every request. Anyone else, signed out or not, gets the
  same "doesn't exist" answer an unknown address gets, and nothing caches it.
- **The storage key stays on the server.** Photos are stored in the app's
  bucket under `fitness-photos/<person>/<random id>`. The bucket's public
  address could serve a file to someone who knew its key, but no key is ever
  sent to a browser.
- **Uploads skip the media library.** The shell's picture picker saves into the
  public media library, so photo slots use their own upload button instead.
- **Photos are fetched, then drawn.** Each photo is downloaded with a normal
  request and drawn from memory (`private-photo.tsx`), not pointed at by an
  image tag. The local dev server answers 404 to an image tag aimed at an
  app's address, so a plain tag showed nothing locally; fetching works locally
  and live. Project draws its task pictures the same way.
- Files must be JPEG, PNG, WebP or HEIC and at most 15 MB, and one person can
  upload at most 60 in ten minutes. The type is read from the file's own first
  bytes, not from what the browser says it is, so a page renamed to `.jpg` is
  refused, and a photo is stored and served as the type it really is
  (`imageTypeOf` in `src/server/fitness/photos.ts`).

## Using it

- **Photo days** stand under their months, "October 2026 · 3", newest first, as
  the Board's cards. One with no photos is a single line with its date, its
  measurements and Add photos. A line on top says who can see the photos.
- **New photo day** drops from its button: the date, bodyweight, five tape
  measurements and a note. Only the date is needed. A date that already has one
  opens it, and doubles saved before 1 Jan 2027 stay.
- **Adding photos:** pick or drop up to three together, front, side and back, then
  drag to swap two. One that fails doesn't lose the others. A photo whose place
  was changed while it uploaded is refused, so no photo is deleted unseen.
- **On the right:** the date, each figure with its change since the day before it,
  the note, and the three photos. Each figure changes with a click.
- **A click on a photo** shows it large, with arrows through the same side of the
  other days.
- **Removing one photo** asks, because a single photo has no Bin. **Deleting a photo
  day** moves it to the program's Bin for 30 days, and its photos leave storage
  only when it goes for good (`the-bin.md`).
- **Search** finds a day by date or note.

## The small copies

Lists load a small copy of each photo, made with `sharp` and kept the right way up.
The large view loads the full one. A photo from before gets its small copy the first
time a list asks for it. Both go through the same private check.

## The photo day reminder and the measurements chart

- "Time for a photo day" arrives four weeks after the last photo day and opens New photo day (`reminders-and-calendar-feed.md`).
- The tape measurements of every photo day are drawn as a line on Progress (`measurements-and-target.md`). A coach sees it only with photos switched on for them.

## Compare

Select, tick two photo days, then Compare in "2 selected" (picks 18 and 75). It puts
`?compare=<a>,<b>` in the address, and the button then reads Stop comparing. The
comparison fills the middle panel. Two ways to look:

- **Side by side**: front, side and back, earlier day on the left.
- **Slider**: the later photo laid over the earlier one, showing only to the
  right of a divider. Drag it, or focus it and use the arrow keys (Shift for
  bigger steps), Home and End.

Under the photos, the bodyweight and measurement changes are written out in
words. A figure missing on either day is left out rather than guessed.

## Where it lives

- `src/components/fitness/photos/`
- `src/server/fitness/photos.ts`, `src/lib/api/fitness/photos.ts`
- `src/routes/api/fitness/photos.$sessionId.$slot.ts` serves one photo
- Table `fitness_photo_sessions`
