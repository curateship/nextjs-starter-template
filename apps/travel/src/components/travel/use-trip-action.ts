import * as React from "react"

import { useAsyncAction } from "@/lib/hooks/use-async-action"

let running = 0

/** Whether a change to the open trip is on its way, so reading the trip again waits for it (`use-caught-up.ts`). */
export const tripSaving = () => running > 0

/** The shell's `useAsyncAction`, counted. For every change made on the trip page outside a window. */
export function useTripAction(describeError: (error: unknown) => string) {
  const [run, busy] = useAsyncAction(describeError)
  const counted = React.useCallback(
    (work: () => Promise<unknown>) => {
      running += 1
      return run(work).finally(() => {
        running -= 1
      })
    },
    [run]
  )
  return [counted, busy] as const
}
