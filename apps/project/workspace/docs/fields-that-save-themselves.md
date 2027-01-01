# Fields that save themselves

Most fields in Project have no Save button. Each shows the same small sign
beside its name: Saving…, then Saved, or Not saved in red when the server
refused. A refusal also shows the reason in the error toast, and the field
keeps what was typed. Nothing pops up on success (see
[No success toasts](no-success-toasts.md)).

## How a typed field saves

Since 1 Jan 2027 it is the shell's own saving:

- **Once the typing stops**, about 0.7 seconds after the last key, and at once
  when the field is left or its menu shuts.
- **One save at a time**, so an older one can never land after a newer one.
- **When the browser tab is hidden**, what is left is sent, since that is often
  a tab about to be closed.
- **Something that can't be saved** turns the field red with the reason under
  it. It stays as it was.
- **Escape throws away what was typed.** If it had already saved, the field
  goes back to what it held when it was opened.
- **The city** is the one that waits until it is left, because every save looks
  the city up.

A pick, a tick or a switch saves the moment it changes, and goes back if the
server refuses.

## Where it shows

Job title, check-in time, your hours, a habit's name, time and count, a
routine's reminder time, the journal's note and win, the check-in's notes, and
every typed row of a project's and a team's settings.

The sign sits beside the field and not in the page header, because most of
these fields are in a menu over the page.

## Where it lives

- **Typed fields:** `SavedField` and `useSavedText` in
  `src/components/project/settings-rows.tsx`, over the shell's
  `useFormAutoSave`. Tests in `settings-rows.test.tsx`.
- **Picks and switches:** `useSaveLine` in `src/lib/project/use-save-line.ts`.
- **The words on screen:** `SaveLine` in `src/components/project/save-line.tsx`.
