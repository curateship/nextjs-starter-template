import * as React from "react"

import { type ChoiceChange, makeAs, nameOfChange, usePicked } from "@/components/shared/picked-value"
import { ChoiceDropdown } from "@/components/shared/property-rows"

/** A cell's choices dropped from a row's right-click menu, hung from `children`, for a value whose column has no room. */
export function ChoiceMenu({ change, onClose, children }: { change: ChoiceChange; onClose: () => void; children: React.ReactElement }) {
  const { label, options, value, empty, make, ask, onPick, onOpen } = change
  const { shown, pick } = usePicked(label, value, onPick)
  const opened = React.useRef(onOpen)
  React.useEffect(() => opened.current?.(), [])
  return (
    <ChoiceDropdown
      open
      onClose={onClose}
      label={nameOfChange(label)}
      options={options}
      selected={shown}
      empty={empty}
      ask={ask}
      make={make && { noun: make.noun, onMake: (name) => void makeAs(label, make, name) }}
      onPick={(next) => void pick(next)}
    >
      {() => children}
    </ChoiceDropdown>
  )
}
