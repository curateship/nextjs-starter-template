import * as React from "react"
import { FilmIcon, GalleryHorizontalIcon, Loader2Icon, Trash2Icon } from "lucide-react"

import { ITEM_ICONS, itemMeasure } from "@/components/archive/item-card"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Hint } from "@/components/video-assets/hint"
import { CoverImage } from "@/components/viral/cover-image"
import {
  deleteArchiveItemForGood,
  deleteThingForGood,
  getArchiveErrorMessage,
  loadArchiveItems,
  loadBinnedThings,
  putBackThing,
  restoreArchiveItem,
  type ArchiveCard,
  type BinnedThing,
} from "@/lib/api/archive/items"
import { BIN_DAYS, binGoneWords } from "@/lib/archive/items"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * The Bin, a tab of the project's ⋮ on Content (Tyler, 27 Nov 2026: "The bin
 * should open up a modal instead", then "move bin into the tab here
 * instead"): the project's deleted videos, carousels and cards of their own,
 * newest first, each with Put back and Delete for good, which asks first.
 * A video's posting copies went in with it and come back with it, so they
 * have no row of their own (Tyler, 16 Dec 2026: "Bin for 30 days"). They go
 * for good 30 days after deleting anyway, and each row says how long it has
 * left. Read each time the tab opens.
 */
export function BinTab({ projectId, onChanged }: { projectId: string; /** Something left the Bin, either way. */ onChanged: () => void }) {
  const [rows, setRows] = React.useState<BinRow[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const [busyKey, setBusyKey] = React.useState<string | null>(null)
  const [forGood, setForGood] = React.useState<BinRow | null>(null)
  React.useEffect(() => {
    let cancelled = false
    Promise.all([loadArchiveItems({ projectId, sort: "newest", bin: true }), loadBinnedThings(projectId)]).then(
      ([answer, things]) => {
        if (cancelled) return
        const own: BinRow[] = answer.items
          .filter((item) => !item.owner)
          .map((item) => ({ key: item.id, item, name: item.title || "Untitled", pictureUrl: item.coverUrl, line: itemMeasure(item), at: item.deletedAt ?? "" }))
        const whole: BinRow[] = things.map((thing) => ({
          key: `${thing.kind}:${thing.id}`,
          thing,
          name: thing.name,
          pictureUrl: thing.pictureUrl,
          line: thing.kind === "carousel" ? "Carousel, with its exports and posts" : "Video, with its exports and posts",
          at: thing.deletedAt,
        }))
        setRows([...own, ...whole].sort((x, y) => y.at.localeCompare(x.at)))
        setError(null)
      },
      (failure: unknown) => {
        if (!cancelled) setError(getArchiveErrorMessage(failure))
      }
    )
    return () => {
      cancelled = true
    }
  }, [projectId, reloads])

  async function act(key: string, work: () => Promise<void>) {
    setBusyKey(key)
    dismissErrorToast()
    try {
      await work()
      setReloads((count) => count + 1)
    } catch (failure) {
      showErrorToast(getArchiveErrorMessage(failure))
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="grid gap-1 p-3">
      <p className="px-1 pb-1 text-xs text-muted-foreground">Gone for good {BIN_DAYS} days after deleting.</p>
      {error ? (
        <ErrorRow message={error} onRetry={() => setReloads((count) => count + 1)} />
      ) : !rows ? (
        <LoadingRow label="Opening the Bin" />
      ) : !rows.length ? (
        <p className="px-1 py-1.5 text-sm text-muted-foreground">The Bin is empty.</p>
      ) : (
        rows.map((row) => {
          const Icon = row.item ? ITEM_ICONS[row.item.kind] : row.thing?.kind === "carousel" ? GalleryHorizontalIcon : FilmIcon
          const gone = binGoneWords(row.at)
          return (
            <div key={row.key} className="flex min-h-11 min-w-0 items-center gap-2.5 px-1 py-1">
              <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
                <CoverImage src={row.pictureUrl} className="size-full object-cover" fallback={<Icon className="size-4 text-muted-foreground" />} />
              </span>
              <span className="grid min-w-0 flex-1 leading-tight">
                <span className="truncate text-sm">{row.name}</span>
                {/* Its days left are never cut: in a narrow menu what it is gives way first (Polish/18 Part 6). */}
                <span className="flex min-w-0 gap-1 text-xs text-muted-foreground">
                  <span className="truncate">{row.line}</span>
                  {gone ? <span className="shrink-0">· {gone}</span> : null}
                </span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busyKey !== null}
                onClick={() =>
                  void act(row.key, async () => {
                    if (row.thing) await putBackThing({ kind: row.thing.kind, id: row.thing.id })
                    else await restoreArchiveItem(row.key)
                    onChanged()
                  })
                }
              >
                {busyKey === row.key && !forGood ? <Loader2Icon className="animate-spin" /> : null}
                Put back
              </Button>
              <Hint label="Delete for good">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-destructive hover:text-destructive"
                    disabled={busyKey !== null}
                    aria-label={`Delete ${row.name} for good`}
                    onClick={() => setForGood(row)}
                  >
                    <Trash2Icon />
                  </Button>
              </Hint>
            </div>
          )
        })
      )}
      <QuestionDropdown
        open={forGood !== null}
        onOpenChange={(open) => (open ? null : setForGood(null))}
        title={`Delete ${forGood?.name ?? "it"} for good?`}
        description={
          forGood?.thing
            ? `The ${forGood.thing.kind}, its exports and their files go from storage now, and it can't be put back. Posts already made stay on their networks.`
            : "Its files go from storage now, and it can't be put back. Posts already made stay on their networks."
        }
        confirmLabel="Delete for good"
        loading={busyKey !== null}
        onConfirm={() => {
          const row = forGood
          if (!row) return
          void act(row.key, async () => {
            if (row.thing) await deleteThingForGood({ kind: row.thing.kind, id: row.thing.id })
            else await deleteArchiveItemForGood(row.key)
            onChanged()
            setForGood(null)
          })
        }}
      />
    </div>
  )
}

/** A row of the Bin: a card of its own (`item`), or a whole video or carousel (`thing`). */
type BinRow = { key: string; name: string; pictureUrl: string; line: string; at: string; item?: ArchiveCard; thing?: BinnedThing }
