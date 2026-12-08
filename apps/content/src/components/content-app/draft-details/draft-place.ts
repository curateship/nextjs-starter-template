import * as React from "react"

/**
 * Where a draft's panel is drawn (`workspace/docs/draft-panel.md`): on a
 * project's Content tab, or in the draft's own editor with nothing picked.
 * The cards, their words and their order are the same in both; only the box
 * each card is drawn in differs, as the UI standard asks: `PanelCard` on a
 * dashboard's side panel, `InspectorCard` in an editor's options panel.
 */
/**
 * The editor panels a draft's cards open: a rail panel, or "subtitles" and
 * "description", which are the Tools panel open on that tool (tools-panel.md).
 */
export type DraftLinkedPanel = "exports" | "templates" | "subtitles" | "description"

export type DraftPlace = {
  where: "content" | "editor"
  /**
   * The box each card is drawn in, when it is not the place's usual one: the
   * Thumbnail editor's panel draws panel cards, as Content does.
   */
  card?: "panel" | "inspector"
  /** A guest sent from Project, who sees what the editor showed them before and no more. */
  guest: boolean
  /**
   * Opens one of the video editor's rail panels: in place in the editor, or
   * the editor on that panel from Content. Absent for a carousel, whose
   * exports go into the project's Content by themselves.
   */
  openPanel?: (panel: DraftLinkedPanel) => void
  /** Shows another video of the project: on the right on Content, in the editor in the editor. */
  showVideo: (videoId: string) => void
  /** Opens the Another language window, or the editor with it open. Absent for a guest, who has no AI tools. */
  anotherLanguage?: () => void
}

export const DraftPlaceContext = React.createContext<DraftPlace | null>(null)

export function useDraftPlace(): DraftPlace {
  const place = React.useContext(DraftPlaceContext)
  if (!place) throw new Error("A draft card is drawn inside DraftPlaceProvider")
  return place
}


/** How often a panel reads again while an export is being made, or a clip got ready. */
export const WAITING_RECHECK_MS = { exporting: 3_000, preparing: 10_000 } as const

/**
 * Reads the panel again after `ms` while something it shows is still on its
 * way, such as an export being made, so it says when that is done. Each new
 * read starts the wait again; nothing is read once it has arrived.
 */
export function useReadAgainWhile(waiting: boolean, ms: number, readAgain: () => void, latest: unknown) {
  React.useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(readAgain, ms)
    return () => clearTimeout(timer)
  }, [waiting, ms, readAgain, latest])
}
