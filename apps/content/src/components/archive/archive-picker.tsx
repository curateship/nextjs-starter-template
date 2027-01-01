import * as React from "react"
import { FolderOpenIcon, FilmIcon, GalleryHorizontalIcon, ImageIcon, Loader2Icon } from "lucide-react"

import { FormDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { getArchiveErrorMessage, loadArchiveItem, type ArchiveCard, type ArchiveItemView } from "@/lib/api/archive/items"
import { loadArchivePicks } from "@/lib/api/archive/posting"
import { fitWarnings } from "@/lib/archive/fit"
import { NETWORK_NAMES } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { archiveItemStatus, CONTENT_STATUS_LABELS } from "@/lib/video/project-videos"

export type PickNetwork = "instagram" | "tiktok" | "linkedin" | "x" | "threads" | "youtube"

/** What a post writer gets back from the Archive. */
export type ArchivePick = {
  item: ArchiveItemView
  /** The file to post: the video or image, or a carousel's first slide. */
  mediaUrl: string
  /** A carousel's slides in order, for a post of several images (part 40). */
  mediaUrls: string[]
  /** The item's caption for this network, from Write captions, or "". */
  caption: string
  /** Shape, length and size warnings for this network (parts 37 and 38). */
  warnings: string[]
}

const KIND_ICONS = { video: FilmIcon, carousel: GalleryHorizontalIcon, picture: ImageIcon }

/**
 * From the project, beside a post writer's file picker (part 34): the
 * project's finished videos, carousels and images this network can post,
 * each video once per shape, with the drafts ticked for it in
 * Video's send window first and marked (part 35). Picking one hands back its
 * file, its caption for this network and any warnings.
 */
export function ArchivePickButton({
  projectId,
  network,
  onPick,
  label = "From the project",
  images = false,
}: {
  projectId: string
  network: PickNetwork
  onPick: (pick: ArchivePick) => void
  label?: string
  /** Images alone, for a YouTube thumbnail. */
  images?: boolean
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="h-auto min-h-7 max-w-full whitespace-normal" onClick={() => setOpen(true)}>
        <FolderOpenIcon className="size-4" />
        {label}
      </Button>
      {open ? <ArchivePicker projectId={projectId} network={network} images={images} onClose={() => setOpen(false)} onPick={onPick} /> : null}
    </>
  )
}

function ArchivePicker({
  projectId,
  network,
  images,
  onClose,
  onPick,
}: {
  projectId: string
  network: PickNetwork
  images: boolean
  onClose: () => void
  onPick: (pick: ArchivePick) => void
}) {
  const [answer, setAnswer] = React.useState<{ items: ArchiveCard[]; draftIds: string[] } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const [opening, setOpening] = React.useState<string | null>(null)

  React.useEffect(() => {
    let cancelled = false
    loadArchivePicks(projectId, network, images).then(
      (loaded) => {
        if (!cancelled) setAnswer(loaded)
      },
      (failure: unknown) => {
        if (!cancelled) setError(getArchiveErrorMessage(failure))
      }
    )
    return () => {
      cancelled = true
    }
  }, [network, images, projectId, reloads])

  async function pick(card: ArchiveCard) {
    setOpening(card.id)
    try {
      const item = await loadArchiveItem(card.id)
      const mediaUrls = item.kind === "carousel" ? item.slideFiles.map((slide) => slide.url) : [item.fileUrl]
      onPick({
        item,
        mediaUrl: mediaUrls[0] ?? "",
        mediaUrls,
        caption:
          network === "instagram" || network === "tiktok" || network === "threads" || network === "youtube" ? (item.captions[network] ?? item.caption) : item.caption,
        warnings: fitWarnings(network, item),
      })
      onClose()
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    } finally {
      setOpening(null)
    }
  }

  const drafts = new Set(answer?.draftIds ?? [])
  return (
    <FormDropdown
      open
      title="From the project"
      tip={
        images
          ? "Images from this project, for the video's thumbnail."
          : network === "x"
            ? "Images from this project. X takes images only."
            : network === "youtube"
              ? "Finished videos from this project, for YouTube."
              : `Finished videos, carousels and images from this project, for ${NETWORK_NAMES[network]}.`
      }
      width={WIDE_DROPDOWN}
      onClose={onClose}
    >
      {error ? (
        <ErrorRow message={error} onRetry={() => setReloads((count) => count + 1)} />
      ) : !answer ? (
        <LoadingRow label="Opening the project" />
      ) : !answer.items.length ? (
        <p className="text-sm text-muted-foreground">Nothing finished in this project can go on {NETWORK_NAMES[network]} yet.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3">
          {answer.items.map((card) => {
            const Icon = KIND_ICONS[card.kind]
            return (
              <button
                key={card.id}
                type="button"
                disabled={opening !== null}
                onClick={() => void pick(card)}
                className={cn("grid gap-1 rounded-md p-1 text-left hover:bg-accent", drafts.has(card.id) && "bg-accent/60")}
              >
                <span className="relative flex aspect-square items-center justify-center overflow-hidden rounded bg-muted">
                  {card.coverUrl ? <img src={card.coverUrl} alt="" className="size-full object-cover" loading="lazy" /> : <Icon className="size-5 text-muted-foreground" />}
                  {opening === card.id ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-background/70">
                      <Loader2Icon className="size-4 animate-spin" />
                    </span>
                  ) : null}
                </span>
                <span className="truncate text-sm">{card.title || "Untitled"}</span>
                <span className="truncate text-xs text-muted-foreground">{drafts.has(card.id) ? "Draft for here" : CONTENT_STATUS_LABELS[archiveItemStatus(card)]}</span>
              </button>
            )
          })}
        </div>
      )}
    </FormDropdown>
  )
}
