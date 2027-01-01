import { withFixedBlock } from "@/lib/notes/fixed-block"
import type { NoteNode } from "@/lib/notes/note-blocks"

/**
 * The Copy trade dashboard's left page, one per admin, as the Bots
 * dashboard's is. The Dashboards block picks Overview, Traders or Copying and
 * can't be taken off. The Trader scanner is offered in the "/" list, and a
 * page nobody has written on starts with it.
 */
export const COPY_TRADE_SECTIONS_NODE = "noteCopyTradeSections"
export const TRADER_SCANNER_NODE = "noteTraderScanner"

/** Every app block a Copy trade page may hold. The editor and the server clean with the same list. */
export const COPY_TRADE_PAGE_BLOCK_TYPES = [COPY_TRADE_SECTIONS_NODE, TRADER_SCANNER_NODE] as const

export function defaultCopyTradePage(): NoteNode {
  return {
    type: "doc",
    content: [{ type: COPY_TRADE_SECTIONS_NODE }, { type: TRADER_SCANNER_NODE }, { type: "paragraph" }],
  }
}

/** The page with its one Dashboards block (`withFixedBlock`). */
export function withCopyTradeSections(body: NoteNode): NoteNode {
  return withFixedBlock(body, COPY_TRADE_SECTIONS_NODE)
}

/** What a refused save says, on the server and in the browser's toast alike. */
export const COPY_TRADE_PAGE_LOCKED = "This page is locked. Unlock the notes to change it."
export const COPY_TRADE_PAGE_TOO_LONG = "This page is too long to save."
