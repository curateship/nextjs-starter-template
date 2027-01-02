import * as React from "react"

import type { Choice } from "@/components/shared/choice-list"
import { askAs } from "@/lib/asked-change"

/** What is asked between a pick and its save: what will happen, and the button that does it. */
export type PickQuestion = { title: string; description: React.ReactNode; confirmLabel: string; destructive?: boolean }

/** One of a few choices, as a column gives it to its cell and to the row's right-click menu. */
export type ChoiceChange<Value extends string = string> = {
  label: string
  value: Value
  options: Choice<Value>[]
  onPick: (value: Value) => Promise<unknown> | void
  /** What a pick asks first, where it does more than change a value, such as publishing. */
  ask?: (value: Value) => PickQuestion | null | undefined
  /** Said while there is nothing to choose yet. */
  empty?: string
  /** Makes one that isn't there yet and sets it, from the list's search box. */
  make?: { noun: string; onMake: (name: string) => Promise<unknown> | void }
  onOpen?: () => void
  /** The value as the column draws it. */
  children: (value: Value) => React.ReactNode
}

/** What a list remembers of its rows' values, for a row that was changed out of the list and so isn't read again. */
export type KeptValues = {
  /** The list no longer gets this row from the server, so what was saved here is the truth. */
  stale: boolean
  values: Map<string, unknown>
}
const Kept = React.createContext<KeptValues | null>(null)
export const KeptValuesProvider = Kept.Provider

/** What the change is called if it is refused. Some labels end in the value as it was, which would read as the new one. */
export const nameOfChange = (label: string) => label.replace(/: [^:]*$/, "")

/** What was picked, shown until the save has answered. */
export function usePicked<Value>(label: string, value: Value, onPick: (value: Value) => Promise<unknown> | void) {
  const kept = React.useContext(Kept)
  const [picked, setPicked] = React.useState<{ value: Value } | null>(null)
  const pick = async (next: Value, onSaved?: () => void): Promise<unknown> => {
    setPicked({ value: next })
    try {
      const answer = await askAs({ what: nameOfChange(label), again: () => void pick(next), onSaved }, () => onPick(next))
      if (answer === true) kept?.values.set(label, next)
      return answer
    } finally {
      setPicked(null)
    }
  }
  const saved = kept?.stale && kept.values.has(label) ? (kept.values.get(label) as Value) : value
  return { shown: picked ? picked.value : saved, saved, busy: picked !== null, pick }
}

/** Makes the new one under the value's own name, so a refusal says which row it was for. */
export function makeAs(label: string, make: NonNullable<ChoiceChange["make"]>, name: string): Promise<unknown> | void {
  return askAs({ what: nameOfChange(label), again: () => void makeAs(label, make, name) }, () => make.onMake(name))
}
