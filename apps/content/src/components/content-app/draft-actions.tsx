import * as React from "react"
import { ArrowUpRightIcon, FilmIcon, ImagePlusIcon, LanguagesIcon, LayoutTemplateIcon, PencilIcon, Trash2Icon } from "lucide-react"

import type { ContentDraft } from "@/components/content-app/content-layout"
import { useTrimsStarted } from "@/components/content-app/draft-details/use-trim-to-used"
import { RenameView } from "@/components/content-app/rename-view"
import { archiveAction, archivedFilesActions, trimAction } from "@/components/content-app/video-file-actions"
import type { RecordAction } from "@/components/shared/record-footer"
import { deleteAction, duplicateAction, type RecordWork } from "@/components/shared/three-panel/record-actions"
import type { RecordsListState } from "@/components/shared/three-panel/records-list"
import { WordsToAvoidNote } from "@/components/video-editor/words-to-avoid-note"
import { binThings, getArchiveErrorMessage } from "@/lib/api/archive/items"
import { getArchivedErrorMessage, undoArchivedVideo } from "@/lib/api/video/archived-videos"
import {
  deleteCarousels,
  duplicateCarousel,
  getCarouselErrorMessage,
  loadCarouselDeleteSummary,
  makeVideoFromCarousel,
  markCarouselTemplate,
  renameCarousel,
} from "@/lib/api/video/carousels"
import { deleteProjectVideos, duplicateProjectVideo, loadVideoDeleteSummary, moveProjectVideos, renameProjectVideo } from "@/lib/api/video/project-videos"
import { getProjectErrorMessage } from "@/lib/api/video/projects"
import { duplicateThumbnailDraft, getThumbnailErrorMessage, removeThumbnails, renameThumbnailDraft } from "@/lib/api/video/thumbnails"
import { BIN_LABEL, describeDelete, goesToBin } from "@/lib/content-app/deleting"
import { plural } from "@/lib/format/plural"
import { useOpenRecord } from "@/lib/nav/list-search"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { CAROUSEL_NAME_MAX, CAROUSEL_VIDEO_SECONDS } from "@/lib/video/carousel-schema"
import { VIDEO_NAME_MAX } from "@/lib/video/project-videos"

/** What each kind is renamed and copied with, and how it says what went wrong. */
const KINDS = {
  video: { nameMax: VIDEO_NAME_MAX, rename: renameProjectVideo, duplicate: duplicateProjectVideo, describeError: getProjectErrorMessage },
  carousel: { nameMax: CAROUSEL_NAME_MAX, rename: renameCarousel, duplicate: duplicateCarousel, describeError: getCarouselErrorMessage },
  thumbnail: { nameMax: CAROUSEL_NAME_MAX, rename: renameThumbnailDraft, duplicate: duplicateThumbnailDraft, describeError: getThumbnailErrorMessage },
} as const

/** What is done to these together, such as uploads ticked beside the drafts, which always go to the Bin. */
type AlsoBinned = { ids: string[]; bin: () => Promise<unknown> }

/**
 * What can be done to a project's videos, carousels and thumbnails
 * (`workspace/docs/archive.md`, "Drafts"), the same from a row, a card's
 * right-click and the open one's footer:
 *
 * - **Every kind** has the same core (Tyler, 16 Dec 2026: "It should all have
 *   the same functions", then "Same core + extras"): Open in the editor,
 *   Rename and Duplicate, then what only that kind does, then Delete. A video
 *   adds Make a thumbnail, Another language, Trim to what's used and, once it
 *   is finished, Archived. A carousel adds Make a video and Offer as template,
 *   and has no Move to (Tyler, 27 Nov 2026: "Remove it").
 * - **An Archived video** (archived-videos.md) has no files left to open, copy
 *   or cut: Rename, Make a thumbnail, Undo while its day lasts, and Delete.
 * - **Delete:** a finished (Exported or Posted) video or carousel goes to the
 *   project's Bin with its posting copies, without asking (Tyler, 16 Dec 2026:
 *   "Bin for 30 days"). A Draft and a thumbnail ask first and say what goes.
 *
 * A copy opens in place of the one it was made from.
 */
export function useDraftActions({
  work,
  list,
  onOpen,
  onMakeThumbnail,
  onAnotherLanguage,
  bin = true,
}: {
  work: RecordWork
  list: RecordsListState
  /** Opens a draft in its editor. */
  onOpen: (draft: ContentDraft) => void
  /** A video's Make a thumbnail: the Thumbnail editor, for that video. */
  onMakeThumbnail: (draft: ContentDraft) => void
  /** A video's Another language: its editor's Translate panel. */
  onAnotherLanguage: (draft: ContentDraft) => void
  /** False where no page shows the Bin, as in No project: a finished one's Delete asks, then deletes it for good. */
  bin?: boolean
}) {
  const setOpen = useOpenRecord()
  const trims = useTrimsStarted()
  /** The one a click is being carried out on. */
  const [busyId, setBusyId] = React.useState<string | null>(null)
  /** A carousel being made into a video, for the line that says so while it works. */
  const [making, setMaking] = React.useState<string | null>(null)

  const act = (id: string, describeError: (error: unknown) => string, job: () => Promise<unknown>) => {
    if (busyId) return
    setBusyId(id)
    dismissErrorToast()
    void job()
      .catch((error: unknown) => showErrorToast(describeError(error)))
      .finally(() => setBusyId(null))
  }

  const isBinned = (draft: ContentDraft) => bin && goesToBin(draft)

  /** To the Bin, or gone for good. What storage would not let go stays. */
  const remove = async (drafts: readonly ContentDraft[], also?: AlsoBinned) => {
    const finished = drafts.filter(isBinned)
    const { videoIds, carouselIds, thumbnailIds } = idsByKind(drafts.filter((draft) => !isBinned(draft)))
    if (also?.ids.length) await also.bin()
    if (finished.length) await binThings(finished.map((draft) => ({ kind: draft.kind as "video" | "carousel", id: draft.id })))
    const failed = videoIds.length ? (await deleteProjectVideos(videoIds)).failed_ids : []
    if (carouselIds.length) await deleteCarousels(carouselIds)
    if (thumbnailIds.length) await removeThumbnails(thumbnailIds)
    const done = [...(also?.ids ?? []), ...drafts.map((draft) => draft.id)].filter((id) => !failed.includes(id))
    if (!done.length) throw new Error("A file of one of these videos would not come out of storage. Try deleting it again.")
    return { done, kept: failed }
  }

  /** Delete, for one draft or the ticked ones. Only what goes for good is asked about. */
  const deleteThese = (drafts: readonly ContentDraft[], also?: AlsoBinned): RecordAction => {
    const forGood = drafts.filter((draft) => !isBinned(draft))
    const toBin = drafts.length - forGood.length + (also?.ids.length ?? 0)
    const one = drafts.length === 1 && !also?.ids.length ? drafts[0]! : null
    if (!forGood.length) {
      return {
        tick: "delete",
        label: BIN_LABEL,
        icon: Trash2Icon,
        destructive: true,
        act: () => act(one?.id ?? "ticked", getArchiveErrorMessage, () => list.deleteMany(() => remove(drafts, also))),
      }
    }
    const { videoIds, carouselIds, thumbnailIds } = idsByKind(forGood)
    const describeError = one ? KINDS[one.kind].describeError : videoIds.length ? getProjectErrorMessage : carouselIds.length ? getCarouselErrorMessage : getThumbnailErrorMessage
    const count = `${forGood.length} ${plural(forGood.length, "draft")}`
    return deleteAction({
      label: one ? "Delete" : `Delete ${count}`,
      confirmLabel: one ? `Delete ${one.kind}` : "Delete drafts",
      title: one ? `Delete ${one.name}?` : `Delete ${count}?`,
      description: async () => {
        const [videos, carousels] = await Promise.all([
          videoIds.length ? loadVideoDeleteSummary(videoIds) : null,
          carouselIds.length ? loadCarouselDeleteSummary(carouselIds) : null,
        ])
        const goes = describeDelete({
          videos: videos?.videos,
          videoExports: videos?.exports,
          carousels: carousels?.carousels,
          carouselExports: carousels?.exports,
          thumbnails: thumbnailIds.length,
        })
        const binned = toBin ? ` The other ${toBin} ${plural(toBin, "goes", "go")} to the Bin for 30 days.` : ""
        return one ? goes : list.withElsewhere(goes + binned)
      },
      describeError,
      work: () => list.deleteMany(() => remove(drafts, also)),
    })
  }

  const archive = (ids: string[], after?: () => void) => async (job: () => Promise<unknown>) => {
    await work.many(ids, job)
    await work.readAgain(ids)
    after?.()
  }

  /** What only a video does. */
  const ofVideo = (draft: Extract<ContentDraft, { kind: "video" }>): RecordAction[] => [
    { tick: "thumbnail", label: "Make a thumbnail", short: "Thumbnail", icon: ImagePlusIcon, act: () => onMakeThumbnail(draft) },
    ...(draft.status === "archived"
      ? archivedFilesActions(draft.id, draft.archivedFiles, {
          busy: busyId === draft.id,
          undo: () => act(draft.id, getArchivedErrorMessage, () => work.work(draft.id, () => undoArchivedVideo(draft.id))),
          archive: archive([draft.id]),
        })
      : [
          { tick: "language", label: "Another language", short: "Language", icon: LanguagesIcon, act: () => onAnotherLanguage(draft) },
          trimAction(draft.id, { trimming: trims.has(draft.id), onStarted: () => trims.add(draft.id) }),
          ...(draft.status === "draft" ? [] : [archiveAction([draft.id], { archive: archive([draft.id]) })]),
        ]),
  ]

  /** What only a carousel does. */
  const ofCarousel = (draft: Extract<ContentDraft, { kind: "carousel" }>): RecordAction[] => [
    {
      tick: "make-video",
      label: "Make a video",
      icon: FilmIcon,
      busy: busyId === draft.id && making !== null,
      // The Export window's starting choices: each slide up for 3 seconds, cut from one to the next, no music.
      act: () => {
        if (busyId) return
        setMaking(draft.name)
        act(draft.id, getCarouselErrorMessage, () =>
          work
            .work(draft.id, () => makeVideoFromCarousel(draft.id, { secondsPerSlide: CAROUSEL_VIDEO_SECONDS.start, transition: "cut" }))
            .finally(() => setMaking(null))
        )
      },
    },
    {
      tick: "template",
      label: draft.isTemplate ? "Stop offering as template" : "Offer as template",
      short: "Template",
      icon: LayoutTemplateIcon,
      act: () => act(draft.id, getCarouselErrorMessage, () => work.work(draft.id, () => markCarouselTemplate(draft.id, !draft.isTemplate))),
    },
  ]

  /** `also` stands after Open in the editor: what only the open one's panel can offer, such as Export. */
  const actionsFor = (draft: ContentDraft, also: RecordAction[] = []): RecordAction[] => {
    const { describeError, duplicate } = KINDS[draft.kind]
    const archived = draft.status === "archived"
    const rename: RecordAction = {
      tick: "rename",
      label: "Rename",
      icon: PencilIcon,
      view: (dropdown) => (
        <RenameView
          name={draft.name}
          max={KINDS[draft.kind].nameMax}
          dropdown={dropdown}
          save={(name) => renameDraft(draft, name)}
          describeError={describeError}
          // A video's name says which of its words to avoid as it is typed.
          note={draft.kind === "video" ? (name) => <WordsToAvoidNote text={name} /> : undefined}
        />
      ),
    }
    return [
      ...(archived ? [] : [openInEditorAction(() => onOpen(draft))]),
      ...also,
      rename,
      ...(archived
        ? []
        : [
            duplicateAction(() =>
              act(draft.id, describeError, async () => {
                // Once the list has it, or its first row would open instead.
                setOpen(await work.work(draft.id, async () => (await duplicate(draft.id)).id))
              })
            ),
          ]),
      ...(draft.kind === "video" ? ofVideo(draft) : draft.kind === "carousel" ? ofCarousel(draft) : []),
      deleteThese([draft]),
    ]
  }

  const renameDraft = (draft: ContentDraft, name: string) => work.work(draft.id, async () => void (await KINDS[draft.kind].rename(draft.id, name)))

  return {
    actionsFor,
    deleteThese,
    /** The longest name its kind takes. */
    nameMax: (draft: ContentDraft) => KINDS[draft.kind].nameMax,
    /** Saves a new name typed in the open one's header. Says what went wrong, then throws, so the box stays open. */
    rename: async (draft: ContentDraft, name: string) => {
      try {
        await renameDraft(draft, name)
        dismissErrorToast()
      } catch (error) {
        showErrorToast(KINDS[draft.kind].describeError(error))
        throw error
      }
    },
    /**
     * Archived for the ticked videos, other kinds and the ones Archived already
     * passed over. None while only Drafts are ticked. A Draft ticked beside a
     * finished one is named in the question as staying. `after` runs once done.
     */
    archiveThese: (drafts: readonly ContentDraft[], after: () => void): RecordAction[] => {
      const videos = drafts.filter((draft) => draft.kind === "video" && draft.status !== "archived")
      const finished = videos.filter((draft) => draft.status !== "draft").length
      const ids = videos.map((draft) => draft.id)
      return finished ? [archiveAction(ids, { label: `Archived · ${finished} ${plural(finished, "video")}`, archive: archive(ids, after) })] : []
    },
    /** A video to another project, with its history, exports, thumbnails, language copies and posts. It leaves this list. */
    move: (draft: ContentDraft, projectId: string) =>
      act(draft.id, getProjectErrorMessage, () =>
        list.deleteMany(async () => {
          await moveProjectVideos([draft.id], projectId)
          return { done: [draft.id], kept: [] }
        })
      ),
    busyId,
    making,
  }
}

export type DraftActions = ReturnType<typeof useDraftActions>

/** Open in the editor, the same icon wherever it is offered (Polish/22 Part 48). */
export const openInEditorAction = (open: (() => void) | string): RecordAction => ({
  tick: "editor",
  label: "Open in the editor",
  short: "Open",
  icon: ArrowUpRightIcon,
  primary: true,
  ...(typeof open === "string" ? { href: open } : { act: open }),
})

/** The drafts' ids, kind by kind. */
function idsByKind(drafts: readonly ContentDraft[]) {
  const of = (kind: ContentDraft["kind"]) => drafts.filter((draft) => draft.kind === kind).map((draft) => draft.id)
  return { videoIds: of("video"), carouselIds: of("carousel"), thumbnailIds: of("thumbnail") }
}
