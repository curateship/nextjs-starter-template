import * as React from "react"
import { BedDoubleIcon, ClockIcon, CloudRainIcon, FlagIcon, HistoryIcon, LockIcon, MapPinIcon, MoonIcon, RepeatIcon, SunIcon, SunriseIcon, SunsetIcon, type LucideIcon } from "lucide-react"

import { CoverImage } from "@/components/travel/cover-image"
import { StarRow } from "@/components/travel/stars"
import type { BlockPlace } from "@/components/travel/time-blocks"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { Input } from "@/components/ui/input"
import type { ActivityType } from "@/lib/travel/activity-types"
import { formatMinutes, formatTime, formatTimeRange, formatWhen } from "@/lib/travel/board"
import { placeLine, type CardPart } from "@/lib/travel/card-parts"
import { googleRatingLine } from "@/lib/travel/google-rating"
import { isRepeatCard, type DrawnCard } from "@/lib/travel/repeat-cards"
import { DAY_PART_LABEL, formatMoney, type DayPart } from "@/lib/travel/rules"
import { cn } from "@/lib/utils"

/** The icon beside a part of the day on a card with no start time (Travel features part 2). */
const DAY_PART_ICON: Record<DayPart, LucideIcon> = {
  morning: SunriseIcon,
  afternoon: SunIcon,
  evening: SunsetIcon,
  night: MoonIcon,
}

/**
 * The Must do mark after a card's name (More Travel features part 4): a flag, never a star, so it can't pass for a
 * rating. The List, Day and Calendar tabs draw the same one (Travel polish 4, part 21).
 */
export function MustDoMark({ className }: { className?: string }) {
  return <FlagIcon role="img" aria-label="Must do" className={cn("size-3.5 shrink-0 fill-current text-foreground", className)} />
}

/** The Been here mark after a card's name (Travel features 3, part 10): its place was done on another trip. */
function BeenHereMark({ label }: { label: string }) {
  return <HistoryIcon role="img" aria-label={label} className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
}

/** The mark after a repeat's name (Travel features 9, part 11). */
export function RepeatMark({ card, className }: { card: DrawnCard; className?: string }) {
  if (!isRepeatCard(card)) return null
  return <RepeatIcon role="img" aria-label="Repeats" className={cn("size-3.5 shrink-0 text-muted-foreground", className)} />
}

/** "on 94 days", for a repeat that a search shows once (Travel features 9, part 32). */
export function onDaysWords(card: DrawnCard) {
  if (!isRepeatCard(card) || !card.onDays) return null
  return `on ${card.onDays} ${card.onDays === 1 ? "day" : "days"}`
}

/** The mark after the name of an activity whose time is locked (Travel features 9, part 62). */
export function LockedMark({ card, className }: { card: DrawnCard; className?: string }) {
  if (!card.locked || !card.startTime) return null
  return <LockIcon role="img" aria-label="Time locked" className={cn("size-3 shrink-0 text-muted-foreground", className)} />
}

/** Marks a card's name, which a double-click renames. */
export const CARD_NAME = "data-card-name"

/** The box a double-clicked name turns into (Travel features 9, part 69). Enter saves, and Escape or an empty name puts the old one back. */
export function RenameBox({ title, onSave, onClose }: { title: string; onSave: (title: string) => Promise<unknown>; onClose: () => void }) {
  const [saving, setSaving] = React.useState(false)
  async function save(typed: string) {
    const next = typed.trim()
    if (saving) return
    if (next && next !== title) {
      setSaving(true)
      await onSave(next)
    }
    onClose()
  }
  return (
    <Input
      autoFocus
      aria-label={`New name for ${title}`}
      defaultValue={title}
      maxLength={200}
      readOnly={saving}
      className="-my-1.5 min-w-0 flex-1"
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => void save(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== "Escape") return
        event.preventDefault()
        void save(event.key === "Enter" ? event.currentTarget.value : title)
      }}
    />
  )
}

export const CARD_CLASS = "grid w-full gap-1.5 rounded-lg border bg-card p-2.5 text-left text-sm shadow-xs"

/**
 * The open activity's card: a light grey fill and a stronger shadow (Tyler, 27 Dec 2026: "Replace the black border
 * with light gray bg and stronger shadow and raise it up a bit", then "Change to a lighter gray"). The grey is the
 * text colour mixed into the card, so it stands apart from today's column in both themes. Each screen adds its own lift.
 */
export const OPEN_CARD_CLASS =
  "bg-[color-mix(in_oklab,var(--foreground)_4%,var(--card))] shadow-lg dark:bg-[color-mix(in_oklab,var(--foreground)_18%,var(--card))] dark:shadow-black/60"

const NOTHING_HIDDEN: ReadonlySet<CardPart> = new Set()

/**
 * What a card of one line cuts short or leaves off, for the box that pointing
 * at it opens (Travel features 9, part 100): its whole name, its time, place
 * and cost. Null when the line already says all there is.
 */
export function restOf(card: DrawnCard, currency: string) {
  const more = [placeLine(card), card.costCents === null ? null : formatMoney(card.costCents, currency)]
  if (!more.some(Boolean) && !card.durationMinutes) return null
  return [card.title, formatWhen(card), ...more].filter((line) => line !== null)
}

/** A card this many of a day's lines tall has room for its photo under one line of words. */
const PHOTO_LINES = 4

/** How many lines a name can have beside other cards: 16px each, in what its time and the space around them leave of 24px a line. */
const nameLinesIn = (lines: number, photo: boolean) => (photo ? 2 : Math.max(1, Math.floor((lines * 24 - 30) / 16)))

/**
 * A card's photo in the room its time leaves under its words (Tyler, 27 Dec 2026: "also its missing the image"), out to
 * the card's edges. It takes only what is there, so it never makes the card taller.
 */
function PhotoUnder({ url, faint = false }: { url: string | null; faint?: boolean }) {
  if (!url) return null
  return (
    <span className={cn("relative mt-2 -mr-2.5 -mb-2.5 -ml-(--card-pad-left,0.625rem) block min-h-0 flex-1 overflow-hidden", faint && "opacity-60")}>
      <CoverImage url={url} lazy className="absolute inset-0 size-full object-cover" fallback={null} />
    </span>
  )
}

/**
 * What a card shows (Tyler, 2 Nov 2026: "Everything"): the photo on top, then
 * the type icon and title, the start and end time, the nights of a stay, the
 * place, the cost and the rating, each of them but for the time left off when
 * `hidden` says so (Travel features 9, part 99). A stay is one card on its check-in day (Tyler, 2 Nov
 * 2026: "Move to hotel stays into its individual cards"). Compact cards (task part 13) keep the icon, time and title on
 * one line and leave the rest off, and so does a card beside another at the same time, over two.
 */
export function ActivityCardContent({
  activity,
  type,
  currency,
  compact = false,
  block,
  hidden = NOTHING_HIDDEN,
  roomForMenu = false,
  warning,
  rain = null,
  beenHere = null,
  count = null,
  nameBox,
}: {
  activity: DrawnCard
  type: ActivityType | null
  currency: string
  compact?: boolean
  /** The card is as tall as its time, so its line leaves the length out and its photo has the room left under it. */
  block?: Pick<BlockPlace, "lines" | "shared">
  hidden?: ReadonlySet<CardPart>
  roomForMenu?: boolean
  /** Such as "Closed at this time", from the opening hours (task part 21). */
  warning?: string | null
  /** "40% rain at 2:30 PM", for an outdoor card in a rainy hour (Travel features 4, part 3). */
  rain?: string | null
  /** "Been here: Kyoto, March 2026", when the place was done on another trip (Travel features 3, part 10). */
  beenHere?: string | null
  /** "4 of 10", or "0 of 3 this week", on a repeat that counts (Travel features 9, parts 116 and 117). */
  count?: string | null
  /** In place of its name while it is renamed. */
  nameBox?: React.ReactNode
}) {
  const time = formatTimeRange(activity.startTime, activity.durationMinutes)
  const length = activity.durationMinutes ? formatMinutes(activity.durationMinutes) : null
  // A card with no start time may carry a part of the day instead.
  const part = activity.startTime ? null : activity.dayPart
  const onDays = onDaysWords(activity)
  const PartIcon = part ? DAY_PART_ICON[part] : null
  const photo = block && block.lines >= PHOTO_LINES && !hidden.has("picture") ? activity.photoUrl : null
  if (block?.shared) {
    const nameLines = nameLinesIn(block.lines, photo !== null)
    // As narrow as half a column or less, so the time goes under the name, as a block on the Day tab has it.
    return (
      <span className={cn("flex min-h-0 min-w-0 flex-1 flex-col text-xs", activity.done && "opacity-60")}>
        <span className="flex min-w-0 items-start gap-1.5">
          <ActivityTypeIcon type={type} className="mt-0.5 size-3" />
          {nameBox ?? (
            <span
              {...{ [CARD_NAME]: "" }}
              className={cn("min-w-0 font-medium", nameLines === 1 ? "truncate" : "line-clamp-(--name-lines) break-words", activity.done && "line-through")}
              style={{ "--name-lines": nameLines } as React.CSSProperties}
            >
              {activity.title}
            </span>
          )}
          {activity.mustDo ? <MustDoMark className="mt-0.5 size-3" /> : null}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground tabular-nums">
          {activity.startTime ? formatTime(activity.startTime) : null}
          <LockedMark card={activity} />
          <RepeatMark card={activity} className="size-3" />
        </span>
        <PhotoUnder url={photo} />
      </span>
    )
  }
  if (compact) {
    // The end would take the name's room, so the line has the length (Tyler, 27 Dec 2026: "theres nothing here that
    // indicates that its lenght").
    const when = [activity.startTime ? formatTime(activity.startTime) : part && DAY_PART_LABEL[part], block ? null : length].filter(Boolean).join(" · ")
    const line = (
      <span className={cn("flex min-w-0 items-center gap-2", roomForMenu && "pr-6", activity.done && "opacity-60")}>
        <ActivityTypeIcon type={type} />
        {when ? <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{when}</span> : null}
        {nameBox ?? (
          <span {...{ [CARD_NAME]: "" }} className={cn("truncate font-medium", activity.done && "line-through")}>
            {activity.title}
          </span>
        )}
        {activity.mustDo ? <MustDoMark className="mt-0.5" /> : null}
        <LockedMark card={activity} />
        {/* A count says it repeats, and the name needs the room. */}
        {count ? <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{count}</span> : <RepeatMark card={activity} />}
        {beenHere ? <BeenHereMark label={beenHere} /> : null}
      </span>
    )
    return photo ? (
      <>
        {line}
        <PhotoUnder url={photo} faint={activity.done} />
      </>
    ) : (
      line
    )
  }
  const nights = activity.nights && activity.nights > 1 ? activity.nights : null
  const place = hidden.has("place") ? null : placeLine(activity)
  const cost = hidden.has("cost") ? null : activity.costCents
  const rating = hidden.has("stars") ? null : activity.rating
  const google = hidden.has("google") ? null : googleRatingLine(activity.place)
  const marks = cost !== null || rating || google
  return (
    <span className={cn("grid gap-1.5", activity.done && "opacity-60")}>
      {/* A picture that no longer loads leaves a card with none (Travel polish 3, part 12). It reaches the card's
          edges by as much as the card's padding, which Mass select widens on the left for its tick box
          (`--card-pad-left`), so the tick box never pushes it in (Tyler, 20 Dec 2026: "it pushes the image in"). */}
      <CoverImage
        url={hidden.has("picture") ? null : activity.photoUrl}
        lazy
        className="-mt-2.5 -mr-2.5 mb-0.5 -ml-(--card-pad-left,0.625rem) aspect-[16/9] w-[calc(100%+0.625rem+var(--card-pad-left,0.625rem))] max-w-none rounded-t-lg object-cover"
        fallback={null}
      />
      <span className={cn("flex min-w-0 items-start gap-2", roomForMenu && "pr-6")}>
        <ActivityTypeIcon type={type} className="mt-0.5" />
        {nameBox ?? (
          <span {...{ [CARD_NAME]: "" }} className={cn("min-w-0 font-medium break-words", activity.done && "line-through")}>
            {activity.title}
          </span>
        )}
        {activity.mustDo ? <MustDoMark className="mt-0.5" /> : null}
        <RepeatMark card={activity} className="mt-0.5" />
        {beenHere ? <BeenHereMark label={beenHere} /> : null}
      </span>
      {time || length || part || warning || rain || nights || onDays || count ? (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {time ? (
            <span className="flex items-center gap-1 tabular-nums">
              <ClockIcon className="size-3" aria-hidden />
              {time}
              <LockedMark card={activity} />
            </span>
          ) : null}
          {part && PartIcon ? (
            <span className="flex items-center gap-1">
              <PartIcon className="size-3" aria-hidden />
              {DAY_PART_LABEL[part]}
            </span>
          ) : null}
          {/* With no start there is no end to read it from. */}
          {length && !time ? <span className="tabular-nums">{length}</span> : null}
          {onDays ? <span>{onDays}</span> : null}
          {count ? <span className="tabular-nums">{count}</span> : null}
          {nights ? (
            <span className="flex items-center gap-1">
              <BedDoubleIcon className="size-3" aria-hidden />
              {nights} nights
            </span>
          ) : null}
          {rain ? (
            <span className="flex items-center gap-1">
              <CloudRainIcon className="size-3" aria-hidden />
              {rain}
            </span>
          ) : null}
          {warning ? <span className="text-destructive">{warning}</span> : null}
        </span>
      ) : null}
      {place ? (
        <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <MapPinIcon className="size-3 shrink-0" aria-hidden />
          <span className="truncate">{place}</span>
        </span>
      ) : null}
      {marks ? (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {cost !== null ? <span className="text-muted-foreground tabular-nums">{formatMoney(cost, currency)}</span> : null}
          {rating ? <StarRow rating={rating} /> : null}
          {/* Google's own stars, in words, so they never read as the person's rating beside them. */}
          {google ? <span className="text-muted-foreground tabular-nums">{google}</span> : null}
        </span>
      ) : null}
    </span>
  )
}
