import * as React from "react"
import { ImagesIcon } from "lucide-react"

import { useCardMenu } from "@/components/travel/card-menu"
import { HiddenByFilter } from "@/components/travel/hidden-line"
import { HoldRows } from "@/components/shared/hold-rows"
import { PicturesHeading, PlacePictures } from "@/components/travel/place-pictures"
import { useRepeatMenu } from "@/components/travel/repeat-menu"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { Activity } from "@/lib/api/travel/trips"
import { columnKey } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { landingColumn, scrollBoxTo, type DayJump } from "@/lib/travel/landing"
import { photoHeadingFor, tripPhotoGroups, type TripPhoto } from "@/lib/travel/trip-photos"
import { onceEach, type RepeatCard } from "@/lib/travel/repeat-cards"

const NO_REPEATS: readonly RepeatCard[] = []

/**
 * The Photos tab, after Map (Travel features 3, part 6; Tyler, 5 Nov 2026:
 * "Cards and notes"): every card's photos and every picture in the notes, as
 * one grid under a heading per day, then Ideas, then the trip's description
 * and notes. A card's photo opens the card; a picture in the trip's notes
 * opens that note in the left panel. They are the picture cards Places has, and
 * a right-click on a card's photo has the card's own menu (Travel trips 4, part
 * 13). It follows the board's search and Filter,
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
  onShowAll,
}: {
  activities: Activity[]
  repeats?: readonly RepeatCard[]
  jump: DayJump
  /** Turns off the search and Filter. Left off while nothing at all matches them. */
  onShowAll?: () => void
}) {
  const dayLabel = useDayLabel()
  const { page, repeats: all, typesById, openActivity, openActivityId, openTripNote, landOn } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  const cardMenu = useCardMenu()
  const repeatMenu = useRepeatMenu()
  const repeatOf = (id: string) => repeats.find((each) => each.id === id)
  const typeOfCard = (id: string) => {
    const card = activities.find((each) => each.id === id) ?? repeatOf(id)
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

  // A card with three photos has three pictures, so each is known by its place in its group.
  const pictures = groups.map((group) => group.photos.map((photo, index) => ({ id: `${group.key} ${index}`, photo })))
  const photoOf = (id: string) => pictures.flat().find((each) => each.id === id)!.photo
  function openMenu({ id, ...at }: { id: string; x: number; y: number }) {
    const { home } = photoOf(id)
    if (home.kind !== "card") return
    const repeat = repeatOf(home.activityId)
    if (repeat) repeatMenu.openMenu?.(repeat, at)
    else cardMenu.openMenu?.(home.activityId, at)
  }

  return (
    <>
      <HiddenByFilter count={hidden} onShow={onShowAll} />
      {groups.length ? (
        <ScrollArea ref={area} className="@container min-h-0 flex-1" viewportClassName="h-full">
          <HoldRows onHold={openMenu}>
            {groups.map((group, at) => (
              <section key={group.key}>
                <PicturesHeading
                  data-photos-heading={group.key}
                  label={
                    group.day === "notes" ? "Trip notes" : group.day === "repeats" ? "Repeats" : group.day === null ? "Ideas" : dayLabel(group.day, trip.startDate, today)
                  }
                  count={group.photos.length}
                />
                <PlacePictures
                  items={pictures[at].map(({ id, photo: { url, caption, home } }) => ({
                    id,
                    title: caption,
                    photoUrl: url,
                    type: home.kind === "card" ? typeOfCard(home.activityId) : null,
                    open: home.kind === "card" && openIds.has(home.activityId),
                    ...(home.kind === "card" ? null : { icon: <ImagesIcon className="size-6 text-muted-foreground" aria-hidden />, noMenu: true }),
                  }))}
                  onPick={(id) => open(photoOf(id))}
                  onRightClick={cardMenu.openMenu && openMenu}
                />
              </section>
            ))}
          </HoldRows>
        </ScrollArea>
      ) : (
        <div className="grid flex-1 content-center justify-items-center gap-2 p-6 text-center">
          <ImagesIcon className="size-5 text-muted-foreground" aria-hidden />
          <p className="max-w-72 text-sm text-muted-foreground">{hidden ? "No photo here matches the filter." : "No photos on this trip yet."}</p>
        </div>
      )}
      {cardMenu.menu}
      {repeatMenu.menu}
    </>
  )
}
