import * as React from "react"

import type { ThumbnailRow, ThumbnailTemplateRow } from "@/lib/api/video/thumbnails"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { ImageModelId } from "@/lib/video/asset-factories"
import { deletePicked, LOCKED_KEPT_MESSAGE } from "@/lib/video/thumbnail-board-moves"
import type { ThumbnailLayer, ThumbnailShape } from "@/lib/video/thumbnails"

// The provider lives in thumbnail-provider.tsx: a file that exports a
// component may export only components, or fast refresh stops working.

/** How many versions each AI press makes (Tyler, 3 Nov 2026: 1, 2 or 4). */
export const AI_TRIES = [1, 2, 4] as const
export type AiTries = (typeof AI_TRIES)[number]

export type BoardDesign = {
  layers: ThumbnailLayer[]
  backgroundColor: string
}

/** One of the project's videos, for "For video" and the play bar. */
export type ThumbnailVideo = { id: string; name: string; durationMs: number }

/**
 * The Thumbnail editor's shared state (thumbnails.md): the project's
 * thumbnails and the site's templates, the one open on the board, the layer
 * picked on it, the video it is for and the play bar's moment in it, and
 * whatever AI press is running. The panel on the left, the board in the
 * middle and the panel on the right all read it.
 */
export type ThumbnailsValue = {
  /** The project the editor is open on, or the person's No project. */
  projectId: string
  /** The editor is on the person's No project, which can't keep a template to itself. */
  noProject: boolean
  /** The project's videos, newest first; null while they load. */
  videos: ThumbnailVideo[] | null
  /** The open thumbnail's video, or with none open the video the editor was opened for. */
  video: ThumbnailVideo | null
  /** The moment of that video the video editor's player bar sent (0 if none), which This frame takes. */
  frameMs: number
  /** "For video": the open thumbnail's video, or none. */
  setVideoFor: (videoId: string | null) => Promise<void>
  list: ThumbnailRow[] | null
  templates: ThumbnailTemplateRow[]
  loadError: string | null
  open: ThumbnailRow | null
  design: BoardDesign | null
  /** The picked layer, or null when none or several are picked. */
  selectedLayerId: string | null
  /** Every picked layer: one by a click, more by shift-click. */
  selectedLayerIds: string[]
  /** "error" is trying again by itself; "stopped" is a save that can't go through any more. */
  saving: "saved" | "saving" | "error" | "stopped"
  /** Words for the AI press under way, such as "Making 4 versions…". */
  busy: string | null
  tries: AiTries
  model: ImageModelId
  /** The picture a layer showed before an AI change, for the slider. */
  beforeAfter: { layerId: string; beforeUrl: string } | null
  reload: () => void
  /** Sends the edit a failed save left waiting, again (Polish/13 Part 23). */
  retrySave: () => void
  openThumbnail: (id: string) => void
  /** `pictureOnly`: the frame alone, with no starting words over it, as the player bar's button makes it. */
  create: (options: { shape: ThumbnailShape; templateId?: string; blank?: boolean; pictureOnly?: boolean }) => Promise<void>
  /** A version the AI or a copy made: listed first and opened. */
  addVersion: (row: ThumbnailRow) => void
  /** Puts a refreshed row in the list, such as after a star or a title. */
  replaceRow: (row: ThumbnailRow) => void
  removeRow: (id: string) => void
  setTemplates: (templates: ThumbnailTemplateRow[]) => void
  /**
   * Changes the open design; it saves itself 0.7 seconds later. Each change is
   * one undo step, and changes less than 0.6 seconds apart (a slider dragged,
   * words typed) are one step together. A `transient` change, a drag's every
   * move, is no step of its own: the drag is one, from `beginStep` to `endStep`.
   */
  change: (next: (design: BoardDesign) => BoardDesign, options?: { transient?: boolean }) => void
  /** A drag starts: the design as it is now is the step `endStep` records. */
  beginStep: () => void
  /** A drag ends; `moved` false records nothing. */
  endStep: (moved: boolean) => void
  /** Puts the board back as it was at `beginStep`, keeping no step. */
  cancelStep: () => void
  /** Undo and redo for the open thumbnail, up to 50 steps, emptied when another opens (Part 4). */
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  /** Picks this one layer alone, or none. */
  selectLayer: (id: string | null) => void
  /** Shift-click: adds the layer to the pick, or takes it off. */
  toggleLayer: (id: string) => void
  /** Picks exactly these layers, as a paste does with what it put down. */
  setSelectedLayers: (ids: string[]) => void
  setTries: (tries: AiTries) => void
  setModel: (model: ImageModelId) => void
  setBeforeAfter: (value: { layerId: string; beforeUrl: string } | null) => void
  /** Runs an AI press with its words shown, and reports a failure. */
  run: (label: string, work: () => Promise<void>) => Promise<void>
}

export const ThumbnailsContext = React.createContext<ThumbnailsValue | null>(null)

export function useThumbnails() {
  const value = React.useContext(ThumbnailsContext)
  if (!value) throw new Error("Thumbnail pieces must be used inside ThumbnailsProvider")
  return value
}

/** The picked layer of the open design, or null. */
export function useSelectedLayer() {
  const { design, selectedLayerId } = useThumbnails()
  return design?.layers.find((layer) => layer.id === selectedLayerId) ?? null
}

/**
 * Takes these picked layers off the board, keeping any locked one and saying
 * so: the Delete key and the right panel's Delete buttons work the same way.
 */
export function useDeletePicked() {
  const { design, change, selectLayer } = useThumbnails()
  const layers = design?.layers
  return React.useCallback(
    (ids: readonly string[]) => {
      const { kept } = deletePicked(layers ?? [], ids)
      if (kept < ids.length) {
        change((current) => ({ ...current, layers: deletePicked(current.layers, ids).layers }))
        selectLayer(null)
      }
      if (kept) showErrorToast(LOCKED_KEPT_MESSAGE)
    },
    [change, layers, selectLayer]
  )
}
