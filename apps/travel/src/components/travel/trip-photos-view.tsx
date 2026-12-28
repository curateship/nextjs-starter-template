import * as React from "react"
import { ImagesIcon } from "lucide-react"

import { CoverImage } from "@/components/travel/cover-image"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDayLabel } from "@/components/travel/use-day-label"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { Activity } from "@/lib/api/travel/trips"
import { columnKey } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { landingColumn, scrollBoxTo, type DayJump } from "@/lib/travel/landing"
import { photoHeadingFor, smallPhoto, tripPhotoGroups, type TripPhoto } from "@/lib/travel/trip-photos"
import { onceEach, type RepeatCard } from "@/lib/travel/repeat-cards"
import { cn } from "@/lib/utils"

const NO_REPEATS: readonly RepeatCard[] = []
const PHOTO = "aspect-square w-full rounded-md border bg-muted group-focus-visible/photo:ring-2 group-focus-visible/photo:ring-ring"
/** The open activity's photos. The gap keeps the line apart from a picture of its own colour. */
const OPEN_PHOTO = "outline-2 outline-offset-1 outline-foreground"

/**
 * The Photos tab, after Map (Travel features 3, part 6; Tyler, 5 Nov 2026:
 * "Cards and notes"): every card's photos and every picture in the notes, as
 * one grid under a heading per day, then Ideas, then the trip's description
 * and notes. A card's photo opens the card; a picture in the trip's notes
 * opens that note in the left panel. It follows the board's search and Filter,
 * and says how many photos they hide (Travel polish 5, part 7). The open
 * activity's photos have an outline (Travel polish 7, part 8). It opens on the
 * day of what was clicked open, or on today, and Jump to a day moves it
 * (Travel polish 8, part 8). A repeat's photos are there once, under Repeats
 * (Travel features 9, part 30).
 */
export function TripPhotosView({
  activities,
  repeats = NO_REPEATS,
  jump,
}: {
  activities: Activity[]
  repeats?: readonly RepeatCard[]
  jump: DayJump
}) {
  const dayLabel = useDayLabel()
  const { page, repeats: all, typesById, openActivity, openActivityId, openTripNote, landOn } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  const typeOfCard = (activityId: string) => {
    const card = [...activities, ...repeats].find((each) => each.id === activityId)
    return card ? typeOf(card, typesById) : null
  }
  const groupsOf = (cards: Activity[], repeated: readonly RepeatCard[]) =>
    tripPhotoGroups({
      days: trip.days,
      activities: cards,
      repeats: onceEach(repeated, today ?? 1),
      photos: page.photos,
      description: trip.description,
      notes: page.notes,
    })
  const count = (list: ReturnType<typeof groupsOf>) => list.reduce((total, group) => total + group.photos.length, 0)
  const groups = groupsOf(activities, repeats)
  const filtered = activities.length < page.activities.length || repeats.length < all.cards.length
  const hidden = filtered ? count(groupsOf(page.activities, all.cards)) - count(groups) : 0
  const openSeries = repeats.find((card) => card.id === openActivityId)?.repeat.seriesId
  const openIds = new Set(openSeries ? repeats.flatMap((card) => (card.repeat.seriesId === openSeries ? card.id : [])) : [openActivityId])

  const area = React.useRef<HTMLDivElement>(null)
  const show = React.useEffectEvent((key: string) => {
    const heading = photoHeadingFor(groups, key)
    const box = area.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]") ?? null
    // With the grid's own padding above it. Every photo holds its square before it loads, so the heading stays put.
    scrollBoxTo(box, box?.querySelector<HTMLElement>(`[data-photos-heading="${heading}"]`) ?? null, { under: 12 })
  })
  // Read once as the tab opens, so a photo clicked later never moves it.
  const [opensOn] = React.useState(() => landingColumn(landOn, page.activities, trip.days, today))
  React.useEffect(() => {
    if (opensOn) show(opensOn)
  }, [opensOn])
  // A jump asked for before this tab opened is over.
  const seenJump = React.useRef(jump)
  React.useEffect(() => {
    if (!jump || jump === seenJump.current) return
    seenJump.current = jump
    show(columnKey(jump.day))
  }, [jump])

  function open(photo: TripPhoto) {
    if (photo.home.kind === "card") openActivity(photo.home.activityId)
    else openTripNote(photo.home.noteId)
  }

  if (!groups.length) {
    return (
      <div className="grid flex-1 content-center justify-items-center gap-2 p-6 text-center">
        <ImagesIcon className="size-5 text-muted-foreground" aria-hidden />
        <p className="max-w-72 text-sm text-muted-foreground">
          {hidden
            ? `${hidden} hidden by the filter`
            : `No photos yet. Add one to an activity's row of photos, or type "/" in any note and pick Image.`}
        </p>
      </div>
    )
  }

  return (
    <ScrollArea ref={area} className="min-h-0 flex-1" viewportClassName="h-full">
      <div className="grid gap-4 p-3">
        {hidden ? <p className="text-xs text-muted-foreground">{hidden} hidden by the filter</p> : null}
        {groups.map((group) => (
          <section key={group.key} className="grid gap-2">
            <h3 data-photos-heading={group.key} className="text-sm font-medium">
              {group.day === "notes" ? "Trip notes" : group.day === "repeats" ? "Repeats" : group.day === null ? "Ideas" : dayLabel(group.day, trip.startDate, today)}
              <span className="ml-2 text-muted-foreground">{group.photos.length}</span>
            </h3>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
              {group.photos.map((photo, index) => {
                const isOpen = photo.home.kind === "card" && openIds.has(photo.home.activityId)
                const look = cn(PHOTO, isOpen && OPEN_PHOTO)
                return (
                  <li key={`${photo.url}:${index}`}>
                    <button
                      type="button"
                      aria-label={`Open ${photo.caption}`}
                      aria-current={isOpen || undefined}
                      className="group/photo grid w-full gap-1 text-left focus-visible:outline-none"
                      onClick={() => open(photo)}
                    >
                      <CoverImage
                        url={smallPhoto(photo.url)}
                        lazy
                        className={cn(look, "object-cover")}
                        fallback={
                          <span className={cn(look, "flex items-center justify-center")}>
                            {photo.home.kind === "card" ? (
                              <ActivityTypeIcon type={typeOfCard(photo.home.activityId)} />
                            ) : (
                              <ImagesIcon className="size-4 text-muted-foreground" aria-hidden />
                            )}
                          </span>
                        }
                      />
                      <span className="truncate text-xs text-muted-foreground">{photo.caption}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </ScrollArea>
  )
}
