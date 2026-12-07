import * as React from "react"
import { isStringList, keptKey, readKept, useKeptOwner, writeKept } from "@/lib/content-app/kept-in-browser"

import {
  ThumbnailsContext,
  type AiTries,
  type BoardDesign,
  type ThumbnailVideo,
  type ThumbnailsValue,
} from "@/components/video-thumbnails/thumbnail-store"
import {
  getThumbnailErrorMessage,
  listThumbnails,
  newThumbnail,
  redrawMainThumbnail,
  saveThumbnailDesign,
  setThumbnailFor,
  type ThumbnailRow,
  type ThumbnailTemplateRow,
} from "@/lib/api/video/thumbnails"
import { listVideos } from "@/lib/api/video/project-videos"
import { useProjectGuest } from "@/components/video-editor/project-guest"
import type { ImageModelId } from "@/lib/video/asset-factories"
import { PICTURE_EDIT_MODEL } from "@/lib/video/picture-edits"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { useRememberedChoice } from "@/lib/remembered-choice"

/** Where this browser keeps "How many to make". */
const TRIES_STORAGE_KEY = "video-thumbnail-tries"
// One list for the life of the page: the remembered-choice hook reads it
// again whenever it changes, and a list made afresh on every draw changed
// every time and looped the editor forever.
const TRIES_CHOICES = ["1", "2", "4"] as const

/** A board edit saves this long after the last one, as Settings do. */
const SAVE_AFTER_MS = 700
/** A main thumbnail's library picture is drawn again this long after the last edit. */
const REDRAW_MAIN_AFTER_MS = 2_000

/**
 * The Thumbnail editor's state for one project (thumbnails.md): its
 * thumbnails, its videos for "For video", and the one open on the board.
 * `startId` is the thumbnail the address names, and `startVideoId` the video
 * the editor was opened for, from the video editor's player bar or a video's
 * right panel on Content, which a new thumbnail is for while none is open. `startFrame` is the moment and
 * shape the video editor's player bar sent: a new thumbnail for that video is
 * made from it on arrival, and `onStartFrameUsed` is told once it has been.
 */
export function ThumbnailsProvider({
  projectId,
  startId,
  startVideoId,
  startFrame,
  onStartFrameUsed,
  onOpenChange,
  children,
}: {
  projectId: string
  startId?: string
  startVideoId?: string
  startFrame?: { ms: number; shape: "wide" | "tall" }
  onStartFrameUsed?: () => void
  /** Told which thumbnail is open, so the address keeps it. */
  onOpenChange?: (id: string | null) => void
  children: React.ReactNode
}) {
  // A guest sent from Project sees only the thumbnails of the video they came from (thumbnails.md, Part 7).
  const guestVideo = useProjectGuest() !== null ? (startVideoId ?? null) : undefined
  const [videos, setVideos] = React.useState<ThumbnailVideo[] | null>(null)
  // The moment the video editor sent, kept with its video: This frame and a
  // new thumbnail take it, and any other video starts at its start.
  const [frameAt] = React.useState(() => ({ videoId: startVideoId ?? null, ms: startFrame?.ms ?? 0 }))
  const [list, setList] = React.useState<ThumbnailRow[] | null>(null)
  const [templates, setTemplates] = React.useState<ThumbnailTemplateRow[]>([])
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [openId, setOpenId] = React.useState<string | null>(startId ?? null)
  const [design, setDesign] = React.useState<BoardDesign | null>(null)
  const [selectedLayerIds, setSelectedLayerIds] = React.useState<string[]>([])
  const selectLayer = React.useCallback((id: string | null) => setSelectedLayerIds(id ? [id] : []), [])
  const toggleLayer = React.useCallback(
    (id: string) => setSelectedLayerIds((ids) => (ids.includes(id) ? ids.filter((one) => one !== id) : [...ids, id])),
    []
  )
  const selectedLayerId = selectedLayerIds.length === 1 ? selectedLayerIds[0] : null
  const [saving, setSaving] = React.useState<ThumbnailsValue["saving"]>("saved")
  const [busy, setBusy] = React.useState<string | null>(null)
  // Remembered in this browser between visits, starting on 4.
  const [triesChoice, setTriesChoice] = useRememberedChoice(TRIES_STORAGE_KEY, "4", TRIES_CHOICES)
  const tries = Number(triesChoice) as AiTries
  const setTries = React.useCallback((next: AiTries) => setTriesChoice(String(next) as "1" | "2" | "4"), [setTriesChoice])
  const [model, setModel] = React.useState<ImageModelId>(PICTURE_EDIT_MODEL)
  const [beforeAfter, setBeforeAfter] = React.useState<ThumbnailsValue["beforeAfter"]>(null)
  const [reads, setReads] = React.useState(0)

  // The newest design waiting to be saved, and the version it is based on.
  const pending = React.useRef<{ id: string; design: BoardDesign } | null>(null)
  const versionRef = React.useRef<Map<string, number>>(new Map())
  const saveTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const redrawTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const open = list?.find((row) => row.id === openId) ?? null

  // The layers picked come back with the thumbnail (coming-back.md, polish batch 2), once its row is read: a
  // layer deleted since is left out. Put back while drawing, the first time each thumbnail shows.
  const owner = useKeptOwner()
  const [pickedFor, setPickedFor] = React.useState<string | null>(null)
  if (open && open.id !== pickedFor) {
    setPickedFor(open.id)
    const kept = readKept(keptKey("thumbnail-pick", owner, open.id), isStringList) ?? []
    const onBoard = new Set(open.layers.map((layer) => layer.id))
    setSelectedLayerIds(kept.filter((id) => onBoard.has(id)))
  }
  React.useEffect(() => {
    if (pickedFor) writeKept(keptKey("thumbnail-pick", owner, pickedFor), selectedLayerIds)
  }, [owner, pickedFor, selectedLayerIds])
  const videoId = open ? open.video_id : (startVideoId ?? null)
  const video = videos?.find((one) => one.id === videoId) ?? null

  // Said once the list is read, so the address keeps the thumbnail it names while it loads.
  const listRead = list !== null
  React.useEffect(() => {
    if (listRead) onOpenChange?.(open?.id ?? null)
  }, [listRead, onOpenChange, open?.id])

  // The project's videos, for For video and the play bar; a guest's too, as they reach every video in it.
  React.useEffect(() => {
    let live = true
    listVideos({ projectId, sort: "edited" })
      .then((answer) => {
        if (live) setVideos(answer.videos.map((one) => ({ id: one.id, name: one.name, durationMs: one.duration_ms })))
      })
      .catch((error) => {
        if (!live) return
        setVideos([])
        showErrorToast(getThumbnailErrorMessage(error))
      })
    return () => {
      live = false
    }
  }, [projectId])

  const frameMs = frameAt.videoId === videoId ? frameAt.ms : 0

  // Loaded on arrival, and again when asked. Every run reads afresh: a run
  // that skipped would leave the answer of the one before it thrown away.
  React.useEffect(() => {
    let live = true
    listThumbnails(projectId)
      .then((answer) => {
        if (!live) return
        const rows = guestVideo === undefined ? answer.thumbnails : answer.thumbnails.filter((row) => row.video_id === guestVideo)
        for (const row of rows) versionRef.current.set(row.id, row.version)
        setList(rows)
        setTemplates(answer.templates)
        setLoadError(null)
        // The newest one is open on arrival, so the board is never empty when there is something to show.
        // Opened for a video, from its editor or its panel on Content, it is that video's newest, or none so the next one
        // made is for it.
        const firstOpen = startVideoId ? rows.find((row) => row.video_id === startVideoId) : rows[0]
        setOpenId((current) => (current && rows.some((row) => row.id === current) ? current : (firstOpen?.id ?? null)))
      })
      .catch((error) => {
        if (live) setLoadError(getThumbnailErrorMessage(error))
      })
    return () => {
      live = false
    }
  }, [guestVideo, projectId, reads, startVideoId])

  // The board shows the open row's design until it is edited.
  const shownDesign = React.useMemo(
    () => design ?? (open ? { layers: open.layers, backgroundColor: open.background_color } : null),
    [design, open]
  )

  // One save at a time: a second edit while a save is out waits for it, so
  // it goes with the new version number rather than losing a race to it.
  const savingNow = React.useRef<Promise<boolean> | null>(null)

  /** One save; false when it was refused and the edit is waiting again. */
  const saveOnce = React.useCallback(async (waiting: { id: string; design: BoardDesign }) => {
    try {
      const saved = await saveThumbnailDesign({
        thumbnailId: waiting.id,
        layers: waiting.design.layers,
        backgroundColor: waiting.design.backgroundColor,
        version: versionRef.current.get(waiting.id) ?? 1,
      })
      versionRef.current.set(saved.id, saved.version)
      setList((rows) => rows?.map((row) => (row.id === saved.id ? { ...saved, picture_url: row.picture_url } : row)) ?? rows)
      setSaving(pending.current ? "saving" : "saved")
      if (saved.is_main) {
        if (redrawTimer.current) clearTimeout(redrawTimer.current)
        redrawTimer.current = setTimeout(() => {
          redrawMainThumbnail(saved.id)
            .then((row) => setList((rows) => rows?.map((one) => (one.id === row.id ? { ...one, picture_url: row.picture_url } : one)) ?? rows))
            .catch((error) => showErrorToast(getThumbnailErrorMessage(error)))
        }, REDRAW_MAIN_AFTER_MS)
      }
      return true
    } catch (error) {
      setSaving("error")
      pending.current ??= waiting
      showErrorToast(getThumbnailErrorMessage(error))
      return false
    }
  }, [])

  const flush = React.useCallback(async (): Promise<void> => {
    if (savingNow.current) await savingNow.current
    // An edit made while a save was out goes in the next turn of the loop.
    while (pending.current && !savingNow.current) {
      const waiting = pending.current
      pending.current = null
      setSaving("saving")
      const going = saveOnce(waiting)
      savingNow.current = going
      const saved = await going
      savingNow.current = null
      if (!saved) return
    }
  }, [saveOnce])

  // A save still waiting goes out when another thumbnail is opened or the
  // editor closes.
  React.useEffect(() => () => void flush(), [flush, openId])

  const change = React.useCallback<ThumbnailsValue["change"]>(
    (next) => {
      if (!open) return
      setDesign((current) => {
        const base = current ?? { layers: open.layers, backgroundColor: open.background_color }
        const updated = next(base)
        pending.current = { id: open.id, design: updated }
        return updated
      })
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => void flush(), SAVE_AFTER_MS)
    },
    [open, flush]
  )

  const openThumbnail = React.useCallback((id: string) => {
    setOpenId(id)
    setDesign(null)
    setSelectedLayerIds([])
    setBeforeAfter(null)
  }, [])

  const addVersion = React.useCallback(
    (row: ThumbnailRow) => {
      versionRef.current.set(row.id, row.version)
      setList((rows) => [row, ...(rows ?? [])])
      openThumbnail(row.id)
    },
    [openThumbnail]
  )

  const replaceRow = React.useCallback((row: ThumbnailRow) => {
    versionRef.current.set(row.id, row.version)
    setList((rows) =>
      rows?.map((one) => {
        if (one.id === row.id) return row
        // Starring one takes the star off the other of its shape for the same video.
        if (row.is_main && one.shape === row.shape && one.video_id === row.video_id && one.is_main) {
          return { ...one, is_main: false, picture_url: null }
        }
        return one
      }) ?? rows
    )
  }, [])

  const removeRow = React.useCallback(
    (id: string) => {
      const left = list?.filter((row) => row.id !== id) ?? null
      setList(left)
      if (openId === id) {
        setOpenId(left?.[0]?.id ?? null)
        setDesign(null)
        setSelectedLayerIds([])
      }
    },
    [list, openId]
  )

  const run = React.useCallback<ThumbnailsValue["run"]>(
    async (label, work) => {
      setBusy(label)
      try {
        await flush()
        await work()
        dismissErrorToast()
      } catch (error) {
        // A video's spend limit is raised in the video editor's Project settings, so the toast says where.
        showErrorToast(getThumbnailErrorMessage(error))
      } finally {
        setBusy(null)
      }
    },
    [flush]
  )

  const create = React.useCallback<ThumbnailsValue["create"]>(
    ({ shape, templateId, blank }) =>
      run("Making a new thumbnail…", async () => {
        const row = await newThumbnail({
          projectId,
          videoId,
          shape,
          templateId,
          frameAtMs: blank || !videoId ? undefined : frameMs,
        })
        addVersion(row)
      }),
    [addVersion, frameMs, projectId, run, videoId]
  )

  // Sent from the player bar with a frame: one new thumbnail for the video from that frame, once the list is
  // read so it opens on top of it (Tyler, 5 Dec 2026: "Clicking on the icon should select that frame (in
  // high res) and redirect to the thumbnail editor"). The address drops the frame, so a reload makes no second one.
  const madeFromFrame = React.useRef(false)
  React.useEffect(() => {
    if (!startFrame || !startVideoId || !listRead || madeFromFrame.current) return
    madeFromFrame.current = true
    void create({ shape: startFrame.shape }).finally(() => onStartFrameUsed?.())
  }, [create, listRead, onStartFrameUsed, startFrame, startVideoId])

  const setVideoFor = React.useCallback<ThumbnailsValue["setVideoFor"]>(
    (next) =>
      run("Saving For video…", async () => {
        if (!open) return
        replaceRow(await setThumbnailFor(open.id, next))
      }),
    [open, replaceRow, run]
  )

  const value = React.useMemo<ThumbnailsValue>(
    () => ({
      projectId,
      videos,
      video,
      frameMs,
      setVideoFor,
      list,
      templates,
      loadError,
      open,
      design: shownDesign,
      selectedLayerId,
      selectedLayerIds,
      saving,
      busy,
      tries,
      model,
      beforeAfter,
      reload: () => setReads((count) => count + 1),
      openThumbnail,
      create,
      addVersion,
      replaceRow,
      removeRow,
      setTemplates,
      change,
      selectLayer,
      toggleLayer,
      setTries,
      setModel,
      setBeforeAfter,
      run,
    }),
    [
      projectId,
      videos,
      video,
      frameMs,
      setVideoFor,
      list,
      templates,
      loadError,
      open,
      shownDesign,
      selectedLayerId,
      selectedLayerIds,
      selectLayer,
      toggleLayer,
      saving,
      busy,
      tries,
      model,
      beforeAfter,
      setTries,
      openThumbnail,
      create,
      addVersion,
      replaceRow,
      removeRow,
      change,
      run,
    ]
  )

  return <ThumbnailsContext.Provider value={value}>{children}</ThumbnailsContext.Provider>
}
