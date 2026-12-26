import * as React from "react"
import { closestCenter, DndContext, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { GripVerticalIcon, Loader2Icon, XIcon } from "lucide-react"

import { useNavSensors, useSortableRow } from "@/components/settings/nav-editor-shared"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Hint } from "@/components/video-assets/hint"
import { CountStepper } from "@/components/video-editor/count-stepper"
import { letGoOfMouseFocus } from "@/components/video-editor/editor-keys"
import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { OUTLINED_CARD_X, OutlinedCard } from "@/components/video-editor/tool-panel-frame"
import type { ShelfAd } from "@/lib/api/video/ads"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { adLoad, adsOf, formatAdClock, removeAllAds, reorderAds } from "@/lib/video/ads"
import { editorId, formatClock } from "@/lib/video/timeline-utils"

type PlacedAd = ReturnType<typeof adsOf>[number]["clip"]

/**
 * "This video" in the Ads tool (`workspace/docs/ads.md`), from Tyler's
 * picture of 26 Dec 2026: how many ads Place ads puts in, where the video's
 * ads are, each one with × to take it off, and what they add up to.
 */
export function AdsInVideoCard({
  shelf,
  limitPercent,
  suggested,
  count,
  onCount,
  onStep,
  swapping,
  onSwap,
}: {
  shelf: ShelfAd[]
  limitPercent: number
  suggested: number
  /** The number in the stepper, as typed. */
  count: string
  onCount: (value: string) => void
  onStep: (by: 1 | -1) => void
  swapping: boolean
  /** Every ad from the first shelf ad becomes the second. */
  onSwap: (fromShelfId: string, to: ShelfAd) => void
}) {
  const { store, dispatch } = useEditorRuntime()
  const tracks = useEditorSelector((state) => state.tracks)
  const ads = React.useMemo(() => adsOf(tracks).map(({ clip }) => clip), [tracks])
  const load = adLoad(tracks, limitPercent)

  return (
    <OutlinedCard
      title="This video"
      description={`Settings suggests ${suggested}`}
      side={
        // How many ads the video gets is about the video, not one ad (Tyler, 4 Nov 2026).
        <Hint label="How many ads Place ads puts in">
          <div>
            <CountStepper
              id="ads-count"
              label="Ads in this video"
              value={count}
              unit={count === "1" ? "ad" : "ads"}
              fewer="One ad fewer"
              more="One ad more"
              onChange={onCount}
              onStep={onStep}
            />
          </div>
        </Hint>
      }
    >
      {ads.length ? (
        <>
          <div className={cn("grid gap-3 border-b py-3", OUTLINED_CARD_X)}>
            <AdsBar ads={ads} videoMs={load.videoMs} />
            {load.tooMany ? (
              // The red is mixed towards the text colour, so the words are easy to read on their light red.
              <p className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-[color-mix(in_oklab,var(--destructive)_75%,var(--foreground))]">
                Too many ads. Settings allows {limitPercent} out of every 100 seconds, and this video has {load.percent}.
              </p>
            ) : null}
          </div>
          <PlacedList ads={ads} shelf={shelf} swapping={swapping} onSwap={onSwap} />
          <div className={cn("flex flex-wrap items-center justify-between gap-x-2 border-t py-2", OUTLINED_CARD_X)}>
            <p className="text-[0.8rem] text-muted-foreground tabular-nums">
              {formatAdClock(load.adMs)} of ads in {formatClock(load.videoMs)}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              // Its words end where the card's own do.
              className="-mx-1 px-1 text-destructive hover:text-destructive"
              onClick={() => dispatch({ type: "EDIT_ADS", tracks: removeAllAds(store.getSnapshot().state.tracks) })}
            >
              Take every ad off
            </Button>
          </div>
        </>
      ) : (
        <p className={cn("py-4 text-sm text-muted-foreground", OUTLINED_CARD_X)}>None placed yet.</p>
      )}
    </OutlinedCard>
  )
}

/** How wide a number's circle is, and the least two of them can be apart. */
const CIRCLE_PX = 24

/** Where each ad's mark sits on a bar this wide, and whether its number has room beside the one before. */
function barMarks(ads: PlacedAd[], videoMs: number, width: number) {
  const marks: { id: string; number: number; left: string; wide: string; numbered: boolean }[] = []
  let lastNumberPx = -Infinity
  for (const [index, ad] of ads.entries()) {
    const middle = (ad.startMs + ad.durationMs / 2) / videoMs
    const numbered = middle * width - lastNumberPx > CIRCLE_PX
    if (numbered) lastNumberPx = middle * width
    marks.push({ id: ad.id, number: index + 1, left: `${middle * 100}%`, wide: `${(ad.durationMs / videoMs) * 100}%`, numbered })
  }
  return marks
}

/**
 * The video as a bar, with a mark as wide as each ad is long and the ad's
 * number over it. A number with no room beside the one before is left out;
 * its mark stays, and the list under the bar has them all.
 */
function AdsBar({ ads, videoMs }: { ads: PlacedAd[]; videoMs: number }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [width, setWidth] = React.useState(0)
  React.useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const measure = () => setWidth(node.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const marks = barMarks(ads, videoMs, width)
  return (
    // The list under it says the same in words.
    <div aria-hidden>
      {/* Half a circle in from each side, so one at the very start or end is whole. */}
      <div ref={ref} className="relative mx-3 h-11">
        <div className="absolute inset-x-0 bottom-0 h-2.5 overflow-hidden rounded-full bg-foreground/10">
          {marks.map((mark) => (
            <span key={mark.id} className="absolute inset-y-0 min-w-1 -translate-x-1/2 bg-foreground" style={{ left: mark.left, width: mark.wide }} />
          ))}
        </div>
        {marks.map((mark) =>
          mark.numbered ? (
            <span key={mark.id} data-ad-number={mark.number} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: mark.left }}>
              <span className="grid size-6 place-items-center rounded-full bg-foreground text-xs font-semibold text-background tabular-nums">{mark.number}</span>
              <span className="h-2.5 w-0.5 bg-foreground" />
            </span>
          ) : null
        )}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>0:00</span>
        <span>{formatClock(videoMs)}</span>
      </div>
    </div>
  )
}

function PlacedList({
  ads,
  shelf,
  swapping,
  onSwap,
}: {
  ads: PlacedAd[]
  shelf: ShelfAd[]
  swapping: boolean
  onSwap: (fromShelfId: string, to: ShelfAd) => void
}) {
  const { store, dispatch, clock } = useEditorRuntime()
  const pickedId = useEditorSelector((state) => state.selectedClipId)
  const sensors = useNavSensors()
  const ids = ads.map((ad) => ad.id)

  function dragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const moved = reorderAds(store.getSnapshot().state.tracks, String(active.id), ids.indexOf(String(over.id)), editorId)
    if (Array.isArray(moved)) dispatch({ type: "EDIT_ADS", tracks: moved })
    else showErrorToast(moved.refusal)
  }

  return (
    // A fixed id: dnd-kit counts its own otherwise, and Clip preview's list has one too.
    <DndContext id="ads-in-video" sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul aria-label="The ads in this video">
          {ads.map((ad, index) => (
            <PlacedRow
              key={ad.id}
              ad={ad}
              number={index + 1}
              picked={ad.id === pickedId}
              // Only an ad from the shelf knows which others are the same one.
              others={shelf.some((one) => one.id === ad.ad.shelfId) ? shelf.filter((one) => one.id !== ad.ad.shelfId) : []}
              swapping={swapping}
              onPick={() => {
                dispatch({ type: "SELECT_CLIP", clipId: ad.id })
                clock.seek(ad.startMs)
              }}
              onSwap={(to) => onSwap(ad.ad.shelfId!, to)}
              onRemove={() => dispatch({ type: "DELETE_CLIP", clipId: ad.id })}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

/** One ad in the video: drag it by its handle, click it to go to it, × to take it off. Picked, it has Swap under it. */
function PlacedRow({
  ad,
  number,
  picked,
  others,
  swapping,
  onPick,
  onSwap,
  onRemove,
}: {
  ad: PlacedAd
  number: number
  picked: boolean
  /** The other ads on the shelf, which it can be swapped for. */
  others: ShelfAd[]
  swapping: boolean
  onPick: () => void
  onSwap: (to: ShelfAd) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, style } = useSortableRow(ad.id, true)
  return (
    <li ref={setNodeRef} style={style} className={cn("grid grid-cols-[minmax(0,1fr)] gap-2 py-2", OUTLINED_CARD_X, picked && "bg-muted")}>
      {/* Drawn tighter at the panel's narrowest, where the name needs its room. */}
      <div className="-ml-1.5 flex items-center gap-0.5 @[16rem]/tool-body:ml-0 @[16rem]/tool-body:gap-2.5">
        <button
          type="button"
          className="flex h-8 w-4 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
          aria-label={`Drag ad ${number} to a new place`}
          onFocus={letGoOfMouseFocus}
          {...attributes}
          {...listeners}
        >
          <GripVerticalIcon className="size-4" />
        </button>
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg text-left @[16rem]/tool-body:gap-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={onPick}
          aria-pressed={picked}
        >
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-foreground text-[11px] font-semibold text-background tabular-nums">
            <span className="sr-only">Ad </span>
            {number}
          </span>
          <span className="grid min-w-0">
            <span className="line-clamp-4 text-[13px] font-medium [overflow-wrap:anywhere] @[16rem]/tool-body:line-clamp-2">{ad.name}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatClock(ad.startMs)} to {formatClock(ad.startMs + ad.durationMs)}, {formatAdClock(ad.durationMs)}
            </span>
          </span>
        </button>
        <Hint label="Take this ad off">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="-mr-1.5 shrink-0 text-muted-foreground"
            aria-label={`Take ad ${number}, ${ad.name}, off`}
            onClick={onRemove}
          >
            <XIcon />
          </Button>
        </Hint>
      </div>
      {picked && others.length ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="justify-self-start @[16rem]/tool-body:ml-13.5" disabled={swapping}>
              {swapping ? <Loader2Icon className="animate-spin" /> : null}
              Swap
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel className="[overflow-wrap:anywhere]">Every {ad.name} becomes</DropdownMenuLabel>
            {others.map((one) => (
              <DropdownMenuItem key={one.id} onSelect={() => onSwap(one)}>
                <span className="[overflow-wrap:anywhere]">{one.name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  )
}
