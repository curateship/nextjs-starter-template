import * as React from "react"

import { dayLabel } from "@/components/travel/new-activity"
import { SavingInput } from "@/components/travel/saving-fields"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { Label } from "@/components/ui/label"
import { Meter } from "@/components/ui/meter"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { saveTrip } from "@/lib/api/travel/trips"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { spendingByType, tripTotals } from "@/lib/travel/budget"
import { MONEY_VIEW_KEY } from "@/lib/travel/panel-keys"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { formatMoney, parseMoney } from "@/lib/travel/rules"
import { showErrorToast } from "@/lib/toast/error-toast"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** Saves one change to the trip, then reloads it. False when it was refused. */
export function useSaveTrip() {
  const { page, refresh } = useTrip()
  const [run] = useAsyncAction(getTravelErrorMessage)
  return React.useCallback(
    (patch: Omit<Parameters<typeof saveTrip>[0], "tripId">) =>
      run(async () => {
        await saveTrip({ tripId: page.trip.id, ...patch })
        await refresh()
      }),
    [page.trip.id, refresh, run]
  )
}

const MONEY_VIEWS = ["day", "type"] as const

/**
 * The trip's money (task part 28), in the Budget block: the total of every
 * cost on its days against a budget typed here, and a line per day, or per
 * activity type (More Travel features part 13; Tyler: "Switch: day or type").
 * The two tabs are remembered in this browser. On the trip page, pressing a
 * type's line shows its cards and pressing a day's goes to that day (Travel
 * features 6, part 14). `editable` is false when the note can't be written in,
 * so the budget can't be typed either.
 */
export function BudgetMoney({ editable = true }: { editable?: boolean }) {
  const { page, readOnly, showCosts } = useTrip()
  const { trip } = page
  const saveTripPatch = useSaveTrip()
  const { total, perDay, perType, ideas } = tripTotals(trip.days, page.activities)
  const [view, setView] = useRememberedChoice(MONEY_VIEW_KEY, "day", MONEY_VIEWS)
  const money = (cents: number) => formatMoney(cents, trip.currency)
  const over = trip.budgetCents !== null && total > trip.budgetCents
  // A description and a trip note can each hold one, so each input has its own id.
  const inputId = React.useId()

  return (
    // Sized by its own width (`@container/budget`), since it sits in the trip's narrow left panel as often as in a
    // wide note (Travel polish part 22). The block's tile is capped in height, so a long trip's days scroll here.
    <div className="@container/budget min-h-0 overflow-y-auto">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-4">
        {trip.budgetCents !== null ? (
          <Meter
            value={total}
            max={trip.budgetCents}
            label="Spent of the budget"
            valueText={`${money(total)} of ${money(trip.budgetCents)}`}
            tone={over ? "critical" : "default"}
          />
        ) : null}
        {over ? (
          <p className="m-0! text-sm text-destructive">{money(total - trip.budgetCents!)} over the budget.</p>
        ) : null}
        <div className="grid gap-2">
          <Label htmlFor={inputId}>Budget ({trip.currency})</Label>
          <SavingInput
            id={inputId}
            disabled={readOnly || !editable}
            inputMode="decimal"
            value={trip.budgetCents === null ? "" : money(trip.budgetCents)}
            placeholder="No budget"
            className="bg-background"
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
        </div>
        {/* As wide as the block and no wider, so a narrow panel never pushes the switch past its edge. */}
        <Tabs value={view} onValueChange={(next) => setView(next as (typeof MONEY_VIEWS)[number])} className="min-w-0">
          <TabsList aria-label="Show the money" className="w-full min-w-0">
            {/* "Day" and "Type" when narrow, so neither is cut to "B.". */}
            <TabsTrigger value="day" className="min-w-0 flex-1 px-1 text-xs @[12rem]/budget:px-3 @[12rem]/budget:text-sm">
              <span className="truncate">
                <span className="hidden @[12rem]/budget:inline">By </span>
                <span className="capitalize @[12rem]/budget:normal-case">day</span>
              </span>
            </TabsTrigger>
            <TabsTrigger value="type" className="min-w-0 flex-1 px-1 text-xs @[12rem]/budget:px-3 @[12rem]/budget:text-sm">
              <span className="truncate">
                <span className="hidden @[12rem]/budget:inline">By </span>
                <span className="capitalize @[12rem]/budget:normal-case">type</span>
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {/* Narrow, each day's name sits over its money, right-aligned; with room, side by side. */}
        <dl className="m-0! grid grid-cols-[minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs @[12rem]/budget:grid-cols-[minmax(0,1fr)_auto]">
          {view === "day" ? (
            perDay.map((cents, index) => (
              <React.Fragment key={index}>
                <dt className="min-w-0 text-muted-foreground">
                  <CostLine onPress={showCosts && (() => showCosts.day(index + 1))}>
                    <span className="truncate">{dayLabel(index + 1, trip.startDate)}</span>
                  </CostLine>
                </dt>
                <dd className="m-0! text-right tabular-nums">{cents ? money(cents) : "–"}</dd>
              </React.Fragment>
            ))
          ) : total === 0 ? (
            <div className="col-span-full text-muted-foreground">No costs on the trip's days yet.</div>
          ) : (
            spendingByType(perType, page.types).map(({ type, cents }) => (
              <React.Fragment key={type?.id ?? "other"}>
                <dt className="min-w-0 text-muted-foreground">
                  <CostLine onPress={showCosts && (() => showCosts.type(type?.id ?? null))}>
                    <ActivityTypeIcon type={type} className="size-3" />
                    <span className="truncate">{type?.name ?? "Other"}</span>
                  </CostLine>
                </dt>
                <dd className="m-0! text-right tabular-nums">{money(cents)}</dd>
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
    </div>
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
