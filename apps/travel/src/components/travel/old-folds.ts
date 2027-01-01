/** Where Travel's notes kept their folded sections until 1 Jan 2027. */
const OLD_KEY = "travel-note-folds"
/** Where the shell's Fold section keeps them (`shared/notes/note-folds.ts`). */
const KEY = "page-note-folds"

const kept = (key: string) => {
  const ids: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]")
  return Array.isArray(ids) ? ids : []
}

/** Moves the sections this reader had folded to the shell's list, once, so they stay folded. */
export function moveOldFolds() {
  try {
    if (window.localStorage.getItem(OLD_KEY) === null) return
    window.localStorage.setItem(KEY, JSON.stringify([...new Set([...kept(OLD_KEY), ...kept(KEY)])]))
    window.localStorage.removeItem(OLD_KEY)
  } catch {
    // A browser that won't store anything has nothing folded to move.
  }
}

// Before the first section is drawn, since the shell reads the list once.
if (typeof window !== "undefined") moveOldFolds()
