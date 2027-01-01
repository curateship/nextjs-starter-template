import * as React from "react"
import { SquareMousePointerIcon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { useAddTips, withTips } from "@/components/travel/activity-actions"
import { OwnCover } from "@/components/travel/own-cover"
import { doneStatus } from "@/components/travel/record-lines"
import { useRepeatActions, useRepeatCardActions } from "@/components/travel/repeat-actions"
import { RepeatDaysPart } from "@/components/travel/repeat-days"
import { RepeatDetails } from "@/components/travel/repeat-details"
import { RepeatNotes } from "@/components/travel/repeat-notes"
import { onlyTimes, RepeatSaves, type Scope } from "@/components/travel/repeat-saving"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDoneTick } from "@/components/travel/use-done-tick"
import { useRename } from "@/components/travel/use-save-activity"
import { addRepeatTips } from "@/lib/api/travel/place-tips"
import { readRunId, repeatCard, repeatsOf, type RepeatCard } from "@/lib/travel/repeat-cards"
import { whyWords } from "@/lib/travel/repeat-words"
import { ruleTime, type LeftOut, type Repeat } from "@/lib/travel/repeats"

type DayAndSlot = { day: number; slot: number }

/**
 * The open repeat, in the right panel, on the day it was clicked (Travel
 * features 9, part 11). It is drawn as an activity is, and its lines save to
 * the repeat: for every day, or as "Changes for" says. Done is always that
 * day's alone. From Trip settings' Repeats it opens on no day, and has no Done.
 */
export function RepeatPanel({ id }: { id: string }) {
  const { page, repeats } = useTrip()
  const at = readRunId(id)
  const repeat = repeatsOf(page).find((each) => each.id === (at?.repeatId ?? id))
  const [scope, setScope] = React.useState<Scope>("every")
  const [picked, setPicked] = React.useState<number[]>([])
  if (!repeat) return <EmptyRecord title="Activity" icon={<SquareMousePointerIcon />} line="No activity is open." hideLabel="Hide the activity" />
  const plan = repeats.plans.get(repeat.id)
  const run = (at && plan?.runs.find((each) => each.day === at.day && each.slot === at.slot)) || null
  const out = (at && plan?.leftOut.find((each) => each.day === at.day && each.slot === at.slot)) || null
  // For every day its lines show the repeat's own time, and for this day the day's.
  const card = repeatCard(repeat, run, 0, run && !onlyTimes(scope) ? ruleTime(repeat.rule, run.day, run.slot, page.trip.startDate) : run)
  return (
    <RepeatSaves card={card} scope={scope} picked={picked}>
      <OpenRepeat card={card} scope={scope} onScope={setScope} picked={picked} onPicked={setPicked} notOn={out && at ? { at, out } : null} />
    </RepeatSaves>
  )
}

/** Inside `RepeatSaves`, so the name saves to the repeat too. */
function OpenRepeat({
  card,
  scope,
  onScope,
  picked,
  onPicked,
  notOn,
}: {
  card: RepeatCard
  scope: Scope
  onScope: (scope: Scope) => void
  picked: readonly number[]
  onPicked: (days: number[]) => void
  notOn: { at: DayAndSlot; out: LeftOut } | null
}) {
  const { typesById, readOnly } = useTrip()
  const { repeat, run } = card
  const { setDays } = useRepeatActions()
  const actionsOf = useRepeatCardActions()
  const rename = useRename(card.id)
  const [writeTips, writingTips] = useAddTips(() => addRepeatTips(repeat.id))
  const tick = useDoneTick(card.done, run ? () => setDays(repeat.id, [run], { done: !card.done }) : undefined)
  const actions = actionsOf(card, tick)
  return (
    <OwnCover url={repeat.photoUrl}>
      <RecordFrame
        avatar={<ActivityTypeIcon type={typeOf(card, typesById)} />}
        title={card.title}
        status={run ? doneStatus(tick.done) : undefined}
        hideLabel="Hide the activity"
        onRename={readOnly || onlyTimes(scope) ? undefined : rename}
        body={
          <>
            {notOn ? <NotOnDay repeat={repeat} {...notOn} /> : null}
            <RepeatDetails card={card} done={tick.done} onDone={tick.press} scope={scope} onScope={onScope} picked={picked} onPicked={onPicked} />
            <RepeatDaysPart card={card} />
            {/* Drawn again for each day, since the ticks and the notes under them are that day's. */}
            <RepeatNotes key={card.id} card={card} readOnly={onlyTimes(scope)} writing={writingTips} />
          </>
        }
        footer={
          readOnly ? undefined : (
            <RecordFooter
              kind="travel-repeat"
              defaults={["done", "tips"]}
              label="More for this repeat"
              // Its notes are for every day, so they can't be added to while one day's are being changed.
              actions={onlyTimes(scope) ? actions : withTips(actions, writingTips, () => void writeTips())}
            />
          )
        }
      />
    </OwnCover>
  )
}

/** "Not on Day 9: a public holiday", with the way back, behind the header's dot, which turns orange. */
function NotOnDay({ repeat, at, out }: { repeat: Repeat; at: DayAndSlot; out: LeftOut }) {
  const { readOnly } = useTrip()
  const actions = useRepeatActions()
  // Taken off by hand or made a card of its own, rather than left out for the kind of day it is.
  const byHand = out.why === "hand" || out.why === "card"
  return (
    <RecordNotice>
      <span>
        Not on Day {at.day}: {whyWords(out)}
      </span>
      {readOnly ? null : (
        <button
          type="button"
          className="w-fit cursor-pointer rounded-sm underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => (actions.busy ? undefined : void actions.setDays(repeat.id, [at], byHand ? { skip: null } : { shown: true }))}
        >
          {byHand ? "Put back" : "Show anyway"}
        </button>
      )}
    </RecordNotice>
  )
}
