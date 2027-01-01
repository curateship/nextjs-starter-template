import * as React from "react"
import { ClipboardListIcon, CopyPlusIcon, PlusIcon, SlidersHorizontalIcon, Trash2Icon } from "lucide-react"

import {
  Problem,
  RuleMainFields,
  RulePageView,
  rulePageOf,
  TypedField,
  useRulePages,
} from "@/components/copy-trade/copy-rule-fields"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { MenuBand, MenuViewRow } from "@/components/shared/notes/menu-views"
import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  getCopyTradeErrorMessage,
  loadTradeRules,
  makeRuleSet,
  removeRuleSet,
  saveRuleSetAs,
  startCopiesWith,
} from "@/lib/api/trade/copy-trade"
import { rulesFormOf, rulesOf, rulesProblem, type RulesForm } from "@/lib/copy-trade/copy-form"
import { defaultRuleSet, RULE_SET_NAME_MAX, type CopyRuleSet } from "@/lib/copy-trade/rule-sets"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"
import { copySizeWords } from "@/lib/trade/copy/copy-rules"

const NEW_SET = "trade-rules-new"
const setView = (id: string) => `trade-rules-${id}`

/**
 * Trade rules, a toggle of Settings in Copy trade's left ⋮: the account's sets,
 * each opening in the same box, and New set. What a new copy starts with is
 * nowhere else.
 */
export function TradeRulesBand() {
  const { data: sets, error, retry, setData } = useLoad(loadTradeRules, getCopyTradeErrorMessage)
  return (
    <MenuBand
      storageId="copy-trade-trade-rules"
      icon={<ClipboardListIcon />}
      title="Trade rules"
      tip="What a new copy starts with. Copies already running keep their own rules."
    >
      {sets ? (
        <>
          {sets.map((set) => (
            <MenuViewRow
              key={set.id}
              id={setView(set.id)}
              icon={<SlidersHorizontalIcon />}
              label={<span className="max-w-36 truncate">{set.name}</span>}
              value={set.isDefault ? "New copies" : copySizeWords(set.rules)}
              view={(leave) => (
                <RuleSetView
                  set={set}
                  onSaved={(saved) => setData((now) => now?.map((one) => (one.id === saved.id ? saved : one)) ?? now)}
                  onSets={setData}
                  onLeave={leave}
                />
              )}
            />
          ))}
          <MenuViewRow
            id={NEW_SET}
            icon={<PlusIcon />}
            label="New set"
            view={(leave) => <NewSetView sets={sets} onSets={setData} onLeave={leave} />}
          />
        </>
      ) : error ? (
        <ErrorRow message={error} onRetry={retry} />
      ) : (
        <LoadingRow label="Reading your trade rules" />
      )}
    </MenuBand>
  )
}

type Draft = { name: string; rules: RulesForm }

/** One set. Every change saves itself, and no running copy changes with it. */
function RuleSetView({
  set,
  onSaved,
  onSets,
  onLeave,
}: {
  set: CopyRuleSet
  onSaved: (set: CopyRuleSet) => void
  onSets: (sets: CopyRuleSet[]) => void
  onLeave: () => void
}) {
  const { page, setPage, mainRef } = useRulePages()
  const [deleting, setDeleting] = React.useState(false)
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  // Coins are sent once they are typed to the end: half a name is no coin.
  const [coins, setCoins] = React.useState<string | null>(null)
  const finishCoins = React.useRef(() => undefined as void)
  // Above the saver, whose own way out sends the last change.
  React.useEffect(() => () => finishCoins.current(), [])

  const [first] = React.useState<Draft>(() => ({ name: set.name, rules: rulesFormOf(set.rules) }))
  const savedRef = React.useRef(first)
  const { value, change } = useAutoSave(first, {
    save: async (next) => {
      const before = savedRef.current
      const named = next.name !== before.name
      const ruled = JSON.stringify(next.rules) !== JSON.stringify(before.rules)
      if (!named && !ruled) return
      onSaved(
        await saveRuleSetAs(set.id, {
          ...(named ? { name: next.name } : {}),
          ...(ruled ? { rules: rulesOf(next.rules) } : {}),
        })
      )
      savedRef.current = next
    },
    describeError: getCopyTradeErrorMessage,
    blockedReason: (next) => problemOf(next)?.message ?? null,
  })
  React.useEffect(() => {
    finishCoins.current = () => {
      if (coins === null) return
      change((now) => ({ ...now, rules: { ...now.rules, coins } }))
      setCoins(null)
    }
  })

  const form: RulesForm = coins === null ? value.rules : { ...value.rules, coins }
  const problem = problemOf({ name: value.name, rules: form })
  const boxes = {
    form,
    wrong: problem?.field ?? null,
    update: ({ coins: typed, ...rest }: Partial<RulesForm>) => {
      if (typed !== undefined) setCoins(typed)
      if (Object.keys(rest).length > 0) change((now) => ({ ...now, rules: { ...now.rules, ...rest } }))
    },
    onCoinsTyped: () => finishCoins.current(),
  }

  if (deleting) {
    return (
      <QuestionView
        title={`Delete ${set.name}?`}
        description="Copies already running keep the rules they have. This can't be undone."
        confirmLabel="Delete set"
        busy={busy}
        onLeave={() => setDeleting(false)}
        onConfirm={() =>
          void run(async () => {
            const sets = await removeRuleSet(set.id)
            onLeave()
            onSets(sets)
          })
        }
      />
    )
  }
  if (page !== "main") {
    return (
      <RulePageView
        page={page}
        boxes={boxes}
        problem={problem?.message}
        holdOpen={false}
        onLeave={() => {
          finishCoins.current()
          setPage("main")
        }}
      />
    )
  }
  const elsewhere = problem?.field && rulePageOf(problem.field) !== "main" ? pageName(problem.field) : null
  return (
    <DropdownView
      title={set.name}
      label={`Back from ${set.name}`}
      tip="Every change saves itself. Copies already running keep the rules they have."
      busy={busy}
      onLeave={onLeave}
      footer={
        set.isDefault ? null : (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => void run(async () => onSets(await startCopiesWith(set.id)))}
            >
              <CopyPlusIcon />
              Use for new copies
            </Button>
            <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => setDeleting(true)}>
              <Trash2Icon />
              Delete set
            </Button>
          </>
        )
      }
    >
      <div ref={mainRef} className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {set.isDefault ? (
          <p className="text-sm text-muted-foreground">New copies and Try with practice money start with this set.</p>
        ) : null}
        <TypedField
          text
          label="Name"
          value={value.name}
          wrong={value.name.trim() === ""}
          onChange={(name) => change((now) => ({ ...now, name: name.slice(0, RULE_SET_NAME_MAX) }))}
        />
        <RuleMainFields {...boxes} onOpen={setPage} />
        {problem ? (
          <Problem>{elsewhere ? `${elsewhere}: ${problem.message}` : problem.message}</Problem>
        ) : null}
      </div>
    </DropdownView>
  )
}

const pageName = (field: Parameters<typeof rulePageOf>[0]) =>
  rulePageOf(field) === "trades" ? "Which trades" : "Limits"

function problemOf({ name, rules }: Draft): { field: Parameters<typeof rulePageOf>[0] | null; message: string } | null {
  return name.trim() === "" ? { field: null, message: "Give the set a name." } : rulesProblem(rulesOf(rules))
}

/** A set starts as a copy of another one, so nothing has to be filled in twice. */
function NewSetView({
  sets,
  onSets,
  onLeave,
}: {
  sets: readonly CopyRuleSet[]
  onSets: (sets: CopyRuleSet[]) => void
  onLeave: () => void
}) {
  const id = React.useId()
  const views = React.useContext(MenuViewsContext)
  const [name, setName] = React.useState("")
  const [likeId, setLikeId] = React.useState(() => defaultRuleSet(sets)?.id ?? "")
  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  return (
    <DropdownView
      title="New set"
      busy={busy}
      dirty={name.trim() !== ""}
      onLeave={onLeave}
      onSubmit={() =>
        void run(async () => {
          const made = await makeRuleSet(name, likeId)
          onSets(made.sets)
          views?.show(setView(made.id))
        })
      }
      footer={<FormButtons submitLabel="Make set" busy={busy} onCancel={onLeave} />}
    >
      <TypedField
        text
        label="Name"
        placeholder="Careful"
        value={name}
        wrong={false}
        onChange={(next) => setName(next.slice(0, RULE_SET_NAME_MAX))}
      />
      <div className="grid gap-2">
        <Label htmlFor={`${id}-like`}>Start with the rules of</Label>
        <Select value={likeId} onValueChange={setLikeId}>
          <SelectTrigger id={`${id}-like`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sets.map((set) => (
              <SelectItem key={set.id} value={set.id}>
                {set.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </DropdownView>
  )
}
