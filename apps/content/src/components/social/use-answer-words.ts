import * as React from "react"

type Words = {
  text: string
  /** What Write with AI last put in the box, to tell its words from typed ones. */
  written: string | null
  /** The typed words it wrote over, or null when there were none. */
  before: string | null
}

const EMPTY: Words = { text: "", written: null, before: null }

/**
 * The words in an answer box that Write with AI can write over, and the way
 * back to the typed ones (Polish/21 Part 2). `land` reads the box as the
 * draft arrives, so what was typed while the AI was writing is kept too, and
 * a second draft over an untouched first one still goes back to the typed
 * words. `clear` empties the box once the answer is sent.
 */
export function useAnswerWords() {
  const [words, setWords] = React.useState(EMPTY)
  return {
    text: words.text,
    canUndo: words.before !== null,
    setText: (text: string) => setWords((current) => ({ ...current, text })),
    land: (draft: string) =>
      setWords(({ text, written, before }) => ({
        text: draft,
        written: draft,
        before: text === written ? before : text.trim() ? text : null,
      })),
    undo: () => setWords(({ text, before }) => ({ ...EMPTY, text: before ?? text })),
    clear: () => setWords(EMPTY),
  }
}
