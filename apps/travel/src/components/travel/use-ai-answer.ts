import * as React from "react"

import { getTravelErrorMessage } from "@/lib/travel/errors"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

type State<T> = { answer: T | null; reason: string | null; reading: boolean }

/**
 * What the AI answers in a window, asked by a click. Each opening starts from
 * nothing, and an answer that lands after the window closed, or after a newer
 * question, is dropped. A question that is refused leaves the answer already
 * there, and the red message says why (Travel polish 6, part 27); with none
 * there the window shows the `reason`.
 */
export function useAiAnswer<T>(open: boolean) {
  const nothing: State<T> = { answer: null, reason: null, reading: false }
  const [state, setState] = React.useState(nothing)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) setState(nothing)
  }
  const latest = React.useRef(0)
  React.useEffect(
    () => () => {
      latest.current += 1
    },
    [open]
  )

  /** Asks, and gives `onAnswer` the answer if it is still wanted. */
  async function ask(request: () => Promise<T>, onAnswer?: (answer: T) => void) {
    dismissErrorToast()
    const mine = (latest.current += 1)
    const held = state.answer !== null
    setState((was) => ({ ...was, reason: null, reading: true }))
    try {
      const answer = await request()
      if (latest.current !== mine) return
      setState({ answer, reason: null, reading: false })
      onAnswer?.(answer)
    } catch (error) {
      if (latest.current !== mine) return
      const reason = getTravelErrorMessage(error)
      setState((was) => ({ ...was, reason: held ? null : reason, reading: false }))
      if (held) showErrorToast(reason)
    }
  }
  return { ...state, ask }
}
