/**
 * Writing whose save was refused, held until it is in (Travel polish 8, part
 * 14). It is held here and not in the note, so closing the note doesn't lose
 * it, and opening it again shows these words over the older saved ones. A
 * reload still loses them.
 *
 * A held note is sent again when the signal returns, when its note is left and
 * with the next letter typed. Never on a timer, or a save the server keeps
 * refusing would repeat its message all day.
 *
 * A note goes by the ids of what holds it, such as "<trip> <activity>", so
 * deleting either one drops it.
 *
 * What one person wrote is never shown to the next one on the same tab or saved
 * into their account. The site loads again for somebody else (`tab-person.ts`),
 * and `openHeldNotes` drops anybody else's words as well.
 */
type Save = (words: string) => Promise<unknown>

const held = new Map<string, { words: string; save: Save; sending: boolean }>()
/** Who wrote what is held, and whether one of Travel's pages is open. With none, nobody can say who is signed in. */
let writer: string | null = null
let open = false

/**
 * One of Travel's pages opened, for this person: anybody else's words are dropped, and their own are sent once more.
 * Answers what to call as the page closes.
 */
export function openHeldNotes(userId: string) {
  if (writer !== userId) held.clear()
  writer = userId
  open = true
  retryAll()
  return () => {
    open = false
  }
}

/** The words to show in place of the saved ones: refused, or still on their way. */
export function heldNote(name: string) {
  return held.get(name)?.words
}

/** Saves a note's words, and holds them if `save` answers false or throws. Newer words take the place of held ones. */
export function saveNoteWords(name: string, words: string, save: Save) {
  held.set(name, { words, save, sending: held.get(name)?.sending ?? false })
  return send(name)
}

/** The note is open again, so what is held for it goes through this save, which knows the note as it is now. */
export function takeOverNote(name: string, save: Save) {
  const note = held.get(name)
  if (note) note.save = save
}

/** The note was left: what was refused goes once more. With no signal it waits for that instead. */
export function retryNote(name: string) {
  if (navigator.onLine) void send(name)
}

/** Drops what is held for anything deleted. */
export function dropHeldNotes(ids: readonly string[]) {
  for (const name of [...held.keys()]) if (name.split(" ").some((id) => ids.includes(id))) held.delete(name)
}

const retryAll = () => {
  if (!open || !navigator.onLine) return
  for (const name of [...held.keys()]) void send(name)
}

/** One save at a time per note, so an older one can never land after a newer one. */
async function send(name: string): Promise<void> {
  const note = held.get(name)
  if (!note || note.sending) return
  note.sending = true
  let refused = true
  try {
    refused = (await note.save(note.words)) === false
  } catch {
    // Every save says for itself what went wrong.
  }
  const now = held.get(name)
  // Deleted while it was on its way.
  if (!now) return
  now.sending = false
  // Typed in since, so the newer words go now, whatever became of these.
  if (now !== note) return send(name)
  if (!refused) held.delete(name)
  // Adding the same listener twice adds it once.
  else window.addEventListener("online", retryAll)
}
