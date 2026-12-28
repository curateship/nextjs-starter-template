import * as React from "react"
import { CalendarOffIcon, CheckIcon, CircleCheckIcon, CircleIcon, SquareStackIcon, Trash2Icon } from "lucide-react"

import { FoldingMenu, MenuAction, MenuLine } from "@/components/shared/folding-menu"
import { DashboardCardHeader, DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { ActivityTitle } from "@/components/travel/activity-details"
import { ActivityPhotosRow } from "@/components/travel/activity-photos-row"
import { BlendedBanner } from "@/components/travel/panel-bits"
import { NOT_THAT_DAY, useDeleteRepeat, useRepeatActions } from "@/components/travel/repeat-actions"
import { RepeatDaysPart } from "@/components/travel/repeat-days"
import { RepeatDetails } from "@/components/travel/repeat-details"
import { RepeatNotes } from "@/components/travel/repeat-notes"
import { onlyTimes, RepeatSaves, type Scope } from "@/components/travel/repeat-saving"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { PhotoCreditLine } from "@/components/travel/unsplash-picker"
import { useDoneTick } from "@/components/travel/use-done-tick"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { linesTop, PANEL_FOOTER_PADDING, PANEL_GUTTER } from "@/lib/travel/panel-gutter"
import { readRunId, repeatCard, repeatsOf, type RepeatCard } from "@/lib/travel/repeat-cards"
import { picksDays } from "@/lib/travel/repeat-rules"
import { whyWords } from "@/lib/travel/repeat-words"
import { ruleTime, type LeftOut, type Repeat } from "@/lib/travel/repeats"
import { cn } from "@/lib/utils"

/**
 * The open repeat, in the right panel, on the day it was clicked (Travel
 * features 9, part 11). Its lines are an activity's, and save to the repeat:
 * for every day, or as "Changes for" says. Done is always that day's alone.
 * From Trip settings' Repeats it opens on no day, and has no Done.
 */
export function RepeatPanel({ id }: { id: string }) {
  const { page, repeats, typesById, readOnly } = useTrip()
  const at = readRunId(id)
  const repeat = repeatsOf(page).find((each) => each.id === (at?.repeatId ?? id))
  const [scope, setScope] = React.useState<Scope>("every")
  const [picked, setPicked] = React.useState<number[]>([])
  const [broken, setBroken] = React.useState<string | null>(null)
  if (!repeat) {
    return (
      <DashboardCardHeader>
        <h2 className="text-sm font-medium">Activity</h2>
      </DashboardCardHeader>
    )
  }
  const plan = repeats.plans.get(repeat.id)
  const run = (at && plan?.runs.find((each) => each.day === at.day && each.slot === at.slot)) || null
  const out = (at && plan?.leftOut.find((each) => each.day === at.day && each.slot === at.slot)) || null
  // For every day its lines show the repeat's own time, and for this day the day's.
  const card = repeatCard(repeat, run, 0, run && !onlyTimes(scope) ? ruleTime(repeat.rule, run.day, run.slot, page.trip.startDate) : run)
  const banner = repeat.photoUrl && repeat.photoUrl !== broken ? repeat.photoUrl : null
  return (
    <RepeatSaves card={card} scope={scope} picked={picked}>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {banner ? <BlendedBanner url={banner} onBroken={() => setBroken(banner)} /> : null}
        <DashboardCardTitleHeader
          className={cn("relative", banner && "border-b-transparent")}
          icon={<ActivityTypeIcon type={typeOf(card, typesById)} />}
          title={<ActivityTitle key={repeat.id} activity={card} readOnly={onlyTimes(scope)} />}
          action={readOnly ? undefined : <RepeatPanelMenu card={card} />}
        />
        <ScrollArea className="relative min-h-0 flex-1" viewportClassName="h-full">
          <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)]", PANEL_GUTTER, linesTop(banner !== null))}>
            {out && at ? <NotOnDay repeat={repeat} at={at} out={out} /> : null}
            <RepeatDetails card={card} scope={scope} onScope={setScope} picked={picked} onPicked={setPicked} />
            <RepeatDaysPart card={card} />
            <ActivityPhotosRow activity={card} />
            {/* Drawn again for each day, since the ticks and the notes under them are that day's. */}
            <RepeatNotes key={card.id} card={card} readOnly={onlyTimes(scope)} />
            {banner && repeat.photoCredit ? <PhotoCreditLine credit={repeat.photoCredit} /> : null}
          </div>
        </ScrollArea>
        {readOnly || !run ? null : <RepeatFooter card={card} />}
      </div>
    </RepeatSaves>
  )
}

/** "Not on Day 9: a public holiday", with the way back. */
function NotOnDay({ repeat, at, out }: { repeat: Repeat; at: { day: number; slot: number }; out: LeftOut }) {
  const { readOnly } = useTrip()
  const actions = useRepeatActions()
  // Taken off by hand or made a card of its own, rather than left out for the kind of day it is.
  const byHand = out.why === "hand" || out.why === "card"
  return (
    <div className="flex flex-wrap items-center gap-2 pt-2 text-sm text-muted-foreground">
      <CalendarOffIcon className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        Not on Day {at.day}: {whyWords(out)}
      </span>
      {readOnly ? null : (
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={actions.busy}
          onClick={() => void actions.setDays(repeat.id, [at], byHand ? { skip: null } : { shown: true })}
        >
          {byHand ? "Put back" : "Show anyway"}
        </Button>
      )}
    </div>
  )
}

/** The ⋮ of an open repeat. */
function RepeatPanelMenu({ card }: { card: RepeatCard }) {
  const { repeats } = useTrip()
  const [open, setOpen] = React.useState(false)
  const actions = useRepeatActions()
  const { ask, question } = useDeleteRepeat()
  const { repeat, run } = card
  return (
    <>
      <FoldingMenu label="More for this repeat" fit open={open} onOpenChange={setOpen}>
        {run ? (
          <>
            <MenuAction
              icon={<CalendarOffIcon className="size-4" />}
              disabled={actions.busy}
              onClick={() => {
                setOpen(false)
                void actions.setDays(repeat.id, [run], picksDays(repeat.rule) ? NOT_THAT_DAY : { skip: "hand" })
              }}
            >
              {picksDays(repeat.rule) ? "Remove from this day" : "Skip this day"}
            </MenuAction>
            <MenuAction
              icon={<SquareStackIcon className="size-4" />}
              disabled={actions.busy}
              onClick={() => {
                setOpen(false)
                void actions.toCard(repeat.id, run)
              }}
            >
              Make this day its own card
            </MenuAction>
            <MenuLine />
          </>
        ) : null}
        <MenuAction
          icon={<Trash2Icon className="size-4" />}
          destructive
          disabled={actions.busy}
          onClick={() => {
            setOpen(false)
            ask({ repeat, day: run?.day ?? null })
          }}
        >
          Delete repeat
        </MenuAction>
      </FoldingMenu>
      {question}
      {/* Kept for a repeat on no day at all, which nothing else says. */}
      <span className="sr-only">{repeats.plans.get(repeat.id)?.runs.length ? null : "On no day of this trip"}</span>
    </>
  )
}

function RepeatFooter({ card }: { card: RepeatCard }) {
  const actions = useRepeatActions()
  const { repeat, run } = card
  const { done, press } = useDoneTick(card.done, () => actions.setDays(repeat.id, [run!], { done: !card.done }))
  return (
    <div className={cn("flex shrink-0 flex-wrap items-center gap-2 border-t", PANEL_FOOTER_PADDING)}>
      <span className={cn("flex items-center gap-1.5 text-sm", !done && "text-muted-foreground")}>
        {done ? <CircleCheckIcon className="size-4" aria-hidden /> : <CircleIcon className="size-4" aria-hidden />}
        {done ? `Done on Day ${run!.day}` : "Not done yet"}
      </span>
      <Button type="button" variant={done ? "outline" : "default"} className="ml-auto" onClick={press}>
        {done ? null : <CheckIcon className="size-4" />}
        {done ? "Mark not done" : "Mark done"}
      </Button>
    </div>
  )
}
