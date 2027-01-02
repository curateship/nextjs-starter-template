/**
 * One value being changed in a table, for whatever does the saving. A cell
 * knows what it is and whose, "Type of Harbour House", and the save, several
 * functions away, knows whether it worked.
 */
export type AskedChange = {
  /** "Type of Harbour House". */
  what: string
  /** Asks for the same change once more. */
  again: () => void
  /** The server has it. The list may still be on its way. */
  onSaved?: () => void
}

let asked: AskedChange | null = null

/**
 * Runs `ask` as this change. Only what `ask` calls before its first wait can
 * see it, so the one who does the saving takes it at the very start.
 */
export function askAs<T>(change: AskedChange, ask: () => T): T {
  const outer = asked
  asked = change
  try {
    return ask()
  } finally {
    asked = outer
  }
}

/** The change being asked for right now, if it is one value's. */
export const askedChange = () => asked
