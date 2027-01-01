import { withFixedBlock } from "@/lib/notes/fixed-block"
import type { NoteNode } from "@/lib/notes/note-blocks"

/**
 * The left pages (Tyler, 1 Jan 2027, fix F6): one for each program, and one
 * for the Programs dashboard, each person's own. Their "/" blocks keep no
 * values; each draws what the dashboard already knows. The editor and the
 * server clean a page with the same list, so a block missing here is dropped
 * on save.
 */

/** This week: the goal, the streak and the seven weekdays. */
export const WEEK_NODE = "noteFitnessWeek"
/** The person's own notes on the program. */
export const NOTES_NODE = "noteFitnessNotes"

export const PROGRAM_PAGE_BLOCK_TYPES = [WEEK_NODE, NOTES_NODE] as const

/**
 * A program's page nobody has written on: This week, the notes, and a line to
 * write on. A coach's own page on a client's program starts without the notes,
 * which are never theirs to read.
 */
export function defaultProgramPage({ notes = true }: { notes?: boolean } = {}): NoteNode {
  return {
    type: "doc",
    content: [{ type: WEEK_NODE }, ...(notes ? [{ type: NOTES_NODE }] : []), { type: "paragraph" }],
  }
}

/**
 * The Programs dashboard's Dashboards block: Overview, Programs, Exercises and
 * a coach's Clients. Fixed: never offered in the "/" list, and put back at the
 * top of a page saved without it.
 */
export const PROGRAMS_SECTIONS_NODE = "noteProgramsSections"

export const PROGRAMS_PAGE_BLOCK_TYPES = [PROGRAMS_SECTIONS_NODE] as const

export function defaultProgramsPage(): NoteNode {
  return { type: "doc", content: [{ type: PROGRAMS_SECTIONS_NODE }, { type: "paragraph" }] }
}

export function withProgramsSectionsBlock(body: NoteNode): NoteNode {
  return withFixedBlock(body, PROGRAMS_SECTIONS_NODE)
}
