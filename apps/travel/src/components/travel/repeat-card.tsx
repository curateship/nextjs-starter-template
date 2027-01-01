import * as React from "react"
import { RepeatIcon } from "lucide-react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { useRepeatActions } from "@/components/travel/repeat-actions"
import { ClashChoices, clashLine, useFindClash, type Clash } from "@/components/travel/repeat-clash"
import { EVERY_DAY, RepeatFields, type RepeatDays } from "@/components/travel/repeat-fields"
import { useTrip } from "@/components/travel/trip-context"
import type { Activity } from "@/lib/api/travel/trips"
import { newRule, picksDays } from "@/lib/travel/repeat-rules"
import type { ClashDays } from "@/lib/travel/repeat-schemas"
import { NEW_REPEAT, planRepeats, type Repeat } from "@/lib/travel/repeats"
import { DAY_PART_LABEL } from "@/lib/travel/rules"

/** Repeat on an activity's right-click (Travel features 9, part 108). */
export const repeatAction = (activity: Activity): RecordAction => ({
  tick: "repeat",
  label: "Repeat",
  icon: RepeatIcon,
  view: (dropdown) => <RepeatCardView activity={activity} dropdown={dropdown} />,
})

/**
 * Which days, then the clash question. The card itself becomes its own day of
 * the repeat, with everything it has.
 */
function RepeatCardView({ activity, dropdown }: { activity: Activity; dropdown: ActionView }) {
  const { page, repeats } = useTrip()
  const actions = useRepeatActions()
  const findClash = useFindClash()
  const { day, startTime, durationMinutes, mustDo, dayPart } = activity
  // A repeat has neither, so it says so of a card that does.
  const lost = [mustDo ? "Must do" : null, dayPart && !startTime ? DAY_PART_LABEL[dayPart] : null].filter(Boolean).join(" or ")
  const [picked, setPicked] = React.useState<RepeatDays>(EVERY_DAY)
  const [clash, setClash] = React.useState<Clash | null>(null)

  async function make(answer?: ClashDays) {
    const rule = newRule({ startTime, durationMinutes }, picked)
    const draft: Repeat = { ...NEW_REPEAT, ...activity, seriesId: activity.id, rule, photos: [], days: [] }
    if (!answer) {
      const found = findClash(draft, day)
      if (found) {
        setClash(found)
        return
      }
    }
    const { runs, leftOut } = planRepeats([draft], repeats.facts).get(draft.id)!
    const shown = day !== null && !picksDays(rule) && (leftOut.some((each) => each.day === day) || !runs.some((run) => run.day === day))
    const { kind, weekdays, everyOther, every, perWeek, from, to, after } = rule
    const ok = await actions.fromCard({ activityId: activity.id, rule: { kind, weekdays, everyOther, every, perWeek, from, to, after }, shown, days: answer }, day)
    if (ok) dropdown.onClose()
    else setClash(null)
  }

  if (clash) {
    return (
      <DropdownView title={clashLine(clash)} busy={actions.busy} holdOpen onLeave={() => setClash(null)}>
        <ClashChoices clash={clash} busy={actions.busy} onPick={(days) => void make(days)} />
      </DropdownView>
    )
  }
  return (
    <DropdownView
      title={`Repeat ${activity.title}`}
      tip={[`It keeps everything it has${day === null ? "" : ` and stays on Day ${day}`}.`, lost && `${lost} doesn't repeat.`].filter(Boolean).join(" ")}
      back={dropdown.back}
      busy={actions.busy}
      onLeave={dropdown.onLeave}
      onSubmit={() => void make()}
      footer={<FormButtons submitLabel="Repeat" busy={actions.busy} onCancel={dropdown.onLeave} />}
    >
      <RepeatFields id="repeat-card" value={picked} trip={page.trip} startDay={day ?? 1} onChange={(next) => next && setPicked(next)} />
    </DropdownView>
  )
}
