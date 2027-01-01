import * as React from "react"
import { PlusIcon } from "lucide-react"

import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount, isNearlyFull } from "@/components/shared/character-count"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"

/** What the questions of a New dropdown are drawn with. A question goes by its key in the typed values. */
export type NewRecordForm<Values extends object> = {
  values: Values
  /** Changes some of what is typed. */
  set: (patch: Partial<Values>) => void
  saving: boolean
  /** A question's id on the page, which its label points at. */
  id: (key: Extract<keyof Values, string>) => string
  /** What a box needs: its id, and the marks of a wrong one. */
  box: (key: Extract<keyof Values, string>) => { id: string; disabled: boolean; "aria-invalid": boolean; "aria-describedby"?: string }
  /** What is wrong with it, once Create was clicked. */
  problem: (key: Extract<keyof Values, string>) => string | undefined
}

/**
 * New job, New listing and every other New dropdown of a three-panel dashboard,
 * with its button. A dashboard gives it the questions; this does the rest:
 *
 * - What is typed stays after a click outside, and goes once the record is made.
 * - Create with an answer missing marks the box, says why under it, and puts the
 *   cursor there.
 * - The record is made, the dropdown closes, and `onCreated` opens the record.
 */
export function NewRecord<Values extends object, Made>({
  noun,
  left = false,
  empty,
  missing,
  create,
  onCreated,
  describeError,
  onOpen,
  open: openedBy,
  onOpenChange,
  children,
}: {
  /** "job": the button says New job, and the form ends with Create job. */
  noun: string
  /** The + in the left panel's header. Left out, the button in the list's header. */
  left?: boolean
  /** What the boxes start with. */
  empty: Values
  /** Why each wrong answer is wrong, from the top of the form down. */
  missing: (values: Values) => Partial<Record<Extract<keyof Values, string>, string>>
  create: (values: Values) => Promise<Made>
  onCreated: (made: Made) => unknown
  describeError: (error: unknown) => string
  /** Runs as it opens, for a list it reads then or an answer it starts again. */
  onOpen?: (form: Pick<NewRecordForm<Values>, "values" | "set">) => void
  /** Given together by a list that opens it from somewhere else too. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  children: (form: NewRecordForm<Values>) => React.ReactNode
}) {
  const [openHere, setOpenHere] = React.useState(false)
  const [values, setValues] = React.useState(empty)
  const [run, saving] = useAsyncAction(describeError)
  const open = openedBy ?? openHere
  const setOpen = onOpenChange ?? setOpenHere
  const label = `New ${noun}`
  const prefix = `${label.toLowerCase().replaceAll(" ", "-")}${left ? "-left" : ""}`
  const id = (key: string) => `${prefix}-${key}`
  const wrong = Object.entries<string | undefined>(missing(values))
  const needed = useNeededBoxes(Object.fromEntries(wrong.map(([key, words]) => [id(key), words])))

  const set = (patch: Partial<Values>) => setValues((was) => ({ ...was, ...patch }))

  const submit = () => {
    if (needed.refused()) return
    void run(async () => {
      const made = await create(values)
      setValues(empty)
      needed.startAgain()
      setOpen(false)
      await onCreated(made)
    })
  }

  return (
    <NewRecordDropdown
      label={label}
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        if (next) onOpen?.({ values, set })
        setOpen(next)
      }}
      submitLabel={`Create ${noun}`}
      busy={saving}
      onSubmit={submit}
      align={left ? "start" : "end"}
      trigger={<NewRecordButton label={label} left={left} />}
    >
      {children({
        values,
        set,
        saving,
        id,
        box: (key) => ({ id: id(key), disabled: saving, ...needed.mark(id(key)) }),
        problem: (key) => needed.words(id(key)),
      })}
    </NewRecordDropdown>
  )
}

/** The button a New dropdown opens from: words in a list's header, a + in the left panel's. */
function NewRecordButton({ label, left = false, ...props }: { label: string; left?: boolean } & React.ComponentProps<"button">) {
  if (left) {
    return (
      <Button type="button" variant="ghost" size="icon" aria-label={label} {...props} className="shrink-0">
        <PlusIcon className="size-4" />
      </Button>
    )
  }
  return (
    <DashboardToolbarButton type="button" aria-label={label} {...props}>
      <PlusIcon className="size-4" />
      <span className="@max-3xl:sr-only">{label}</span>
    </DashboardToolbarButton>
  )
}

type Question<Values extends object> = {
  form: NewRecordForm<Values>
  /** Which of the typed values it asks for. */
  name: Extract<keyof Values, string>
  label: string
  /** Help behind the "i". */
  hint?: string
}

/** A question with a control of its own: its label, what it draws, and what is wrong with it. */
export function NewQuestion<Values extends object>({
  form,
  name,
  label,
  hint,
  aside,
  children,
}: Question<Values> & { /** At the label's right end. */ aside?: React.ReactNode; children: React.ReactNode }) {
  const heading = (
    <FieldLabel htmlFor={form.id(name)} hint={hint}>
      {label}
    </FieldLabel>
  )
  return (
    <div className="grid gap-2">
      {aside ? (
        <div className="flex items-center justify-between gap-2">
          {heading}
          {aside}
        </div>
      ) : (
        heading
      )}
      {children}
      <BoxProblem id={form.id(name)} words={form.problem(name)} />
    </div>
  )
}

/** A line of text. How many letters are left shows for the last 20. */
export function NewText<Values extends object>({
  form,
  name,
  label,
  hint,
  max,
  example,
  onType,
  children,
  ...input
}: Question<Values> & {
  max: number
  /** In grey while it is empty. */
  example: string
  /** Typing here changes something else too. */
  onType?: (value: string) => void
  /** Under the box. */
  children?: React.ReactNode
} & Pick<React.ComponentProps<"input">, "autoFocus" | "inputMode">) {
  const value = String(form.values[name] ?? "")
  return (
    <NewQuestion
      form={form}
      name={name}
      label={label}
      hint={hint}
      aside={isNearlyFull(value, max) ? <CharacterCount value={value} max={max} /> : undefined}
    >
      <Input
        {...input}
        {...form.box(name)}
        autoComplete="off"
        maxLength={max}
        placeholder={example}
        value={value}
        onChange={(event) => (onType ? onType(event.target.value) : form.set({ [name]: event.target.value } as Partial<Values>))}
      />
      {children}
    </NewQuestion>
  )
}

/** One of a few choices. */
export function NewChoice<Values extends object>({
  form,
  name,
  label,
  hint,
  options,
  placeholder,
  onPick,
  children,
}: Question<Values> & {
  options: readonly { value: string; label: React.ReactNode }[]
  /** While nothing is picked. */
  placeholder?: string
  /** Picking here changes something else too. */
  onPick?: (value: string) => void
  children?: React.ReactNode
}) {
  const { disabled, ...box } = form.box(name)
  return (
    <NewQuestion form={form} name={name} label={label} hint={hint}>
      <Select
        value={String(form.values[name] ?? "")}
        disabled={disabled}
        onValueChange={(value) => (onPick ? onPick(value) : form.set({ [name]: value } as Partial<Values>))}
      >
        <SelectTrigger {...box} className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {children}
    </NewQuestion>
  )
}
