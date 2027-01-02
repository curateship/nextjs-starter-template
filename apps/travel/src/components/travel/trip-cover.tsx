import * as React from "react"
import { PlusIcon, XIcon } from "lucide-react"

import { CoverSky } from "@/components/shared/notes/cover-sky"
import { PhotoSource, type PickedPhoto } from "@/components/travel/photo-source"
import { useSaveTrip } from "@/components/travel/trip-budget-card"
import { useTrip } from "@/components/travel/trip-context"
import { Button } from "@/components/ui/button"
import { focusRing } from "@/lib/layout/focus-ring"
import { MAX_COVER_IMAGES, SKY_COVER } from "@/lib/notes/page-cover"
import { tripCoverTiles } from "@/lib/travel/trip-cover"
import { cn } from "@/lib/utils"

/** What a trip's cover is, in a word. */
export const coverWords = (url: string | null) => (url === null ? "None" : url === SKY_COVER ? "Sky" : "Photo")

/**
 * A trip's cover, as the shell's tiles (`CoverTiles` in `page-rows.tsx`): None,
 * Sky, then the trip's own photos. They are drawn again here because the
 * shell's + opens the media library alone, and a trip's offers Unsplash too,
 * behind the one Add a photo button (Travel trips 4, part 16).
 *
 * The tiles and the button come apart, so a dropdown view can put the button
 * in its grey footer (Tyler, 1 Jan 2027: "make sure bottom buttons in the 3 dot
 * dropdown are in the footer"). `add` is null once the trip has every photo it
 * can hold, and the tiles then say so.
 */
export function useTripCover(): { tiles: React.ReactNode; add: React.ReactNode } {
  const { trip } = useTrip().page
  const save = useSaveTrip()
  const [busy, setBusy] = React.useState(false)
  const tiles = tripCoverTiles(trip)
  async function change(patch: Parameters<typeof save>[0]) {
    setBusy(true)
    await save(patch)
    setBusy(false)
  }
  const pick = (coverUrl: string | null) => {
    if (coverUrl !== trip.coverUrl) void change({ coverUrl, coverImages: tiles })
  }
  const add = ({ url, credit }: PickedPhoto) =>
    void change({
      coverUrl: url,
      ...(credit ? { coverCredit: credit } : {}),
      coverImages: tiles.includes(url) ? tiles : [...tiles, url],
    })
  const full = tiles.length >= MAX_COVER_IMAGES
  return {
    tiles: (
    <>
      <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Cover photo">
        <Tile label="None" picked={trip.coverUrl === null} busy={busy} onPick={() => pick(null)}>
          <span className="text-xs text-muted-foreground">None</span>
        </Tile>
        <Tile label="Sky, which follows the time of day" picked={trip.coverUrl === SKY_COVER} busy={busy} onPick={() => pick(SKY_COVER)}>
          <CoverSky />
        </Tile>
        {tiles.map((url) => (
          <Tile
            key={url}
            label="Photo"
            picked={trip.coverUrl === url}
            busy={busy}
            onPick={() => pick(url)}
            onRemove={() => void change({ coverUrl: trip.coverUrl === url ? null : trip.coverUrl, coverImages: tiles.filter((tile) => tile !== url) })}
          >
            <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
          </Tile>
        ))}
      </div>
      {full ? <p className="text-xs text-muted-foreground">{MAX_COVER_IMAGES} photos at most. Take one off with its × to add another.</p> : null}
    </>
    ),
    add: full ? null : (
      <PhotoSource searchWords={trip.destination || trip.name} onPick={add}>
        {(onClick) => (
          <Button type="button" variant="outline" disabled={busy} onClick={onClick}>
            <PlusIcon className="size-4" />
            Add a photo
          </Button>
        )}
      </PhotoSource>
    ),
  }
}

/** One square tile, the picked one with the shell's dark ring and the white gap inside it. */
function Tile({
  label,
  picked,
  busy,
  onPick,
  onRemove,
  children,
}: {
  label: string
  picked: boolean
  busy: boolean
  onPick: () => void
  onRemove?: () => void
  children: React.ReactNode
}) {
  return (
    <div className="group/tile relative">
      <button
        type="button"
        role="radio"
        aria-checked={picked}
        aria-label={label}
        disabled={busy}
        onClick={onPick}
        className={cn(
          "relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border bg-muted/40 disabled:opacity-50",
          picked && "border-transparent ring-[3px] ring-foreground ring-offset-2 ring-offset-popover",
          focusRing
        )}
      >
        {children}
      </button>
      {onRemove ? (
        <button
          type="button"
          aria-label="Take this photo off"
          disabled={busy}
          onClick={onRemove}
          className={cn(
            "absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full border bg-popover text-muted-foreground opacity-0 shadow-sm group-hover/tile:opacity-100 hover:text-foreground focus-visible:opacity-100 [@media(hover:none)]:opacity-100",
            focusRing
          )}
        >
          <XIcon className="size-3" />
        </button>
      ) : null}
    </div>
  )
}
