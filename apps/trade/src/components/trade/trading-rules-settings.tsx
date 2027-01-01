import * as React from "react"
import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import {
  CopyIcon,
  GripVerticalIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"

import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { NewRuleBox } from "@/components/trade/new-rule-box"
import { OptionCard } from "@/components/trade/option-card"
import { TradingRuleBuilder } from "@/components/trade/trading-rule-builder"
import { useTradingRules } from "@/components/trade/use-trading-rules"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  createShellId,
  useNavSensors,
  useSortableRow,
} from "@/components/settings/nav-editor-shared"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { dropdownAction, dropdownRow } from "@/lib/layout/dropdown-look"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { showErrorToast } from "@/lib/toast/error-toast"
import {
  describeRuleCard,
  describeRuleCovers,
  MAX_RULE_NOTE_LENGTH,
  MAX_RULE_NOTES,
  MAX_TRADING_RULES,
  notesOf,
  RULE_PLACES,
  RULE_SIDES,
  ruleNameSchema,
  showsRulesChartCard,
  type RuleEnd,
  type RulePlace,
  type RuleSide,
  type TradingRule,
  type TradingRules,
} from "@/lib/trade/trading-rules"
import { cn } from "@/lib/utils"

const SIDE_LABELS: Record<RuleSide, string> = {
  both: "Longs and shorts",
  longs: "Longs only",
  shorts: "Shorts only",
}

const PLACE_LABELS: Record<RulePlace, string> = {
  order: "A long or short order",
  dca: "A DCA ladder",
  grid: "A grid",
}

const END_LABELS: Record<RuleEnd, string> = {
  warn: "Warn me, and let me confirm",
  block: "Block the trade",
}

/**
 * The conditions of a rule as one line, "Price is under EMA 50 on 1 week, and
 * …", then how many notes it asks to be ticked.
 */
function describeConditions(rule: TradingRule): string {
  const joiner = rule.match === "all" ? ", and " : ", or "
  const conditions =
    rule.cards.length === 0
      ? "No conditions yet"
      : rule.cards
          .map(describeRuleCard)
          .map((sentence, index) =>
            index === 0
              ? sentence
              : sentence.charAt(0).toLowerCase() + sentence.slice(1)
          )
          .join(joiner)
  const notes = notesOf(rule).length
  return notes === 0
    ? conditions
    : `${conditions}. ${notes} ${notes === 1 ? "note" : "notes"} to tick`
}

/**
 * Trading rules, in Trade's left ⋮ (Tyler, 1 Jan 2027: "Inside the ⋮ box"): the
 * rules a person built for themselves, each with its switch. A rule and
 * "Delete?" each take the list's place in the same box, with a back arrow to
 * the list. A new rule's name is typed in a small box off its button. Everything saves as it changes, and every change is
 * handed back, so the Rules block and the check before an entry follow at once.
 *
 * `startAt` opens it on one rule: the cog on the Rules block, or Edit rule on
 * the card over the chart.
 */
export function TradingRulesView({
  rules: initial,
  startAt = null,
  startNaming = false,
  onRulesChange,
  onLeave,
}: {
  rules: TradingRules
  startAt?: string | null
  /** Opens it on naming a new rule: New rule on a Rules block with none. */
  startNaming?: boolean
  onRulesChange: (rules: TradingRules) => void
  onLeave: () => void
}) {
  const {
    rules,
    updateRule,
    addRule,
    duplicateRule,
    removeRules,
    setChartCard,
  } = useTradingRules(initial)
  const [openId, setOpenId] = React.useState(startAt)
  const [deleting, setDeleting] = React.useState(false)
  const chartCardId = React.useId()

  React.useEffect(() => {
    onRulesChange(rules)
  }, [rules, onRulesChange])

  const sorted = React.useMemo(
    () => [...rules.list].sort((a, b) => a.name.localeCompare(b.name)),
    [rules.list]
  )
  const open = rules.list.find((rule) => rule.id === openId) ?? null
  const full = rules.list.length >= MAX_TRADING_RULES
  const fullReason = `You can keep up to ${MAX_TRADING_RULES} rules.`

  if (open && deleting) {
    return (
      <QuestionView
        title={`Delete ${open.name}?`}
        description="It stops checking your entries at once. Trades already placed are not touched, and Journal notes that name it stay as they are."
        confirmLabel="Delete rule"
        onLeave={() => setDeleting(false)}
        onConfirm={() => {
          removeRules(new Set([open.id]))
          setDeleting(false)
          setOpenId(null)
        }}
      />
    )
  }
  if (open) {
    return (
      <TradingRuleView
        key={open.id}
        rule={open}
        copyRefusal={full ? fullReason : null}
        onChange={(update) => updateRule(open.id, update)}
        onCopy={() => {
          const copy = duplicateRule(open.id)
          if (copy) setOpenId(copy.id)
        }}
        onDelete={() => setDeleting(true)}
        onLeave={() => setOpenId(null)}
      />
    )
  }
  return (
    <DropdownView
      title="Trading rules"
      tip="A rule checks your real-money entries before they go out, and warns or blocks when its conditions are not met."
      flush
      onLeave={onLeave}
      footer={
        full ? (
          <DisabledReason disabled reason={fullReason}>
            <Button type="button" variant="ghost" className={dropdownAction} disabled>
              <PlusIcon />
              New rule
            </Button>
          </DisabledReason>
        ) : (
          <NewRuleBox
            startOpen={startNaming}
            onCreate={(name) => {
              if (!ruleNameSchema.safeParse(name).success) return BAD_RULE_NAME
              const rule = addRule(name)
              if (rule) setOpenId(rule.id)
              return null
            }}
          />
        )
      }
    >
      {sorted.length === 0 ? (
        <p className="p-3 text-sm text-muted-foreground">
          No rules yet. A rule checks your real-money entries before they go
          out, and warns or blocks when its conditions are not met.
        </p>
      ) : (
        <ul aria-label="Trading rules" className="grid gap-1 p-1.5">
          {sorted.map((rule) => (
            <li key={rule.id} className="flex items-start gap-2">
              <button
                type="button"
                aria-label={rule.name}
                className={cn(dropdownRow, focusRingInset, "min-w-0 flex-1 flex-col items-stretch gap-0.5")}
                onClick={() => setOpenId(rule.id)}
              >
                <span className="flex items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate">{rule.name}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {rule.then === "block" ? "Blocks" : "Warns"}
                  </span>
                </span>
                <span className="line-clamp-2 text-xs text-muted-foreground">
                  {describeRuleCovers(rule)}. {describeConditions(rule)}
                </span>
              </button>
              <Switch
                className="mt-1.5 mr-1.5"
                checked={rule.on}
                aria-label={`${rule.name} is ${rule.on ? "on" : "off"}`}
                onCheckedChange={(on) =>
                  updateRule(rule.id, (current) => ({ ...current, on }))
                }
              />
            </li>
          ))}
        </ul>
      )}
      {/* Tyler, 31 Oct 2026: the card over the chart when the left panel is
          shut is "an option to show or not". */}
      <div className="flex items-center justify-between gap-3 border-t p-3">
        <Label htmlFor={chartCardId} className="font-normal">
          Card on chart
        </Label>
        <Switch
          id={chartCardId}
          checked={showsRulesChartCard(rules)}
          onCheckedChange={setChartCard}
        />
      </div>
    </DropdownView>
  )
}

const BAD_RULE_NAME =
  "A rule name needs 1 to 40 letters, with no comma or full stop."

function RowButton({
  label,
  tip,
  disabled,
  onClick,
  children,
}: {
  label: string
  tip: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={label}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}

/** One rule, edited in place. Every change saves as it is made, so there is no Save. */
function TradingRuleView({
  rule,
  copyRefusal,
  onChange,
  onCopy,
  onDelete,
  onLeave,
}: {
  rule: TradingRule
  /** Why the rule can't be copied, when it can't. */
  copyRefusal: string | null
  onChange: (update: (rule: TradingRule) => TradingRule) => void
  onCopy: () => void
  onDelete: () => void
  onLeave: () => void
}) {
  /** The box holds a name the rule can't have, so its card can't be folded. */
  const [badName, setBadName] = React.useState(false)
  return (
    <DropdownView
      title={rule.name}
      label={`Back from ${rule.name}`}
      tip="Checked when you place a real-money entry. Practice wallets, exits, recipes and bots are never checked."
      onLeave={onLeave}
      footer={
        <>
          <DisabledReason
            disabled={copyRefusal !== null}
            reason={copyRefusal ?? ""}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={copyRefusal !== null}
              onClick={onCopy}
            >
              <CopyIcon />
              Make a copy
            </Button>
          </DisabledReason>
          <Button type="button" variant="destructive" size="sm" onClick={onDelete}>
            <Trash2Icon />
            Delete rule
          </Button>
        </>
      }
    >
            <OptionCard
              id="rule-itself"
              title="This rule"
              summary={
                rule.on
                  ? rule.then === "block"
                    ? "On, blocks"
                    : "On, warns"
                  : "Off"
              }
              problem={badName || rule.places.length === 0}
            >
                <RuleNameField
                  value={rule.name}
                  onBad={setBadName}
                  onChange={(name) => onChange((current) => ({ ...current, name }))}
                />
                <div className="flex items-center gap-2">
                  <Switch
                    id="rule-on"
                    checked={rule.on}
                    onCheckedChange={(on) =>
                      onChange((current) => ({ ...current, on }))
                    }
                  />
                  <Label htmlFor="rule-on">Switched on</Label>
                </div>
                <fieldset className="grid gap-2">
                  <legend className="mb-2 text-sm font-medium">
                    When I place
                  </legend>
                  {RULE_PLACES.map((place) => (
                    <div key={place} className="flex items-center gap-2">
                      <Checkbox
                        id={`rule-place-${place}`}
                        checked={rule.places.includes(place)}
                        aria-invalid={rule.places.length === 0 || undefined}
                        onCheckedChange={(checked) =>
                          onChange((current) => ({
                            ...current,
                            places: RULE_PLACES.filter((one) =>
                              one === place
                                ? checked === true
                                : current.places.includes(one)
                            ),
                          }))
                        }
                      />
                      <Label htmlFor={`rule-place-${place}`}>
                        {PLACE_LABELS[place]}
                      </Label>
                    </div>
                  ))}
                  {rule.places.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Tick at least one, or this rule never checks anything.
                    </p>
                  ) : null}
                </fieldset>
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rule-sides"
                    hint="A DCA ladder always counts as a long. A grid counts by the way it trades."
                  >
                    Which way
                  </FieldLabel>
                  <Select
                    value={rule.sides}
                    onValueChange={(sides) =>
                      onChange((current) => ({
                        ...current,
                        sides: sides as RuleSide,
                      }))
                    }
                  >
                    <SelectTrigger id="rule-sides" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {RULE_SIDES.map((side) => (
                        <SelectItem key={side} value={side}>
                          {SIDE_LABELS[side]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rule-then"
                    hint="Warn opens a window you can confirm past. Block refuses the entry, with only Go back. A condition that cannot tell yet always warns instead of blocking."
                  >
                    When it is not met
                  </FieldLabel>
                  <Select
                    value={rule.then}
                    onValueChange={(then) =>
                      onChange((current) => ({ ...current, then: then as RuleEnd }))
                    }
                  >
                    <SelectTrigger id="rule-then" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(["warn", "block"] as const).map((end) => (
                        <SelectItem key={end} value={end}>
                          {END_LABELS[end]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
            </OptionCard>
            <TradingRuleBuilder
              idPrefix="rule-condition"
              cards={rule.cards}
              match={rule.match}
              onCardsChange={(cards) =>
                onChange((current) => ({ ...current, cards }))
              }
              onMatchChange={(match) =>
                onChange((current) => ({ ...current, match }))
              }
            />
            <RuleNotesCard
              notes={rule.notes}
              onChange={(notes) => onChange((current) => ({ ...current, notes }))}
            />
    </DropdownView>
  )
}

/**
 * The rule's own bullet points. Each one is a box on the chart that must be
 * ticked before an entry this rule covers can go out, whatever its
 * conditions say. A blank line is kept while it is typed and asks for nothing.
 */
function RuleNotesCard({
  notes,
  onChange,
}: {
  notes: string[]
  onChange: (notes: string[]) => void
}) {
  const full = notes.length >= MAX_RULE_NOTES
  const sensors = useNavSensors()
  // Notes are plain strings, so each row gets an id of its own that follows
  // it when it moves. Two notes can say the same thing, and an index would
  // swap the boxes' text under the pointer mid-drag.
  const [ids, setIds] = React.useState(() =>
    notes.map(() => createShellId("note"))
  )
  const rowIds =
    ids.length === notes.length ? ids : notes.map((_, at) => ids[at] ?? `note-${at}`)
  const change = (next: string[], nextIds: string[]) => {
    setIds(nextIds)
    onChange(next)
  }
  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const from = rowIds.indexOf(String(active.id))
    const to = rowIds.indexOf(String(over.id))
    if (from === -1 || to === -1) return
    change(arrayMove(notes, from, to), arrayMove(rowIds, from, to))
  }
  return (
    <OptionCard
      id="rule-notes"
      title="Notes to tick"
      hint="Your own bullet points. Each one is a box on the chart you tick before an entry this rule covers can go out. Drag the grip to change their order."
      summary={notes.length === 0 ? "None" : String(notes.length)}
    >
      <div className="grid gap-2">
        {notes.length === 0 ? (
          <span className="text-sm text-muted-foreground">
            No notes yet, so nothing needs ticking.
          </span>
        ) : null}
        <DndContext
          id="trading-rule-notes"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
        >
          <SortableContext
            items={rowIds}
            strategy={verticalListSortingStrategy}
          >
            {notes.map((note, index) => (
              <SortableNoteRow
                key={rowIds[index]}
                id={rowIds[index]}
                index={index}
                note={note}
                onText={(text) =>
                  change(
                    notes.map((current, at) => (at === index ? text : current)),
                    rowIds
                  )
                }
                onRemove={() =>
                  change(
                    notes.filter((_, at) => at !== index),
                    rowIds.filter((_, at) => at !== index)
                  )
                }
              />
            ))}
          </SortableContext>
        </DndContext>
      </div>
      <DisabledReason
        disabled={full}
        reason={`A rule can hold up to ${MAX_RULE_NOTES} notes.`}
      >
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="justify-self-start"
          disabled={full}
          onClick={() =>
            change([...notes, ""], [...rowIds, createShellId("note")])
          }
        >
          <PlusIcon className="size-4" />
          Add a note
        </Button>
      </DisabledReason>
    </OptionCard>
  )
}

/**
 * One note, picked up by its grip (Tyler, 15 Oct 2026: "I want to drag and
 * drop the notes to reorder it"). Only the grip drags, because the rest of
 * the row is a box to type in. The order here is the order of the boxes on
 * the chart and in the window before an entry.
 */
function SortableNoteRow({
  id,
  index,
  note,
  onText,
  onRemove,
}: {
  id: string
  index: number
  note: string
  onText: (text: string) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, style } = useSortableRow(id, true)
  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-2">
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Move note ${index + 1}`}
        className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <Input
        id={`rule-note-${index}`}
        aria-label={`Note ${index + 1}`}
        value={note}
        maxLength={MAX_RULE_NOTE_LENGTH}
        placeholder="Did I check the daily trend?"
        onChange={(event) => onText(event.target.value)}
      />
      <RowButton
        label={`Remove note ${index + 1}`}
        tip="Remove this note"
        onClick={onRemove}
      >
        <Trash2Icon className="size-4" />
      </RowButton>
    </div>
  )
}

/**
 * The rule's name. Only a name the Journal can hold reaches the rule: 1 to 40
 * letters, with no comma or full stop, since the Journal lists rule names
 * after commas. Anything else stays in the box, marked, and the rule keeps
 * its last good name.
 */
function RuleNameField({
  value,
  onBad,
  onChange,
}: {
  value: string
  onBad: (bad: boolean) => void
  onChange: (name: string) => void
}) {
  const [text, setText] = React.useState(value)
  const [last, setLast] = React.useState(value)
  if (value !== last) {
    setLast(value)
    setText(value)
  }
  const valid = ruleNameSchema.safeParse(text).success
  return (
    <div className="grid gap-2">
      <FieldLabel
        htmlFor="rule-name"
        hint="Shown in the warning window and on the Journal row of a trade placed against it."
      >
        Name
      </FieldLabel>
      <Input
        id="rule-name"
        value={text}
        maxLength={40}
        aria-invalid={!valid || undefined}
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          const fits = ruleNameSchema.safeParse(next).success
          onBad(!fits)
          if (fits) onChange(next)
        }}
        onBlur={() => {
          if (valid) return
          showErrorToast(
            `${BAD_RULE_NAME} The rule keeps its last name until this one fits.`
          )
        }}
      />
    </div>
  )
}
