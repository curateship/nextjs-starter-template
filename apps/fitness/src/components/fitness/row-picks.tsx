import * as React from "react"

/** What is ticked: the week's exercises on Board and List, workouts on History, photo days on Photos. */
type Kind = "exercises" | "workouts" | "photo days"
type Held = { kind: Kind | null; ids: ReadonlySet<string> }

const NONE: Held = { kind: null, ids: new Set() }
const PicksContext = React.createContext<[Held, React.Dispatch<React.SetStateAction<Held>>]>([NONE, () => {}])

/** Keeps the ticks of a program's dashboard, which the header's "3 selected" and the rows both read. */
export function RowPicksProvider({ children }: { children: React.ReactNode }) {
  const held = React.useState(NONE)
  return <PicksContext.Provider value={held}>{children}</PicksContext.Provider>
}

/** One kind's ticks. Board and List share theirs, so switching between the two keeps them; any other tab starts with none. */
export function useRowPicks(kind: Kind) {
  const [held, setHeld] = React.useContext(PicksContext)
  const on = held.kind === kind
  const ids = on ? held.ids : NONE.ids
  return {
    /** Select is on, and every row has a tick box. */
    on,
    ids,
    setOn: (next: boolean) => setHeld(next ? { kind, ids: new Set() } : NONE),
    toggle: (id: string) =>
      setHeld((was) => {
        const next = new Set(was.ids)
        if (!next.delete(id)) next.add(id)
        return { kind, ids: next }
      }),
    /** Ticks all of these, or takes them all off when they are ticked already. */
    toggleAll: (all: readonly string[]) =>
      setHeld((was) => {
        const every = all.every((id) => was.ids.has(id))
        return { kind, ids: new Set(every ? [...was.ids].filter((id) => !all.includes(id)) : [...was.ids, ...all]) }
      }),
    /** Leaves only these ticked, such as the ones a delete could not take. */
    keep: (left: readonly string[]) => setHeld({ kind, ids: new Set(left) }),
    clear: () => setHeld({ kind, ids: new Set() }),
  }
}
