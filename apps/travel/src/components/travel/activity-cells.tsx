import * as React from "react"

import { TextBox } from "@/components/shared/property-text-row"
import { NoneCell } from "@/components/shared/table-cells"
import { LockedMark } from "@/components/travel/activity-card"
import { CostField, TimeFields } from "@/components/travel/activity-details"
import { TimeItems } from "@/components/travel/card-menu"
import { CellButton, PickCell, renameBox, RenameButton, RenameCell, TypeCell } from "@/components/travel/cells"
import { NO_TYPE } from "@/components/travel/record-lines"
import { RunTicks } from "@/components/travel/repeat-details"
import { onlyTimes, RepeatSaves, SCOPE_LABEL, type Scope } from "@/components/travel/repeat-saving"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon, TypeChip } from "@/components/travel/type-icon"
import { useSaveActivity } from "@/components/travel/use-save-activity"
import { Chip } from "@/components/crm/crm-table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Activity } from "@/lib/api/travel/trips"
import { formatWhen } from "@/lib/travel/board"
import { isRepeatCard, repeatCard, type RepeatCard } from "@/lib/travel/repeat-cards"
import { ruleTime } from "@/lib/travel/repeats"
import { ACTIVITY_NAME_MAX, formatMoney } from "@/lib/travel/rules"

/**
 * The cells of a trip's List tab (Travel trips 4, part 9). A card's save as its
 * panel's lines do. A repeat's ask which days first, as "Changes for" in its
 * panel does, and only its time can differ on one day.
 */

/** What everything but the time of a repeat can change for. */
const WHOLE: readonly Scope[] = ["every", "from"]
const TIMES: readonly Scope[] = ["every", "day", "from", "days"]

/** A repeat's value, whose box has "Changes for" over the field. */
function RepeatCell({
  card,
  label,
  scopes = WHOLE,
  trigger,
  children,
  field,
}: {
  card: RepeatCard
  label: string
  scopes?: readonly Scope[]
  trigger?: React.ReactElement
  children?: React.ReactNode
  /** Drawn inside `RepeatSaves`, so it saves to the days picked. */
  field: (card: RepeatCard, close: () => void) => React.ReactNode
}) {
  const { page } = useTrip()
  const { repeat, run } = card
  const [scope, setScope] = React.useState<Scope>("every")
  const [picked, setPicked] = React.useState<number[]>([])
  const id = React.useId()
  // For every day the field holds the repeat's own time, and for this day the day's, as in the panel.
  const shown = repeatCard(repeat, run, 0, run && !onlyTimes(scope) ? ruleTime(repeat.rule, run.day, run.slot, page.trip.startDate) : run)
  return (
    // Round the cell and not inside its box, so a clash can still be asked about once the box has shut.
    <RepeatSaves card={shown} scope={scope} picked={picked}>
      <PickCell
        label={label}
        trigger={trigger}
        onOpen={() => setScope("every")}
        box={(close) => (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
            {run ? (
              <div className="grid gap-1.5">
                <Label htmlFor={id}>Changes for</Label>
                <Select
                  value={scope}
                  onValueChange={(next) => {
                    setScope(next as Scope)
                    if (next === "days") setPicked([run.day])
                  }}
                >
                  <SelectTrigger id={id} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {scopes.map((each) => (
                      <SelectItem key={each} value={each}>
                        {SCOPE_LABEL[each]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {scope === "days" && run ? <RunTicks card={shown} picked={picked} onPicked={setPicked} /> : null}
            <React.Fragment key={scope}>{field(shown, close)}</React.Fragment>
          </div>
        )}
      >
        {children}
      </PickCell>
    </RepeatSaves>
  )
}

/** Renames a card or a repeat from its row, after its name. */
export function ActivityNameCell({ activity }: { activity: Activity | RepeatCard }) {
  if (!isRepeatCard(activity)) return <CardName activity={activity} />
  const label = `Name of ${activity.title}`
  return (
    <RepeatCell card={activity} label={label} trigger={<RenameButton label={label} />} field={(card, close) => <RepeatName card={card} close={close} />} />
  )
}

function CardName({ activity }: { activity: Activity }) {
  const [save] = useSaveActivity(activity.id)
  return <RenameCell name={activity.title} maxLength={ACTIVITY_NAME_MAX} onSave={(title) => void save({ title })} />
}

function RepeatName({ card, close }: { card: RepeatCard; close: () => void }) {
  const [save] = useSaveActivity(card.id)
  return <TextBox {...renameBox({ name: card.title, maxLength: ACTIVITY_NAME_MAX, close, onSave: (title) => void save({ title }) })} focus={false} />
}

/** The day's times to pick from (Travel features 9, part 58). The row goes to its new place as it saves. */
export function TimeCell({ activity, readOnly }: { activity: Activity | RepeatCard; readOnly: boolean }) {
  const when = formatWhen(activity)
  if (readOnly) return when ?? <NoneCell />
  const label = `Time of ${activity.title}: ${when ?? "None"}`
  const words = (
    <>
      {when ?? <NoneCell />}
      <LockedMark card={activity} />
    </>
  )
  if (!isRepeatCard(activity)) return <CardTime activity={activity} label={label} words={words} />
  return (
    <RepeatCell card={activity} label={label} scopes={TIMES} field={(card) => <RepeatTime card={card} />}>
      {words}
    </RepeatCell>
  )
}

function CardTime({ activity, label, words }: { activity: Activity; label: string; words: React.ReactNode }) {
  const [save, busy] = useSaveActivity(activity.id)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <CellButton disabled={busy} aria-label={label} className="tabular-nums">
          {words}
        </CellButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[min(60vh,24rem)] min-w-40">
        <TimeItems activity={activity} onPick={(startTime) => (startTime === activity.startTime ? undefined : void save({ startTime }))} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function RepeatTime({ card }: { card: RepeatCard }) {
  const [save] = useSaveActivity(card.id)
  return <TimeFields activity={card} save={save} />
}

/** The type as the chip it has everywhere, a repeat's in the colour it was given. */
export function ActivityTypeCell({ activity, readOnly }: { activity: Activity | RepeatCard; readOnly: boolean }) {
  const { typesById } = useTrip()
  const type = typeOf(activity, typesById)
  const chip = type ? <TypeChip type={type} /> : <Chip muted>None</Chip>
  if (readOnly) return chip
  if (!isRepeatCard(activity)) return <CardType activity={activity} />
  return (
    <RepeatCell card={activity} label={`Type of ${activity.title}: ${type?.name ?? "None"}`} field={(card, close) => <RepeatType card={card} close={close} />}>
      {chip}
    </RepeatCell>
  )
}

function CardType({ activity }: { activity: Activity }) {
  const { page, typesById } = useTrip()
  const [save] = useSaveActivity(activity.id)
  return <TypeCell title={activity.title} type={typeOf(activity, typesById)} types={page.types} onPick={(typeId) => save({ typeId })} />
}

function RepeatType({ card, close }: { card: RepeatCard; close: () => void }) {
  const { page } = useTrip()
  const [save] = useSaveActivity(card.id)
  const id = React.useId()
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Type</Label>
      <Select
        value={card.typeId ?? NO_TYPE}
        onValueChange={(next) => {
          close()
          void save({ typeId: next === NO_TYPE ? null : next })
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_TYPE}>None</SelectItem>
          {page.types.map((type) => (
            <SelectItem key={type.id} value={type.id}>
              <span className="flex items-center gap-2">
                <ActivityTypeIcon type={type} />
                {type.name}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** The cost in the trip's one currency. */
export function CostCell({ activity, readOnly }: { activity: Activity | RepeatCard; readOnly: boolean }) {
  const { page } = useTrip()
  const words = activity.costCents === null ? null : formatMoney(activity.costCents, page.trip.currency)
  if (readOnly) return words ?? <NoneCell />
  const label = `Cost of ${activity.title}: ${words ?? "None"}`
  const shown = words ?? <NoneCell />
  if (!isRepeatCard(activity)) {
    return (
      <PickCell label={label} box={() => <CostField activity={activity} labelled />}>
        {shown}
      </PickCell>
    )
  }
  return (
    <RepeatCell card={activity} label={label} field={(card) => <CostField activity={card} labelled />}>
      {shown}
    </RepeatCell>
  )
}
