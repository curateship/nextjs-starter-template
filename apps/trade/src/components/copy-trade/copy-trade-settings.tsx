import * as React from "react"
import { CopyPlusIcon, DollarSignIcon, ListOrderedIcon, TagsIcon } from "lucide-react"
import { createPortal } from "react-dom"

import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { MenuViewRow } from "@/components/shared/notes/menu-views"
import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
import { OnOffRow } from "@/components/trade/setting-rows"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getCopyTradeErrorMessage,
  loadSettings,
  saveListRules,
  saveNewCopyChoices,
  switchRealMoney,
} from "@/lib/api/trade/copy-trade"
import type { CopyDefaults } from "@/lib/copy-trade/copy-defaults"
import type { TraderRules } from "@/lib/copy-trade/rules"
import {
  LIST_SETTINGS,
  NEW_COPY_SETTINGS,
  newCopyProblem,
  readNumber,
  shownNumber,
  STYLE_SETTINGS,
  type NumberSetting,
} from "@/lib/copy-trade/settings-fields"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"

type Settings = Awaited<ReturnType<typeof loadSettings>>

/**
 * Copy trade's own rows of Settings in its left ⋮ (Tyler, 1 Jan 2027: "move
 * settings from settings page into 3 panels dashboard 3 dot dropdown"). The
 * three lists of numbers open in the same box, and every number saves by
 * itself. Real money is picked on its row and asks first. All are read as the
 * ⋮ opens. Listening has a tab of its own, in `copy-trade-listening.tsx`.
 */
export function CopyTradeSettingsRows() {
  const { data, error, retry, setData } = useLoad(loadSettings, getCopyTradeErrorMessage)
  const keep = (change: (now: Settings) => Settings) => setData((now) => (now ? change(now) : now))
  const row = (
    look: { id: string; icon: React.ReactNode; label: string },
    view: (data: Settings, leave: () => void) => React.ReactNode
  ) => (
    <MenuViewRow
      id={look.id}
      icon={look.icon}
      label={look.label}
      view={(leave) =>
        data ? (
          view(data, leave)
        ) : (
          <DropdownView title={look.label} onLeave={leave}>
            {error ? <ErrorRow message={error} onRetry={retry} /> : <LoadingRow label="Reading Copy trade's settings" />}
          </DropdownView>
        )
      }
    />
  )
  return (
    <>
      {row({ id: "the-list", icon: <ListOrderedIcon />, label: "The list" }, (now, leave) => (
        <NumbersView
          title="The list"
          tip="Who is ranked in Copy trade. A change counts the next time the table is opened."
          settings={LIST_SETTINGS}
          saved={now.rules}
          onSave={saveListRules}
          onSaved={(change) => keep((was) => ({ ...was, rules: { ...was.rules, ...change } }))}
          onLeave={leave}
        />
      ))}
      {row({ id: "style-labels", icon: <TagsIcon />, label: "Style labels" }, (now, leave) => (
        <NumbersView
          title="Style labels"
          tip="Where the labels under Style start and stop."
          settings={STYLE_SETTINGS}
          saved={now.rules}
          onSave={saveListRules}
          onSaved={(change) => keep((was) => ({ ...was, rules: { ...was.rules, ...change } }))}
          onLeave={leave}
        />
      ))}
      {row({ id: "new-copies", icon: <CopyPlusIcon />, label: "New copies start with" }, (now, leave) => (
        <NumbersView
          title="New copies start with"
          tip="What the Copy dropdown is filled in with, and what Try with practice money uses. Copies already running keep their own."
          settings={NEW_COPY_SETTINGS}
          saved={now.copies}
          problem={newCopyProblem}
          onSave={saveNewCopyChoices}
          onSaved={(change) => keep((was) => ({ ...was, copies: { ...was.copies, ...change } }))}
          onLeave={leave}
        />
      ))}
      <RealMoneyRow
        on={data?.realMoney ?? null}
        onRetry={error ? retry : undefined}
        onSwitched={(realMoney) => keep((was) => ({ ...was, realMoney }))}
      />
    </>
  )
}

/** Numbers that save by themselves, and only the ones that changed. */
function NumbersView<Saved extends TraderRules | CopyDefaults>({
  title,
  tip,
  settings,
  saved: first,
  problem,
  onSave,
  onSaved,
  onLeave,
}: {
  title: string
  tip: string
  settings: NumberSetting<keyof Saved & string>[]
  saved: Saved
  /** What is wrong with the numbers taken together. */
  problem?: (values: Saved) => string | null
  onSave: (change: Partial<Saved>) => Promise<unknown>
  /** So the same box opened again shows what was saved. */
  onSaved: (change: Partial<Saved>) => void
  onLeave: () => void
}) {
  const id = React.useId()
  const savedRef = React.useRef(first)
  const [start] = React.useState(() =>
    Object.fromEntries(settings.map((one) => [one.key, shownNumber(one, first[one.key] as number | null)]))
  )
  /** What the boxes say, or the first thing wrong with them. */
  const read = (typed: Record<string, string>): { values: Partial<Saved> } | { problem: string } => {
    const values: Record<string, number | null> = {}
    for (const one of settings) {
      const answer = readNumber(one, typed[one.key])
      if ("problem" in answer) return { problem: `${one.label}: ${answer.problem}` }
      values[one.key] = answer.value
    }
    const wrong = problem?.({ ...first, ...values } as Saved)
    return wrong ? { problem: wrong } : { values: values as Partial<Saved> }
  }
  const { value: typed, change } = useAutoSave(start, {
    save: async (next) => {
      const answer = read(next)
      if ("problem" in answer) return false
      const changed = Object.fromEntries(
        Object.entries(answer.values).filter(([key, value]) => value !== savedRef.current[key as keyof Saved])
      ) as Partial<Saved>
      if (Object.keys(changed).length === 0) return
      await onSave(changed)
      savedRef.current = { ...savedRef.current, ...changed }
      onSaved(changed)
    },
    describeError: getCopyTradeErrorMessage,
    blockedReason: (next) => {
      const answer = read(next)
      return "problem" in answer ? answer.problem : null
    },
  })
  const together = settings.every((one) => "value" in readNumber(one, typed[one.key])) ? read(typed) : null

  return (
    <DropdownView title={title} tip={tip} onLeave={onLeave}>
      {settings.map((one) => {
        const answer = readNumber(one, typed[one.key])
        const wrong = "problem" in answer ? answer.problem : null
        return (
          <div key={one.key} className="grid gap-2">
            <FieldLabel htmlFor={`${id}-${one.key}`} hint={one.hint}>
              {one.label}
            </FieldLabel>
            <Input
              id={`${id}-${one.key}`}
              inputMode="decimal"
              autoComplete="off"
              placeholder={one.placeholder}
              value={typed[one.key]}
              aria-invalid={wrong !== null || undefined}
              aria-describedby={wrong ? `${id}-${one.key}-wrong` : undefined}
              onChange={(event) => {
                const text = event.target.value
                change((current) => ({ ...current, [one.key]: text }))
              }}
            />
            {wrong ? (
              <p id={`${id}-${one.key}-wrong`} className="text-xs text-destructive">
                {wrong}
              </p>
            ) : null}
          </div>
        )
      })}
      {together && "problem" in together ? (
        <p role="alert" className="text-xs text-destructive">
          {together.problem}
        </p>
      ) : null}
    </DropdownView>
  )
}

const REAL_MONEY_QUESTION = "real-money-on"

/** On asks first, in the ⋮'s own box. Off is done at once. */
function RealMoneyRow({
  on,
  onRetry,
  onSwitched,
}: {
  on: boolean | null
  onRetry?: () => void
  onSwitched: (on: boolean) => void
}) {
  const views = React.useContext(MenuViewsContext)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  const turn = (next: boolean) =>
    run(async () => {
      await switchRealMoney(next)
      onSwitched(next)
      views?.show(null)
    })
  return (
    <>
      <OnOffRow
        icon={<DollarSignIcon />}
        label="Real-money copying"
        tip="Off, copies only go into practice wallets, and copies on a real wallet pause. There is no fee on a copy."
        on={on}
        busy={busy}
        onRetry={onRetry}
        onChange={(next) => (next ? views?.show(REAL_MONEY_QUESTION) : void turn(false))}
      />
      {views?.shown === REAL_MONEY_QUESTION && views.spot
        ? createPortal(
            <QuestionView
              title="Switch real-money copying on?"
              description="From then on a copy on a real wallet places real orders with that wallet's money. Copies that paused when it went off stay paused until you resume them."
              confirmLabel="Switch on"
              busy={busy}
              onLeave={() => views.show(null)}
              onConfirm={() => void turn(true)}
            />,
            views.spot
          )
        : null}
    </>
  )
}
