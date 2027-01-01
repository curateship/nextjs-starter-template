import * as React from "react"
import { ArrowLeftIcon, Loader2Icon } from "lucide-react"

import { keepOpenForInnerBoxes } from "@/components/shared/notes/pick-rows"
import {
  ShownViewContext,
  type DropdownSpot,
  type ShownView,
} from "@/components/shared/use-dropdown-at"
import { Button } from "@/components/ui/button"
import { InfoTip } from "@/components/ui/field-label"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { onSingleClick } from "@/lib/on-single-click"
import { cn } from "@/lib/utils"

/**
 * A dropdown that holds what used to be a window (Tyler, 30 Dec 2026: "I want
 * all modals to be dropdowns"), copied from Trade's `dropdown-view.tsx`.
 *
 * `DropdownViews` is the dropdown, `DropdownViewsContent` its box, and each
 * thing shown in the box is a `DropdownView`. The view says whether it holds
 * typed work or is sending something, and the dropdown stays open for it:
 * a click outside, or on the button that opened it, throws nothing away.
 * `workspace/docs/ui/dropdowns-that-replaced-windows.md` has the rules.
 */

/** The usual width, kept through every view, so a path never changes size. */
const DROPDOWN_WIDTH = "20.4rem"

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
  style,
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
        "max-h-[min(44rem,var(--radix-popover-content-available-height))] max-w-[calc(100vw-1rem)] gap-0 overflow-hidden p-0",
        className
      )}
      style={{ width: DROPDOWN_WIDTH, ...style }}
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
  beside = false,
  width,
  onClose,
  children,
}: {
  spot: DropdownSpot
  viewRef: React.RefObject<ShownView | null>
  label: string
  /** To the right of a row in the left panel, where there is room; under it on a phone. */
  beside?: boolean
  /** For a form too wide for the usual one. */
  width?: string
  onClose: () => void
  children: React.ReactNode
}) {
  const [anchorRef] = React.useState(() => ({ current: measured(spot) }))
  const [toTheRight] = React.useState(
    () => beside && measured(spot).getBoundingClientRect().right + 360 < window.innerWidth
  )
  const boxRef = React.useRef<HTMLDivElement>(null)
  /** Where the keyboard last was in here. */
  const typingInRef = React.useRef<HTMLElement | null>(null)
  const button = spot instanceof Element ? spot : null
  /** The mouse went down on the button after the dropdown opened. */
  const pressedRef = React.useRef(false)
  const leftByMouseRef = React.useRef(false)
  /** A key or the mouse was used since it opened. */
  const usedRef = React.useRef(false)
  React.useEffect(() => {
    const onUse = () => {
      usedRef.current = true
    }
    document.addEventListener("pointerdown", onUse, true)
    document.addEventListener("keydown", onUse, true)
    return () => {
      document.removeEventListener("pointerdown", onUse, true)
      document.removeEventListener("keydown", onUse, true)
    }
  }, [])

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
        style={width ? { width } : undefined}
        onFocusCapture={(event) => {
          typingInRef.current = event.target
        }}
        side={toTheRight ? "right" : "bottom"}
        align={toTheRight ? "start" : "end"}
        sideOffset={toTheRight ? 12 : 4}
        aria-label={label}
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
            if (!pressedRef.current)
              (typingInRef.current?.isConnected ? typingInRef.current : boxRef.current)?.focus()
            return
          }
          // Nobody has touched anything yet, so the keyboard was moved by the box
          // this one took over from, which hands it back to its line as it
          // closes. Shutting here would throw the question away unread.
          if (!usedRef.current && event.type === "dismissableLayer.focusOutside") {
            event.preventDefault()
            // A window opened from in here holds the keyboard itself. Taking it
            // back would have the two hand it to each other without end.
            const inWindow =
              event.target instanceof Element &&
              event.target.closest("[data-slot=dialog-content], [data-slot=sheet-content]")
            if (!inWindow) boxRef.current?.focus()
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
  tip,
  back = true,
  dirty = false,
  holdOpen = false,
  busy = false,
  scrolls = true,
  flush = false,
  footer,
  onLeave,
  onSubmit,
  children,
}: {
  title: React.ReactNode
  /** What the back arrow is called when the title alone doesn't say it. */
  label?: string
  /** Behind an "i" after the name. */
  tip?: React.ReactNode
  /**
   * Off for a dropdown with only this view in it. The name then stands without
   * an arrow, and leaving closes the dropdown.
   */
  back?: boolean
  /** Holds typed work. Back and Escape ask before throwing it away. */
  dirty?: boolean
  /**
   * Typed work waits behind this view, such as the form a question was asked
   * from: a click outside leaves it open, and going back asks nothing.
   */
  holdOpen?: boolean
  /** Something is being sent. Nothing leaves until it is done. */
  busy?: boolean
  /** Off when the content brings its own scrolling. */
  scrolls?: boolean
  /** No space round the content, for rows and headings that run edge to edge. */
  flush?: boolean
  /** The buttons under the scrolling part. */
  footer?: React.ReactNode
  /** Back to the view before this one, or shut. */
  onLeave: () => void
  /** Makes the content and the footer one form. */
  onSubmit?: () => void
  children: React.ReactNode
}) {
  // "Discard changes?" takes the view's place in the same box. What was typed
  // stays drawn behind it, only hidden, so Keep editing loses nothing.
  const [asking, setAsking] = React.useState(false)
  const shownRef = React.useContext(ShownViewContext)
  const headRef = React.useRef<HTMLDivElement>(null)
  const typingInRef = React.useRef<HTMLElement | null>(null)

  const keepEditing = () => {
    setAsking(false)
    // The field is hidden until this is drawn.
    requestAnimationFrame(() => typingInRef.current?.focus())
  }
  const leave = () => {
    if (busy) return
    if (asking) keepEditing()
    else if (dirty) {
      typingInRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      setAsking(true)
      headRef.current?.querySelector("button")?.focus()
    } else onLeave()
  }
  // Told afresh on every render, so the dropdown always asks the view as it is.
  React.useLayoutEffect(() => {
    if (!shownRef) return
    const view: ShownView = { holdsOpen: busy || dirty || holdOpen, leave }
    shownRef.current = view
    return () => {
      if (shownRef.current === view) shownRef.current = null
    }
  })

  const middle = scrolls ? (
    <ViewMiddle flush={flush}>{children}</ViewMiddle>
  ) : (
    children
  )
  const foot = footer ? <ViewFoot>{footer}</ViewFoot> : null
  const hiddenWhileAsking = asking ? "hidden" : "flex min-h-0 flex-1 flex-col"

  return (
    <>
      <div ref={headRef} className="flex shrink-0 items-center gap-1 border-b bg-muted px-1 py-2">
        {back || asking ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            // The row that had the keyboard is gone. A view that wants the
            // keyboard in a box of its own focuses it after this.
            autoFocus
            aria-label={asking ? "Keep editing" : label}
            disabled={busy}
            // As wide as its words, never the whole line (Tyler, 30 Dec 2026:
            // "the button shouldnt highlight the whole row"). A question's name
            // wraps rather than being cut.
            // Its own hover shade: the usual one is the header's grey.
            className="h-auto min-h-8 max-w-full min-w-0 shrink justify-start py-1 text-left whitespace-normal hover:bg-foreground/8 dark:hover:bg-foreground/10"
            onClick={leave}
          >
            <ArrowLeftIcon className="size-4 shrink-0" />
            <span className="min-w-0 wrap-break-word">
              {asking ? "Discard changes?" : title}
            </span>
          </Button>
        ) : (
          // Wraps rather than being cut: it can name a person.
          <h2 className="min-w-0 px-2 py-1.5 text-sm font-medium wrap-break-word">
            {title}
          </h2>
        )}
        {tip && !asking ? (
          <InfoTip
            about={typeof title === "string" ? title : undefined}
            tip={tip}
            className="mr-2"
          />
        ) : null}
      </div>
      {onSubmit ? (
        <form
          // What is wrong is said the app's way, never in the browser's own bubble.
          noValidate
          className={hiddenWhileAsking}
          onKeyDown={(event) => {
            // An Enter still held down from opening this never sends it.
            if (event.key === "Enter" && event.repeat) event.preventDefault()
          }}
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
        <div className={hiddenWhileAsking}>
          {middle}
          {foot}
        </div>
      )}
      {asking ? (
        <>
          <ViewMiddle>
            <p className="text-sm text-muted-foreground">
              These edits have not been saved. Leaving now throws them away.
            </p>
          </ViewMiddle>
          <ViewFoot>
            <Button type="button" variant="outline" size="sm" onClick={keepEditing}>
              Keep editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={onSingleClick(onLeave)}
            >
              Discard changes
            </Button>
          </ViewFoot>
        </>
      ) : null}
    </>
  )
}

function ViewMiddle({ flush = false, children }: { flush?: boolean; children: React.ReactNode }) {
  return (
    <ScrollArea
      className="flex min-h-0 flex-1 flex-col"
      viewportClassName="min-h-0 flex-1"
    >
      <div className={cn("grid grid-cols-[minmax(0,1fr)]", !flush && "gap-3 p-3")}>
        {children}
      </div>
    </ScrollArea>
  )
}

function ViewFoot({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t bg-muted/50 px-3 py-2.5">
      {children}
    </div>
  )
}

/**
 * An "are you sure?" question in a dropdown: what will happen in words, then
 * Cancel and the button that does it. The second click of a double-click
 * never answers it, and nothing leaves while it is being done.
 */
export function QuestionView({
  title,
  description,
  confirmLabel,
  destructive = true,
  cancelLabel = "Cancel",
  busy = false,
  disabled = false,
  back = true,
  holdOpen,
  onLeave,
  onConfirm,
  children,
}: {
  title: React.ReactNode
  description: React.ReactNode
  confirmLabel: React.ReactNode
  /** Only for a question where "Cancel" is the wrong word, e.g. "Keep editing". */
  cancelLabel?: React.ReactNode
  /** Off for something that can be undone. */
  destructive?: boolean
  busy?: boolean
  /** The answer can't be given yet, such as while a count is being read. */
  disabled?: boolean
  /** Off when the question is the dropdown's only view. */
  back?: boolean
  holdOpen?: boolean
  onLeave: () => void
  onConfirm: () => void
  /** A choice the question needs, under its words. */
  children?: React.ReactNode
}) {
  return (
    <DropdownView
      title={title}
      back={back}
      busy={busy}
      holdOpen={holdOpen}
      onLeave={onLeave}
      footer={
        <>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onLeave}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            size="sm"
            disabled={busy || disabled}
            onClick={onSingleClick(onConfirm)}
          >
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm text-muted-foreground">{description}</div>
      {children}
    </DropdownView>
  )
}
