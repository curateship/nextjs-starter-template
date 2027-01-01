import * as React from "react"
import { WalletIcon } from "lucide-react"

import { SavingInput } from "@/components/travel/saving-fields"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useTripAction } from "@/components/travel/use-trip-action"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { BlockHeadingContext, useBlockMenu } from "@/components/shared/notes/block-card"
import { Label } from "@/components/ui/label"
import { Meter } from "@/components/ui/meter"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { saveTrip } from "@/lib/api/travel/trips"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { repeatCosts, repeatCostWords, spendingByType, tripTotals } from "@/lib/travel/budget"
import { todaysDay } from "@/lib/travel/dates"
import { MONEY_VIEW_KEY } from "@/lib/travel/panel-keys"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { formatMoney, parseMoney } from "@/lib/travel/rules"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { showErrorToast } from "@/lib/toast/error-toast"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** Saves one change to the trip, then reloads it. False when it was refused. */
export function useSaveTrip() {
  const { page, refreshTrip } = useTrip()
  const [run] = useTripAction(getTravelErrorMessage)
  return React.useCallback(
    (patch: Omit<Parameters<typeof saveTrip>[0], "tripId">) =>
      run(async () => {
        await saveTrip({ tripId: page.trip.id, ...patch })
        await refreshTrip()
      }),
    [page.trip.id, refreshTrip, run]
  )
}

const MONEY_VIEWS = ["day", "type"] as const

const BUDGET_BOX = '[data-slot="scroll-area-viewport"]'
const showToday = tickedRowRef(BUDGET_BOX)

/**
 * The ref for today's line: By day opens with it in the middle (Travel polish
 * 7, part 10). Once only, as soon as the block has a height, since it is drawn
 * before its note is on the page and while a phone shows another panel. After
 * that nothing moves the list but the reader.
 */
function openOnToday(row: HTMLElement) {
  const box = row.closest<HTMLElement>(BUDGET_BOX)
  if (!box) return
  const observer = new ResizeObserver(() => {
    if (!box.clientHeight) return
    observer.disconnect()
    showToday(row)
  })
  observer.observe(box)
  return () => observer.disconnect()
}

/**
 * The trip's money (task part 28), in the Budget block: the total of every
 * cost on its days against the trip's budget, or on its own while no budget is
 * set (Travel polish 6, part 9), and a line per day, or per
 * activity type (More Travel features part 13; Tyler: "Switch: day or type").
 * The two tabs are remembered in this browser. On the trip page, pressing a
 * type's line shows its cards and pressing a day's goes to that day (Travel
 * features 6, part 14). The budget itself is typed from the block's ⋮.
 * `editable` is false when the note can't be written in, so it isn't offered.
 */
export function BudgetMoney({ editable = true }: { editable?: boolean }) {
  const dayLabel = useDayLabel()
  const { page, repeats, readOnly, showCosts } = useTrip()
  const { trip } = page
  const { entries, lines } = repeatCosts(repeats.cards)
  const { total, perDay, perType, ideas } = tripTotals(trip.days, [...page.activities, ...entries])
  // The type a cost is added up under: its own, or Other when it has none or it was removed, as `spendingByType` has it.
  const other = page.types.find((type) => type.builtin === "other")?.id ?? null
  const typeRow = (typeId: string | null) => (page.types.some((type) => type.id === typeId) ? typeId : other)
  const today = todaysDay(trip)
  const [view, setView] = useRememberedChoice(MONEY_VIEW_KEY, "day", MONEY_VIEWS)
  const money = (cents: number) => formatMoney(cents, trip.currency)
  const over = trip.budgetCents !== null && total > trip.budgetCents
  const spent =
    trip.budgetCents === null
      ? null
      : `${money(total)} of ${money(trip.budgetCents)}${over ? "" : `, ${money(trip.budgetCents - total)} left`}`

  // Sized by its own width (`@container/budget`), since it sits in the trip's narrow left panel as often as in a
  // wide note (Travel polish part 22). The block's tile is capped in height, so a long trip's days scroll here.
  return (
    <>
      <BudgetOption offered={editable && !readOnly} />
      <ScrollArea className="@container/budget flex min-h-0 flex-col" viewportClassName="min-h-0">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-4">
          {trip.budgetCents !== null && spent !== null ? (
            <div className="grid gap-1.5">
              <Meter value={total} max={trip.budgetCents} label="Spent of the budget" valueText={spent} tone={over ? "critical" : "default"} />
              {/* Hidden from a screen reader, which hears it from the bar (Travel polish 8, part 16). */}
              <p aria-hidden className="m-0! text-sm tabular-nums">
                {spent}
              </p>
            </div>
          ) : total > 0 ? (
            <p className="m-0! flex flex-wrap justify-between gap-x-3 text-sm">
              <span>Total</span>
              <span className="font-medium tabular-nums">{money(total)}</span>
            </p>
          ) : null}
          {over ? (
            <p className="m-0! text-sm text-destructive">{money(total - trip.budgetCents!)} over the budget.</p>
          ) : null}
          {/* Underlined (Tyler, 19 Dec 2026: "turn this into underline tab"), the line on a divider as wide as the block. */}
          <div className="-mx-4 flex h-10 items-stretch border-b px-3">
            <DashboardTabs
              style="underline"
              className="my-0"
              value={view}
              onValueChange={(next) => setView(next as (typeof MONEY_VIEWS)[number])}
              tabs={MONEY_VIEWS.map((value) => ({ value, label: <MoneyViewLabel name={value} /> }))}
            />
          </div>
          {/* Narrow, each day's name sits over its money, right-aligned; with room, side by side. */}
          <dl className="m-0! grid grid-cols-[minmax(0,1fr)] gap-x-3 text-sm @[12rem]/budget:auto-rows-[minmax(2.25rem,auto)] @[12rem]/budget:items-center @[12rem]/budget:grid-cols-[minmax(0,1fr)_auto]">
            {view === "day" ? (
              perDay.map((cents, index) => (
                <React.Fragment key={index}>
                  <dt ref={index + 1 === today ? openOnToday : undefined} className="min-w-0 text-muted-foreground">
                    <CostLine onPress={showCosts && (() => showCosts.day(index + 1))}>
                      <span className="truncate">{dayLabel(index + 1, trip.startDate, today)}</span>
                    </CostLine>
                  </dt>
                  <dd className={cn("m-0! text-right tabular-nums", !cents && "text-muted-foreground")}>{cents ? money(cents) : "None"}</dd>
                </React.Fragment>
              ))
            ) : total === 0 ? (
              <div className="col-span-full text-muted-foreground">No costs on the trip's days yet.</div>
            ) : (
              spendingByType(perType, page.types).map(({ type, cents }) => (
                <React.Fragment key={type?.id ?? "other"}>
                  <dt className="min-w-0 text-muted-foreground">
                    <CostLine onPress={showCosts && (() => showCosts.type(type?.id ?? null))}>
                      <ActivityTypeIcon type={type} />
                      <span className="truncate">{type?.name ?? "Other"}</span>
                    </CostLine>
                  </dt>
                  <dd className="m-0! text-right tabular-nums">{money(cents)}</dd>
                  {/* Each repeat with a cost under its type: "Gym, $12 × 94 days = $1,128" (Travel features 9, part 28). */}
                  {lines
                    .filter((line) => typeRow(line.typeId) === (type?.id ?? null))
                    .map((line) => (
                      <dd key={line.id} className="col-span-full m-0! pl-5.5 text-xs text-muted-foreground tabular-nums">
                        {line.title}, {repeatCostWords(line, money)}
                      </dd>
                    ))}
                </React.Fragment>
              ))
            )}
            {ideas ? (
              <>
                <dt className="truncate text-muted-foreground">Ideas, not counted</dt>
                <dd className="m-0! text-right text-muted-foreground tabular-nums">{money(ideas)}</dd>
              </>
            ) : null}
          </dl>
        </div>
      </ScrollArea>
    </>
  )
}

/** "By day", or "Day" when the block is narrow, so both tabs fit. */
function MoneyViewLabel({ name }: { name: string }) {
  return (
    <span>
      <span className="hidden @[12rem]/budget:inline">By </span>
      <span className="inline-block capitalize @[12rem]/budget:normal-case">{name}</span>
    </span>
  )
}

/** The saved budget at the end of its row. It reads the trip itself, since an open menu keeps the row it was given. */
function SavedBudget() {
  const { trip } = useTrip().page
  return <span className="text-xs tabular-nums">{trip.budgetCents === null ? "None" : formatMoney(trip.budgetCents, trip.currency)}</span>
}

/**
 * Budget in the block's ⋮ (Tyler, 19 Dec 2026: "the budget option should be
 * moved here"), which opens a small box under the ⋮ to type it in, as a row in
 * Trip settings does. Leaving the box or Enter saves it, and Escape doesn't.
 */
function BudgetOption({ offered }: { offered: boolean }) {
  const { trip } = useTrip().page
  const saveTripPatch = useSaveTrip()
  const heading = React.useContext(BlockHeadingContext)
  const [open, setOpen] = React.useState(false)
  // The block's ⋮, which the box hangs from and gives focus back to.
  const more = React.useRef<HTMLElement>(null)
  const escaped = React.useRef(false)
  const inputId = React.useId()

  useBlockMenu(
    offered
      ? [
          {
            label: "Budget",
            icon: <WalletIcon className="size-4" />,
            end: <SavedBudget />,
            onSelect: () => {
              more.current = heading?.actions?.parentElement?.querySelector<HTMLElement>('[aria-haspopup="menu"]') ?? null
              escaped.current = false
              setOpen(true)
            },
          },
        ]
      : undefined
  )

  return (
    // Modal, so the menu handing focus back to the ⋮ as it goes doesn't shut the box it has just opened.
    <Popover
      modal
      open={open && offered}
      onOpenChange={(next) => {
        // Leaving a field saves it, so closing first leaves the field being typed in.
        if (!next && !escaped.current && document.activeElement instanceof HTMLElement) document.activeElement.blur()
        setOpen(next)
      }}
    >
      <PopoverAnchor virtualRef={more as React.RefObject<HTMLElement>} />
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-label="Budget"
        className="grid w-60 gap-2 p-3"
        onEscapeKeyDown={() => {
          escaped.current = true
        }}
        onCloseAutoFocus={() => more.current?.focus()}
      >
        <Label htmlFor={inputId}>Budget ({trip.currency})</Label>
        <SavingInput
          id={inputId}
          inputMode="decimal"
          value={trip.budgetCents === null ? "" : formatMoney(trip.budgetCents, trip.currency)}
          placeholder="No budget"
          putBack
          onSave={(next) => {
            if (!next.trim()) return saveTripPatch({ budgetCents: null })
            const cents = parseMoney(next)
            if (cents === null) {
              showErrorToast("Type the budget as a number, such as 2000.")
              return Promise.resolve(false)
            }
            return saveTripPatch({ budgetCents: cents })
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/** A line's name: a button on the trip page, plain words where there is no board to show its cards on. */
function CostLine({ onPress, children }: { onPress: (() => void) | undefined; children: React.ReactNode }) {
  const look = "flex max-w-full min-w-0 items-center gap-1.5"
  if (!onPress) return <span className={look}>{children}</span>
  return (
    <button type="button" onClick={onPress} className={cn(look, "cursor-pointer rounded-sm text-left hover:text-foreground hover:underline", focusRingInset)}>
      {children}
    </button>
  )
}
