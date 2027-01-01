import * as React from "react"

import { Button } from "@/components/ui/button"
import { focusRingInset } from "@/lib/layout/focus-ring"

/** The first few of a long list, then "Show all 12", as the shell's side rows have (Travel trips 4, part 13). */
export function FewRows<T>({ rows, few, children }: { rows: readonly T[]; few: number; children: (shown: readonly T[]) => React.ReactNode }) {
  const [all, setAll] = React.useState(false)
  return (
    <>
      {children(all ? rows : rows.slice(0, few))}
      {rows.length > few ? (
        <Button type="button" variant="ghost" size="sm" className={`-ml-2 justify-self-start ${focusRingInset}`} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </Button>
      ) : null}
    </>
  )
}
