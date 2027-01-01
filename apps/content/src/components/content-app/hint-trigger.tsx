import type * as React from "react"

import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"

/**
 * An icon button that opens a dropdown and says what it is on hover, for a
 * `FoldingMenu`'s `trigger`. The dropdown hands its click and ref to the one
 * element it is given, and a `Hint` there would drop them, so they are passed
 * on to the button here.
 */
export function HintTrigger({ label, children, ...props }: Omit<React.ComponentProps<typeof Button>, "aria-label"> & { label: string }) {
  return (
    <Hint label={label}>
      <Button type="button" aria-label={label} {...props}>
        {children}
      </Button>
    </Hint>
  )
}
