import * as React from "react"

import { loadProjectNotes, newProjectNote, type ProjectNote, type ProjectNotesList } from "@/lib/api/project/project-notes"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { noteTitle } from "@/lib/project/project-notes"

type Loaded = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; list: ProjectNotesList }

/**
 * A project's notes for its Notes dashboard (`project-notes-panel.tsx`),
 * loaded once by the page so the list, the open note and the Dashboards
 * block's count share them.
 */
export type ProjectNotesState = {
  loaded: Loaded
  busy: boolean
  /** The note made last, which opens with the cursor in it. */
  justMade: string | null
  /** Reads the notes again. Done once the new list shows. */
  reload: () => Promise<void>
  /** Makes a note and hands back its id, once the list holds it. */
  create: () => Promise<string | null>
  /** A note's words as they are now, with what was just saved in it. */
  bodyOf: (noteId: string) => string
  /** Keeps a saved note's words in the list, so its row reads them at once. */
  keep: (noteId: string, stored: string) => void
}

/** `enabled` false, for a "Just me" list, which has no notes, reads nothing. */
export function useProjectNotes(projectId: string, enabled = true): ProjectNotesState {
  const [loaded, setLoaded] = React.useState<Loaded>({ state: "loading" })
  const [justMade, setJustMade] = React.useState<string | null>(null)
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const notes = React.useRef<ProjectNote[]>([])
  // Only the reading asked for last is drawn.
  const asked = React.useRef(0)

  const reload = React.useCallback(() => {
    const turn = ++asked.current
    return loadProjectNotes(projectId).then(
      (list) => {
        if (turn !== asked.current) return
        notes.current = list.notes
        setLoaded({ state: "ready", list })
      },
      (error: unknown) => {
        if (turn === asked.current) setLoaded({ state: "error", message: getProjectErrorMessage(error) })
      }
    )
  }, [projectId])

  React.useEffect(() => {
    if (!enabled) return
    void reload()
    return () => {
      asked.current++
    }
  }, [enabled, reload])

  const keep = React.useCallback((noteId: string, stored: string) => {
    notes.current = notes.current.map((note) =>
      note.id === noteId ? { ...note, body: stored, title: noteTitle(stored), updatedAt: new Date().toISOString() } : note
    )
    setLoaded((was) => (was.state === "ready" ? { state: "ready", list: { ...was.list, notes: notes.current } } : was))
  }, [])
  const bodyOf = React.useCallback((noteId: string) => notes.current.find((note) => note.id === noteId)?.body ?? "", [])

  async function create() {
    let made: string | null = null
    await run(async () => {
      const { id } = await newProjectNote(projectId)
      await reload()
      made = id
    })
    if (made) setJustMade(made)
    return made
  }

  return { loaded, busy, justMade, reload, create, bodyOf, keep }
}
