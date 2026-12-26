import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { SAVE_RETRY_AFTER_MS } from "@/components/content-app/use-save-retry"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import { keepRefusedTimeline, saveVideoTimeline } from "@/lib/api/video/project-videos"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { PlaybackClock } from "@/lib/video/playback-clock"
import { savedReview } from "@/lib/video/review-marks"
import { PROJECT_NOT_FOUND_MESSAGE } from "@/lib/video/projects"
import { VIDEO_NOT_FOUND_MESSAGE } from "@/lib/video/project-videos"
import {
  PROJECT_CONFLICT_MESSAGE,
  type ProjectTimeline,
} from "@/lib/video/timeline-schema"
import {
  createEditorStore,
  createInitialEditorState,
  EditorContext,
  timelineOf,
  useEditorStoreSelector,
} from "@/components/video-editor/editor-store"
import { GUEST_ENDED_MESSAGE, useProjectGuest } from "@/components/video-editor/project-guest"

// How long after the last edit the timeline is saved.
const AUTOSAVE_DEBOUNCE_MS = 1500

/** One way of writing a timeline out, so two of them can be compared. */
function serializeTimeline(timeline: ProjectTimeline) {
  return JSON.stringify({
    tracks: timeline.tracks,
    aspect: timeline.aspect,
    progressBar: timeline.progressBar,
    subtitles: timeline.subtitles,
    frameRate: timeline.frameRate,
    review: timeline.review,
    adBreakMinutes: timeline.adBreakMinutes,
    endScreenBackdrop: timeline.endScreenBackdrop,
  })
}

const CONFLICT_NOTICE =
  "Another window saved this video first, so this one stopped saving."

function showReadOnlyNotice() {
  showErrorToast("This window is read-only, so that change was not made.", {
    label: "Reload to edit",
    onClick: () => window.location.reload(),
  })
}

/** The video the editor opens on, in its project. */
export type EditorDocument = {
  /** The video's id. */
  id: string
  projectId: string
  name: string
  version: number
  timeline: ProjectTimeline
}

/**
 * Holds everything the editor needs for one video: the state store, the
 * playback clock, and the auto-save loop.
 *
 * Saving has two rules worth knowing. Saves run one at a time, because two in
 * flight together would each carry the same version and the editor would clash
 * with itself. And once the server says the video changed somewhere else,
 * saving stops for good. The window locks, what it has on screen is kept as a
 * new video beside the original in the same project, and a reload picks up the other window's
 * version. A retry could never win, and a reload alone would throw the work
 * away.
 */
export function EditorProvider({
  document,
  children,
}: {
  document: EditorDocument
  children: React.ReactNode
}) {
  const navigate = useNavigate()
  const guest = useProjectGuest() !== null
  // What a refused edit repeats back. Set once the window locks, and replaced
  // as keeping the copy moves on, so it always says where the work is now.
  const lockNoticeRef = React.useRef<(() => void) | null>(null)
  const [store] = React.useState(() =>
    createEditorStore(
      createInitialEditorState(document.timeline),
      document.name,
      () => (lockNoticeRef.current ?? showReadOnlyNotice)()
    )
  )

  /**
   * Keeps what this window has as a new video, and says where it went. A
   * failure keeps the work on screen and offers to try again, because the
   * window is locked and nothing else will save it.
   */
  const keepRefusedWork = React.useCallback(async () => {
    const say = (notice: () => void) => {
      lockNoticeRef.current = notice
      notice()
    }
    // A guest sent from Project couldn't open a copy, so none is made: the
    // reload brings in the newer version.
    if (guest) {
      say(() =>
        showErrorToast(`${CONFLICT_NOTICE} Reload to carry on from the newer version.`, {
          label: "Reload",
          onClick: () => window.location.reload(),
        })
      )
      return
    }
    say(() => showErrorToast(`${CONFLICT_NOTICE} Keeping your work here as a new video.`))
    try {
      const copy = await keepRefusedTimeline(document.id, timelineOf(store))
      say(() =>
        showErrorToast(
          `${CONFLICT_NOTICE} Your work here is kept as "${copy.name}".`,
          {
            label: "Open it",
            onClick: () =>
              void navigate({
                to: "/admin/video-editor/$projectId",
                params: { projectId: copy.project_id },
                search: { video: copy.id },
              }),
          }
        )
      )
    } catch (error) {
      say(() =>
        showErrorToast(
          `${CONFLICT_NOTICE} Keeping your work here as a new video failed: ${getProjectErrorMessage(error)}`,
          { label: "Try again", onClick: () => void keepRefusedWork() }
        )
      )
    }
  }, [document.id, guest, navigate, store])
  const tracks = useEditorStoreSelector(
    store,
    (snapshot) => snapshot.state.tracks
  )
  const aspect = useEditorStoreSelector(
    store,
    (snapshot) => snapshot.state.aspect
  )
  const progressBar = useEditorStoreSelector(
    store,
    (snapshot) => snapshot.state.progressBar
  )
  const subtitles = useEditorStoreSelector(
    store,
    (snapshot) => snapshot.state.subtitles
  )
  const frameRate = useEditorStoreSelector(
    store,
    (snapshot) => snapshot.state.frameRate
  )
  // The Review list's marks and kept finds (review-marks.ts) save with the timeline.
  const marks = useEditorStoreSelector(store, (snapshot) => snapshot.state.marks)
  const reviewKept = useEditorStoreSelector(store, (snapshot) => snapshot.state.reviewKept)
  const reviewChoices = useEditorStoreSelector(store, (snapshot) => snapshot.state.reviewChoices)
  const adBreakMinutes = useEditorStoreSelector(store, (snapshot) => snapshot.state.adBreakMinutes)
  const endScreenBackdrop = useEditorStoreSelector(store, (snapshot) => snapshot.state.endScreenBackdrop)
  // The version this editor's saves are built on. It moves forward with every
  // accepted save; a refusal means somebody else wrote first.
  const versionRef = React.useRef(document.version)
  // `saveNow`, for the error toast's Try again and the retry timer, which are made before it is.
  const saveNowRef = React.useRef<() => Promise<void>>(async () => undefined)
  const retryTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const retriesRef = React.useRef(0)
  const saveQueueRef = React.useRef<Promise<unknown>>(Promise.resolve())
  const saveTimeline = React.useCallback(
    (snapshot: ProjectTimeline) => {
      const run = saveQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          try {
            const saved = await saveVideoTimeline(
              document.id,
              snapshot,
              versionRef.current
            )
            versionRef.current = saved.version
          } catch (error) {
            if (
              error instanceof Error &&
              error.message === PROJECT_CONFLICT_MESSAGE
            ) {
              // Only the first refusal keeps a copy. Later ones were already
              // in the queue behind it and carry nothing newer.
              if (store.getSnapshot().lock !== "conflict") {
                store.setLock("conflict")
                void keepRefusedWork()
              }
            } else if (
              guest &&
              error instanceof Error &&
              (error.message === PROJECT_NOT_FOUND_MESSAGE ||
                error.message === VIDEO_NOT_FOUND_MESSAGE ||
                error.message.includes("AUTH_REQUIRED"))
            ) {
              // The guest's 12 hours are up, or their sign-in is gone.
              store.setLock("read-only")
              showErrorToast(GUEST_ENDED_MESSAGE)
            } else {
              // It tries again by itself too (saveNow below); the button is for not waiting.
              showErrorToast(getProjectErrorMessage(error), {
                label: "Try again",
                onClick: () => void saveNowRef.current(),
              })
            }
            throw error
          }
        })
      saveQueueRef.current = run
      return run
    },
    [document.id, guest, keepRefusedWork, store]
  )

  // One clock per editor. It lives outside React so a frame tick never
  // re-renders the tree.
  const [clock] = React.useState(() => new PlaybackClock())
  // The latest edit not yet saved, cleared once it is. This is what lets the
  // unmount flush catch work made inside the debounce window.
  const pendingRef = React.useRef<ProjectTimeline | null>(null)
  /**
   * What is already stored, written out the same way the save is.
   *
   * Comparing against this rather than counting renders is what stops the
   * editor saving a video simply because somebody opened it — and it means an
   * edit undone back to where it started sends nothing either.
   */
  const lastSavedRef = React.useRef(serializeTimeline(document.timeline))

  const durationMs = useEditorStoreSelector(
    store,
    (snapshot) => snapshot.durationMs
  )
  const locked = useEditorStoreSelector(
    store,
    (snapshot) => snapshot.lock !== null
  )

  // Keep the clock inside the current length of the video.
  React.useEffect(() => {
    clock.setDuration(durationMs)
  }, [clock, durationMs])

  // Stop the frame loop if the editor closes mid-playback.
  React.useEffect(() => () => clock.pause(), [clock])

  /**
   * Send whatever is still waiting.
   *
   * This is the one way an edit reaches the server: the auto-save timer calls
   * it, and so does anything that needs the saved project to be up to date.
   * The AI tools are the second sort — they pull the sound off the file the
   * server knows about, so without this they work on the timeline as it was a
   * second and a half ago.
   */
  const saveNow = React.useCallback(async () => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current)
      retryTimerRef.current = null
    }
    const snapshot = pendingRef.current
    if (!snapshot || store.getSnapshot().lock) {
      // A save already on its way is waited for, so whoever asked reads the video with it in.
      await saveQueueRef.current.catch(() => undefined)
      return
    }
    pendingRef.current = null
    store.setSaveStatus("saving")
    try {
      await saveTimeline(snapshot)
      dismissErrorToast()
      lastSavedRef.current = serializeTimeline(snapshot)
      retriesRef.current = 0
      store.setSaveStatus("saved")
    } catch {
      store.setSaveStatus("error")
      // Stay flushable on the way out unless a later edit replaced it.
      pendingRef.current ??= snapshot
      // A failed save tries again by itself, sooner first and then once a
      // minute, unless the window locked (editor-keys.md, "A save that fails").
      if (store.getSnapshot().lock) return
      const wait = SAVE_RETRY_AFTER_MS[Math.min(retriesRef.current, SAVE_RETRY_AFTER_MS.length - 1)]
      retriesRef.current += 1
      retryTimerRef.current = setTimeout(() => void saveNowRef.current(), wait)
    }
  }, [saveTimeline, store])
  React.useEffect(() => {
    saveNowRef.current = saveNow
  }, [saveNow])

  // Back online, a save that failed goes at once instead of waiting its turn.
  React.useEffect(() => {
    function online() {
      if (store.getSnapshot().saveStatus === "error") void saveNowRef.current()
    }
    window.addEventListener("online", online)
    return () => {
      window.removeEventListener("online", online)
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
    }
  }, [store])

  // Auto-save: every edit re-arms the timer. What is sent is the whole
  // timeline, so a later save heals an earlier one that failed.
  React.useEffect(() => {
    const review = savedReview(marks, reviewKept, reviewChoices)
    const snapshot: ProjectTimeline = {
      tracks,
      aspect,
      ...(progressBar ? { progressBar } : {}),
      ...(subtitles.length ? { subtitles } : {}),
      ...(frameRate ? { frameRate } : {}),
      ...(review ? { review } : {}),
      ...(adBreakMinutes ? { adBreakMinutes } : {}),
      ...(endScreenBackdrop ? { endScreenBackdrop } : {}),
    }
    const serialized = serializeTimeline(snapshot)
    // Nothing has actually changed — opening a project is not an edit, and
    // neither is a change undone before it was sent: what waited is dropped,
    // or leaving would send the undone change and the tab would keep asking.
    if (serialized === lastSavedRef.current) {
      pendingRef.current = null
      // A failed save undone this way has nothing left to try again, so it
      // stops saying Not saved.
      if (store.getSnapshot().saveStatus === "error") {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
        retryTimerRef.current = null
        retriesRef.current = 0
        dismissErrorToast()
        store.setSaveStatus("saved")
      }
      return
    }
    pendingRef.current = snapshot

    // A locked window sends nothing. Its work is already in the kept copy.
    if (locked) return

    const timer = setTimeout(() => void saveNow(), AUTOSAVE_DEBOUNCE_MS)

    return () => clearTimeout(timer)
  }, [
    saveNow,
    store,
    tracks,
    aspect,
    progressBar,
    subtitles,
    frameRate,
    marks,
    reviewKept,
    reviewChoices,
    adBreakMinutes,
    endScreenBackdrop,
    locked,
  ])

  // Work still inside the debounce window when the editor closes — going back
  // to the list, say — is sent on the way out.
  React.useEffect(() => {
    return () => {
      const snapshot = pendingRef.current
      // Read the flag from the store rather than a dependency, so this only
      // ever runs on a real unmount.
      if (snapshot && !store.getSnapshot().lock) {
        void saveTimeline(snapshot).catch(() => undefined)
      }
    }
  }, [saveTimeline, store])

  // Closing the tab or reloading never runs the save above, so the browser
  // asks first while a change waits or a save is on its way (editor-keys.md,
  // "Leaving with a change unsaved"). A locked window sends nothing and keeps
  // its work elsewhere, so it never asks.
  React.useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      const { lock, saveStatus } = store.getSnapshot()
      if (lock) return
      if (pendingRef.current || saveStatus === "saving") event.preventDefault()
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [store])

  const value = React.useMemo(
    () => ({
      store,
      dispatch: store.dispatch,
      clock,
      projectId: document.projectId,
      videoId: document.id,
      saveNow,
      setVideoName: store.setVideoName,
    }),
    [store, clock, document.projectId, document.id, saveNow]
  )

  return (
    <EditorContext.Provider value={value}>{children}</EditorContext.Provider>
  )
}
