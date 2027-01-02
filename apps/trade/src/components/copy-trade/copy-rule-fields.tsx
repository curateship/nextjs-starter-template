import * as React from "react"
import { ChevronRightIcon } from "lucide-react"

import { DropdownView } from "@/components/shared/dropdown-view"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  COIN_CHOICE_LABELS,
  COIN_CHOICES,
  SIZE_CHOICE_LABELS,
  SIZE_CHOICES,
  typedNumber,
  type RulesForm,
} from "@/lib/copy-trade/copy-form"
import type { CopyMoney } from "@/lib/copy-trade/copies"
import { focusRingInset } from "@/lib/layout/focus-ring"
import {
  allowanceWords,
  COPY_ADDS,
  COPY_ADDS_LABELS,
  COPY_PART_SALES,
  COPY_PART_SALES_LABELS,
  COPY_SIDE_LABELS,
  COPY_SIDES,
  type CopySettings,
} from "@/lib/trade/copy/copy-rules"
import { cn } from "@/lib/utils"

/**
 * The boxes a copy's choices are typed in, drawn the same for a new copy, a
 * running one and a set of trade rules. The choices that are seldom changed
 * wait on two pages behind the first, each with its value on the row.
 */

export type RulePage = "main" | "trades" | "limits"

/** Which page holds the box a send was refused for. */
const PAGE_OF: Partial<Record<keyof CopySettings, RulePage>> = {
  side: "trades",
  minTraderUsd: "trades",
  coins: "trades",
  coinsOut: "trades",
  maxLeverage: "limits",
  priceAllowance: "limits",
  lossLimitUsd: "limits",
  tradesPerDay: "limits",
}
export const rulePageOf = (field: keyof CopySettings): RulePage => PAGE_OF[field] ?? "main"

export type RuleBoxes = {
  form: RulesForm
  /** The box that was refused, or null. */
  wrong: keyof CopySettings | null
  update: (change: Partial<RulesForm>) => void
  /** The coins are typed to the end, for a form that saves by itself. */
  onCoinsTyped?: () => void
}

/** The page shown, and the keyboard back on the row a page was opened from. */
export function useRulePages() {
  const [page, setPage] = React.useState<RulePage>("main")
  const mainRef = React.useRef<HTMLDivElement>(null)
  const cameFrom = React.useRef<RulePage | null>(null)
  React.useEffect(() => {
    if (page !== "main") cameFrom.current = page
    else if (cameFrom.current) {
      mainRef.current?.querySelector<HTMLElement>(`[data-page="${cameFrom.current}"]`)?.focus()
      cameFrom.current = null
    }
  }, [page])
  return { page, setPage, mainRef }
}

/** Size, adds, part sales, the most at once, the practice bell, and the rows to the two pages. */
export function RuleMainFields({
  form,
  wrong,
  update,
  money,
  onOpen,
}: RuleBoxes & {
  /** The money in the wallet picked. Left out for a set of trade rules, which has no wallet. */
  money?: CopyMoney
  onOpen: (page: RulePage) => void
}) {
  const id = React.useId()
  const inPercent = form.sizeIn === "percent"
  const sizeWrong = wrong === "dollarsPerTrade" || wrong === "percentPerTrade"
  const leverage = typedNumber(form.maxLeverage)
  return (
    <>
      <div className="grid gap-2">
        <FieldLabel
          htmlFor={`${id}-size`}
          hint="What one buy puts into yours. A percent is of what your wallet is worth at that moment, open trades included."
        >
          Size of each trade
        </FieldLabel>
        <div className="flex min-w-0 gap-2">
          <Input
            id={`${id}-size`}
            inputMode="decimal"
            autoComplete="off"
            className="min-w-0 flex-1"
            value={inPercent ? form.percent : form.dollars}
            aria-invalid={sizeWrong || undefined}
            onChange={(event) => update(inPercent ? { percent: event.target.value } : { dollars: event.target.value })}
          />
          <Select value={form.sizeIn} onValueChange={(sizeIn) => update({ sizeIn: sizeIn as RulesForm["sizeIn"] })}>
            <SelectTrigger aria-label="What the size is counted in" className="w-auto shrink-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SIZE_CHOICES.map((choice) => (
                <SelectItem key={choice} value={choice}>
                  {SIZE_CHOICE_LABELS[choice]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <PickField
        label="When the trader adds"
        hint="Stay the same buys once, as the trader opens. Buy again puts the same size in on every add."
        value={form.adds}
        options={COPY_ADDS}
        labels={COPY_ADDS_LABELS}
        onPick={(adds) => update({ adds })}
      />
      <PickField
        label="When the trader sells part"
        hint="Sell the same share sells half of yours when they sell half. Either way, all of yours goes when they are out."
        value={form.partSales}
        options={COPY_PART_SALES}
        labels={COPY_PART_SALES_LABELS}
        onPick={(partSales) => update({ partSales })}
      />
      <TypedField
        label="Most in copied positions at once"
        hint="In dollars, for one copy. A trade that would take it past this is skipped."
        value={form.maxOpen}
        wrong={wrong === "maxOpenUsd"}
        onChange={(maxOpen) => update({ maxOpen })}
      />
      {money === "real" ? null : (
        <div className="grid gap-1">
          <TickField
            label="Bell for practice trades"
            hint="The bell says when a practice copy buys and when it sells. It plays no sound."
            on={form.practiceBell}
            onChange={(practiceBell) => update({ practiceBell })}
          />
          {money ? null : <p className="text-xs text-muted-foreground">A copy in a real wallet always rings.</p>}
        </div>
      )}
      <div className="-mx-1 grid border-t pt-2">
        <PageRow
          page="trades"
          label="Which trades"
          value={form.side === "both" ? COIN_CHOICE_LABELS[form.coinChoice] : COPY_SIDE_LABELS[form.side]}
          onOpen={onOpen}
        />
        <PageRow page="limits" label="Limits" value={leverage > 0 ? `Up to ${leverage}x` : "Not set"} onOpen={onOpen} />
      </div>
    </>
  )
}

/** Which trades, or Limits, under a back arrow to the first page. */
export function RulePageView({
  page,
  boxes: { form, wrong, update, onCoinsTyped },
  problem,
  holdOpen,
  onLeave,
}: {
  page: Exclude<RulePage, "main">
  boxes: RuleBoxes
  /** What is wrong with a box on this page, for a form that says it as it is typed. */
  problem?: string | null
  holdOpen: boolean
  onLeave: () => void
}) {
  const wrongHere = problem && wrong && rulePageOf(wrong) === page ? <Problem>{problem}</Problem> : null
  if (page === "trades") {
    return (
      <DropdownView title="Which trades" holdOpen={holdOpen} onLeave={onLeave}>
        <PickField
          label="Copy"
          value={form.side}
          options={COPY_SIDES}
          labels={COPY_SIDE_LABELS}
          onPick={(side) => update({ side })}
        />
        <TypedField
          label="Only trades where the trader puts in at least"
          placeholder="Any amount"
          value={form.minTrader}
          wrong={wrong === "minTraderUsd"}
          onChange={(minTrader) => update({ minTrader })}
        />
        <PickField
          label="Coins"
          value={form.coinChoice}
          options={COIN_CHOICES}
          labels={COIN_CHOICE_LABELS}
          onPick={(coinChoice) => update({ coinChoice })}
        >
          {form.coinChoice === "every" ? null : (
            <Input
              aria-label={form.coinChoice === "only" ? "Coins to copy" : "Coins to leave out"}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="BTC, ETH, SOL"
              value={form.coins}
              aria-invalid={wrong === "coins" || wrong === "coinsOut" || undefined}
              onChange={(event) => update({ coins: event.target.value })}
              onBlur={onCoinsTyped}
              onKeyDown={(event) => {
                if (event.key === "Enter") onCoinsTyped?.()
              }}
            />
          )}
        </PickField>
        {wrongHere}
      </DropdownView>
    )
  }
  const allowance = typedNumber(form.allowance)
  return (
    <DropdownView title="Limits" holdOpen={holdOpen} onLeave={onLeave}>
      <TypedField
        label="Top leverage"
        note="A trade the trader makes with more leverage is skipped."
        value={form.maxLeverage}
        wrong={wrong === "maxLeverage"}
        onChange={(maxLeverage) => update({ maxLeverage })}
      />
      <TypedField
        label="How far the price may move, in every $100"
        note={
          allowance > 0
            ? `A copy is skipped once the price is more than ${allowanceWords(allowance / 100)} worse than the trader's.`
            : undefined
        }
        value={form.allowance}
        wrong={wrong === "priceAllowance"}
        onChange={(next) => update({ allowance: next })}
      />
      <TypedField
        label="Pause after losing"
        note="In dollars. A pause closes nothing."
        placeholder="No limit"
        value={form.lossLimit}
        wrong={wrong === "lossLimitUsd"}
        onChange={(lossLimit) => update({ lossLimit })}
      />
      <TypedField
        label="Most trades a day"
        note="New trades only, from midnight to midnight in Toronto. Adds and sales never count."
        placeholder="No limit"
        value={form.tradesPerDay}
        wrong={wrong === "tradesPerDay"}
        onChange={(tradesPerDay) => update({ tradesPerDay })}
      />
      <TickField
        label="Still sell while paused"
        hint="After you pause it, or it pauses at its loss limit, it sells when the trader sells. It never buys while paused."
        on={form.sellsPaused}
        onChange={(sellsPaused) => update({ sellsPaused })}
      />
      {wrongHere}
    </DropdownView>
  )
}

/** What is wrong with a form that saves by itself. It is not saved until this is gone. */
export function Problem({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="text-xs text-destructive">
      {children}
    </p>
  )
}

function TickField({
  label,
  hint,
  on,
  onChange,
}: {
  label: string
  hint: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  const id = React.useId()
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={on} onCheckedChange={(checked) => onChange(checked === true)} />
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
    </div>
  )
}

function PickField<Value extends string>({
  label,
  hint,
  value,
  options,
  labels,
  onPick,
  children,
}: {
  label: string
  hint?: string
  value: Value
  options: readonly Value[]
  labels: Record<Value, string>
  onPick: (value: Value) => void
  /** A box that belongs to the answer, under it. */
  children?: React.ReactNode
}) {
  const id = React.useId()
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <Select value={value} onValueChange={(next) => onPick(next as Value)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {labels[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {children}
    </div>
  )
}

function PageRow({
  page,
  label,
  value,
  onOpen,
}: {
  page: RulePage
  label: string
  value: string
  onOpen: (page: RulePage) => void
}) {
  return (
    <button
      type="button"
      data-page={page}
      className={cn(
        "flex min-h-8 min-w-0 cursor-pointer items-center gap-2 rounded-md px-1 text-left text-sm hover:bg-muted",
        focusRingInset
      )}
      onClick={() => onOpen(page)}
    >
      <span className="shrink-0">{label}</span>
      <span className="ml-auto truncate text-muted-foreground">{value}</span>
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </button>
  )
}

export function TypedField({
  label,
  hint,
  note,
  placeholder,
  value,
  wrong,
  text = false,
  onChange,
}: {
  label: string
  hint?: string
  note?: string
  placeholder?: string
  value: string
  wrong: boolean
  /** Words, and not a number. */
  text?: boolean
  onChange: (value: string) => void
}) {
  const id = React.useId()
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <Input
        id={id}
        inputMode={text ? undefined : "decimal"}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        aria-invalid={wrong || undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {note ? (
        <p id={`${id}-note`} className="text-xs text-muted-foreground">
          {note}
        </p>
      ) : null}
    </div>
  )
}
