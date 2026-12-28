import * as React from "react"

/** One day's ticks in a repeat's checklist, kept apart from its words (Travel features 9, part 124). */
export type DayTicks = {
  /** The marks of the lines ticked that day. */
  on: readonly string[]
  /** Answers false when the save was refused, having said why. */
  save: (ticks: string[]) => Promise<unknown>
}

const NONE: readonly string[] = []
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((mark) => b.includes(mark))

/** Sends a day's ticks one save at a time, so an older one never lands after a newer one. `show` draws ticks the editor hasn't drawn itself. */
export function useDayTicks(ticks: DayTicks | undefined, show: (on: readonly string[]) => void) {
  const latest = React.useRef({ ticks, show })
  React.useEffect(() => {
    latest.current = { ticks, show }
  })
  const wanted = React.useRef(ticks?.on ?? NONE)
  const sending = React.useRef(false)

  const save = React.useCallback(async (next: readonly string[]) => {
    if (same(next, wanted.current)) return
    wanted.current = next
    if (sending.current) return
    sending.current = true
    let ok = true
    let sent = wanted.current
    do {
      sent = wanted.current
      ok = (await latest.current.ticks?.save([...sent])) !== false
    } while (sent !== wanted.current)
    sending.current = false
    if (ok) return
    wanted.current = latest.current.ticks?.on ?? NONE
    latest.current.show(wanted.current)
  }, [])

  // Ticked on another device, or on the day it is open on after the words were locked.
  const on = ticks?.on
  React.useEffect(() => {
    if (!on || sending.current || same(on, wanted.current)) return
    wanted.current = on
    latest.current.show(on)
  }, [on])

  /** One line ticked or unticked while the words are locked. */
  const toggle = React.useCallback(
    (mark: string, checked: boolean) => {
      const next = checked ? [...wanted.current, mark] : wanted.current.filter((each) => each !== mark)
      latest.current.show(next)
      void save(next)
    },
    [save]
  )
  return { save, toggle, wanted }
}
