import * as React from "react"
import { ChevronsDownUpIcon, ChevronsUpDownIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/*
 * The shut-every-card button in a side panel's header, and each card's half
 * of it. Its own file since 9 Dec 2026, when `InspectorCard` began drawing a
 * `PanelCard`: both cards listen for the press, and with these pieces inside
 * inspector-card.tsx the two card files imported each other. The names are
 * still exported from inspector-card.tsx, so every screen that imports them
 * from there keeps working.
 */

/**
 * A command from a panel's header to shut or open every card in it at once.
 *
 * `at` counts the presses rather than naming a state, because the cards do not
 * agree with each other: one may be shut and the next open, so "open" alone
 * would be a value a card could already match and then ignore. A fresh number
 * every press is something every card can tell it has not acted on yet.
 *
 * It is optional. A panel that never puts the button in its header provides no
 * signal, and its cards each keep their own remembered state, which is how all
 * of them worked before this existed.
 */
type CollapseAllSignal = { at: number; open: boolean }

const CollapseAllContext = React.createContext<CollapseAllSignal | null>(null)

/**
 * The header's half: the signal to hand down, and what the next press will do.
 *
 * `nextOpen` starts at false, so the first press shuts the panel. Opening a
 * panel that is already open is the press that does nothing, and a button whose
 * first use does nothing reads as broken.
 */
export function useInspectorCollapseAll() {
  const [signal, setSignal] = React.useState<CollapseAllSignal | null>(null)
  const nextOpen = signal ? !signal.open : false

  const setAll = React.useCallback(
    (open: boolean) =>
      setSignal((current) => ({ at: (current?.at ?? 0) + 1, open })),
    []
  )

  return { signal, nextOpen, setAll }
}

/**
 * The button itself, for a panel header's `action` slot.
 *
 * Here rather than written out in each panel, so the two panels of the page
 * editor — a block's settings and the page's own — cannot drift into saying
 * different things or wearing different icons for the same press.
 */
export function InspectorCollapseAllButton({
  nextOpen,
  onPress,
  noun = "setting",
}: {
  /** What the next press does, from `useInspectorCollapseAll`. */
  nextOpen: boolean
  onPress: () => void
  /** What the cards are, in its label: "Open every card" on a run's panel. */
  noun?: string
}) {
  const label = nextOpen ? `Open every ${noun}` : `Shut every ${noun}`
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={label}
          onClick={onPress}
        >
          {nextOpen ? (
            <ChevronsUpDownIcon className="size-4" />
          ) : (
            <ChevronsDownUpIcon className="size-4" />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Wraps the cards a header's collapse-all button speaks to. */
export function InspectorCollapseAllProvider({
  signal,
  children,
}: {
  signal: CollapseAllSignal | null
  children: React.ReactNode
}) {
  return (
    <CollapseAllContext.Provider value={signal}>
      {children}
    </CollapseAllContext.Provider>
  )
}

/**
 * A card's half of the header's shut-everything button: each new press sets
 * the card open or shut. Acting on it writes the card's own remembered state,
 * so a panel shut from the header is still shut after a reload, exactly as if
 * each card had been clicked. The ref starts at whatever press the panel is
 * already on, so a card that appears later opens on its own remembered state
 * rather than on a press that happened before it existed. `PanelCard` hears
 * it too.
 */
export function useCollapseAllCommand(setOpen: (open: boolean) => void) {
  const collapseAll = React.useContext(CollapseAllContext)
  const actedOn = React.useRef(collapseAll?.at ?? 0)
  React.useEffect(() => {
    if (!collapseAll || collapseAll.at === actedOn.current) return
    actedOn.current = collapseAll.at
    setOpen(collapseAll.open)
  }, [collapseAll, setOpen])
}
