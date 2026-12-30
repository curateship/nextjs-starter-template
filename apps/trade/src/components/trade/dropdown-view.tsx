import * as React from "react"
import { ArrowLeftIcon } from "lucide-react"

import { keepOpenForInnerBoxes } from "@/components/trade/notes/pick-rows"
import type {
  DropdownSpot,
  ShownView,
} from "@/components/trade/use-dropdown-at"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

/**
 * A dropdown that holds what used to be a window (Tyler, 30 Dec 2026: "instead
 * of opening a modal, open it in its own dropdown with a back button").
 *
 * `DropdownViews` is the dropdown, `DropdownViewsContent` its box, and each
 * thing shown in the box is a `DropdownView`. The view says whether it holds
 * typed work or is sending something, and the dropdown stays open for it:
 * a click outside, or on the button that opened it, throws nothing away.
 * `workspace/docs/screens/dropdown-views.md` has the rules.
 */

const ShownViewContext =
  React.createContext<React.RefObject<ShownView | null> | null>(null)

export function DropdownViews({
  open,
  onOpenChange,
  viewRef,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Only `DropdownAt` hands one in, to ask the view from outside. */
  viewRef?: React.RefObject<ShownView | null>
  children: React.ReactNode
}) {
  const ownRef = React.useRef<ShownView | null>(null)
  const shownRef = viewRef ?? ownRef
  return (
    <ShownViewContext.Provider value={shownRef}>
      <Popover
        open={open}
        onOpenChange={(next) => {
          // Every way out but Escape comes through here: a click outside, the
          // keyboard leaving, and a second click on the opening button.
          if (!next && shownRef.current?.holdsOpen) return
          onOpenChange(next)
        }}
      >
        {children}
      </Popover>
    </ShownViewContext.Provider>
  )
}

export function DropdownViewsContent({
  className,
  ...props
}: React.ComponentProps<typeof PopoverContent>) {
  const shownRef = React.useContext(ShownViewContext)
  return (
    <PopoverContent
      collisionPadding={8}
      onInteractOutside={keepOpenForInnerBoxes}
      // Escape goes back one view. Only the box on top hears it, so a pick
      // list or a confirm window opened from a view closes by itself first.
      onEscapeKeyDown={(event) => {
        if (!shownRef?.current) return
        event.preventDefault()
        // Puts back a row being moved from the keyboard, and nothing more.
        if (
          document.activeElement?.matches(
            '[aria-roledescription="sortable"][aria-pressed="true"]'
          )
        )
          return
        shownRef.current.leave()
      }}
      {...props}
      className={cn(
        // The box is never taller than the room it has, and the view's middle
        // scrolls inside it.
        "max-h-[min(44rem,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0",
        className
      )}
    />
  )
}

/**
 * One dropdown that many buttons open, such as the X on every row of a table.
 * It is drawn once by whoever holds the list, never in a row, so a row that is
 * redrawn or scrolled away takes nothing typed with it. `useDropdownAt` says
 * what it is open for.
 */
export function DropdownAt({
  spot,
  viewRef,
  label,
  onClose,
  children,
}: {
  spot: DropdownSpot
  viewRef: React.RefObject<ShownView | null>
  label: string
  onClose: () => void
  children: React.ReactNode
}) {
  const [anchorRef] = React.useState(() => ({ current: measured(spot) }))
  const boxRef = React.useRef<HTMLDivElement>(null)
  const button = spot instanceof Element ? spot : null
  /** The mouse went down on the button after the dropdown opened. */
  const pressedRef = React.useRef(false)
  const leftByMouseRef = React.useRef(false)

  // A second click on the button that opened it closes it, as it does on any
  // dropdown. The button's own click is held back, or it would open it again.
  React.useEffect(() => {
    if (!button) return
    const onPress = () => {
      pressedRef.current = true
    }
    const onClick = (event: Event) => {
      const clicks = (event as MouseEvent).detail
      // The tail of the click that opened it.
      if (clicks > 0 && !pressedRef.current) return
      event.stopPropagation()
      if (clicks > 1 || viewRef.current?.holdsOpen) return
      onClose()
    }
    button.addEventListener("pointerdown", onPress, true)
    button.addEventListener("click", onClick, true)
    return () => {
      button.removeEventListener("pointerdown", onPress, true)
      button.removeEventListener("click", onClick, true)
    }
  }, [button, onClose, viewRef])

  return (
    <DropdownViews
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      viewRef={viewRef}
    >
      <PopoverAnchor virtualRef={anchorRef} />
      <DropdownViewsContent
        ref={boxRef}
        align="end"
        aria-label={label}
        className="w-96"
        // The box itself takes the keyboard, not its first field: an Enter
        // still held down from opening it must not land on anything.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          boxRef.current?.focus()
        }}
        onInteractOutside={(event) => {
          if (button?.contains(event.target as Node)) {
            event.preventDefault()
            // A menu that opened this hands the keyboard back to its button
            // as it closes. It belongs in here.
            if (!pressedRef.current) boxRef.current?.focus()
            return
          }
          keepOpenForInnerBoxes(event)
          leftByMouseRef.current = !event.defaultPrevented
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (leftByMouseRef.current || !button?.isConnected) return
          ;(button as HTMLElement | SVGElement).focus()
        }}
      >
        {children}
      </DropdownViewsContent>
    </DropdownViews>
  )
}

/**
 * Where the spot is now. A button that is gone keeps its last place, so the
 * dropdown does not jump to the corner of the screen.
 */
function measured(spot: DropdownSpot) {
  if (!(spot instanceof Element)) {
    const { x, y } = spot
    const point = { x, y, left: x, right: x, top: y, bottom: y, width: 0, height: 0 }
    return {
      getBoundingClientRect: () => ({ ...point, toJSON: () => point }) as DOMRect,
    }
  }
  let last = spot.getBoundingClientRect()
  return {
    contextElement: spot,
    getBoundingClientRect: () => {
      const now = spot.getBoundingClientRect()
      if (spot.isConnected && now.width > 0) last = now
      return last
    },
  }
}

export function DropdownView({
  title,
  label,
  back = true,
  dirty = false,
  busy = false,
  scrolls = true,
  footer,
  onLeave,
  onSubmit,
  children,
}: {
  title: React.ReactNode
  /** What the back arrow is called when the title alone doesn't say it. */
  label?: string
  /**
   * Off for a dropdown with only this view in it. The name then stands without
   * an arrow, and leaving closes the dropdown.
   */
  back?: boolean
  /** Holds typed work. Back and Escape ask before throwing it away. */
  dirty?: boolean
  /** Something is being sent. Nothing leaves until it is done. */
  busy?: boolean
  /** Off when the content brings its own scrolling. */
  scrolls?: boolean
  /** The buttons under the scrolling part. */
  footer?: React.ReactNode
  /** Back to the view before this one, or shut. */
  onLeave: () => void
  /** Makes the content and the footer one form. */
  onSubmit?: () => void
  children: React.ReactNode
}) {
  const [asking, setAsking] = React.useState(false)
  const shownRef = React.useContext(ShownViewContext)

  const leave = () => {
    if (busy) return
    if (dirty) setAsking(true)
    else onLeave()
  }
  // Told afresh on every render, so the dropdown always asks the view as it is.
  React.useLayoutEffect(() => {
    if (!shownRef) return
    const view: ShownView = { holdsOpen: busy || dirty, leave }
    shownRef.current = view
    return () => {
      if (shownRef.current === view) shownRef.current = null
    }
  })

  const middle = scrolls ? (
    <ScrollArea
      className="flex min-h-0 flex-1 flex-col"
      viewportClassName="min-h-0 flex-1"
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3">{children}</div>
    </ScrollArea>
  ) : (
    children
  )
  const foot = footer ? (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-3 py-2">
      {footer}
    </div>
  ) : null

  return (
    <>
      <div className="shrink-0 border-b p-2">
        {back ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            // The row that had the keyboard is gone. A view that wants the
            // keyboard in a box of its own focuses it after this.
            autoFocus
            aria-label={label}
            disabled={busy}
            className="w-full justify-start"
            onClick={leave}
          >
            <ArrowLeftIcon className="size-4" />
            <span className="min-w-0 truncate">{title}</span>
          </Button>
        ) : (
          // Wraps rather than being cut: on a trade it names the wallet.
          <h2 className="px-2 py-1 text-sm font-medium wrap-break-word">
            {title}
          </h2>
        )}
      </div>
      {onSubmit ? (
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            // A dropdown can be drawn inside something that is a form itself.
            event.stopPropagation()
            onSubmit()
          }}
        >
          {middle}
          {foot}
        </form>
      ) : (
        <>
          {middle}
          {foot}
        </>
      )}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Discard changes?"
        description="These edits have not been saved. Going back now throws them away."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onConfirm={() => {
          setAsking(false)
          onLeave()
        }}
      />
    </>
  )
}
