import * as React from "react"
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react"
import { createPortal } from "react-dom"

import { MenuViewsContext, OpenBandContext } from "@/components/shared/notes/menu-views-context"
import { BoxDropdown, ChoiceDropdown } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { InfoTip } from "@/components/ui/field-label"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { dropdownAction, dropdownRow } from "@/lib/layout/dropdown-look"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { HOVER_ARROW } from "@/lib/layout/hover-arrow"
import { collapseStorageKey, useRememberedCollapse } from "@/lib/remembered-choice"
import { cn } from "@/lib/utils"

/**
 * The flat look of a tabbed ⋮ (Tyler, 30 Dec 2026, drawing the left panel's:
 * grey headings edge to edge that fold, then plain rows with their
 * value). A row with a few choices drops them. One with a lot in it opens
 * inside the same box under a back arrow.
 *
 * A ⋮ asks for it by using these in place of `PickGroup` and `PickMenuRow`.
 * One that doesn't, in an app that has not moved yet, keeps the boxed look.
 */

/**
 * A grey heading that folds what is under it, across the dropdown's whole
 * width. For three rows or more that belong together. One or two stand in the
 * tab with no heading over them (Tyler, 31 Dec 2026: "1 or 2 off fields should
 * not be in a toggle").
 */
export function MenuBand({
  storageId,
  icon,
  title,
  tip,
  form = false,
  openWhen = false,
  children,
}: {
  /** Plain characters only; it names the band's remembered open or shut state. */
  storageId: string
  icon: React.ReactNode
  title: string
  /** Behind an "i" after the title. */
  tip?: React.ReactNode
  /** Holds boxes to type in, one part of a form, so it has more room than rows need. */
  form?: boolean
  /** Opens it each time this turns true, such as for a box inside that stops the save. */
  openWhen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen, noFlashKey] = useRememberedCollapse(collapseStorageKey.settingsCard(storageId))
  const openBand = React.useCallback(() => setOpen(true), [setOpen])
  // While a row is asked for, a folded band draws its rows unseen, so the one asked for can unfold it.
  const looking = typeof React.useContext(MenuViewsContext)?.asked === "string"
  // Before the frame is drawn, so whoever asked can put the keyboard in a box inside.
  useEffectBeforePaint(() => {
    if (openWhen) setOpen(true)
  }, [openWhen, setOpen])
  return (
    // Up 1px, so its top line lands on the line above it and never doubles. The
    // last one, folded, leaves its bottom line to the menu's footer or edge.
    <Collapsible open={open} onOpenChange={setOpen} className="-mt-px last:data-[state=closed]:[&>div:first-child]:border-b-0">
      {/* Grey only while it is open (Tyler, 30 Dec 2026: "when its collapsed, it should be white"). */}
      <div className={cn("group/arrow flex min-h-11 items-center gap-1.5 border-y px-3", open && "bg-muted/50")}>
        <h3 className="min-w-0 text-sm font-semibold">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className={cn("flex min-h-8 max-w-full cursor-pointer items-center gap-2 rounded-md select-none [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground", focusRingInset)}
            >
              {icon}
              <span className="truncate">{title}</span>
            </button>
          </CollapsibleTrigger>
        </h3>
        {tip ? <InfoTip about={title} tip={tip} /> : null}
        <FoldArrow open={open} />
      </div>
      <CollapsibleContent
        data-collapse-key={noFlashKey}
        forceMount={looking || undefined}
        className={cn(form ? "p-3" : "p-1.5", looking && !open && "hidden")}
      >
        <OpenBandContext.Provider value={openBand}>
          {form ? <div className="grid grid-cols-[minmax(0,1fr)] gap-3">{children}</div> : children}
        </OpenBandContext.Provider>
      </CollapsibleContent>
    </Collapsible>
  )
}

/** The rest of a heading's line, with its arrow at the end: the mouse's way to fold it, and never a second stop for the keyboard. */
function FoldArrow({ open }: { open: boolean }) {
  return (
    <CollapsibleTrigger asChild>
      <button type="button" tabIndex={-1} aria-hidden className="flex min-h-8 flex-1 cursor-pointer items-center justify-end text-muted-foreground">
        <ChevronDownIcon className={cn("size-4 transition-[opacity,transform] duration-200", HOVER_ARROW, !open && "-rotate-90")} />
      </button>
    </CollapsibleTrigger>
  )
}

/**
 * A heading that opens a panel of its own in the same box instead of folding,
 * for a form too long to show at once, such as a plan's groups.
 */
export function MenuPanelRow({
  id,
  icon,
  title,
  onOpen,
}: {
  id: string
  icon: React.ReactNode
  title: string
  onOpen: () => void
}) {
  return (
    <button
      id={id}
      type="button"
      className={cn(
        "group/arrow flex min-h-11 w-full cursor-pointer items-center gap-2 border-b px-3 text-left text-sm font-semibold last:border-b-0 hover:bg-muted/50 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground",
        focusRingInset
      )}
      onClick={onOpen}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{title}</span>
      <ChevronRightIcon aria-hidden className={HOVER_ARROW} />
    </button>
  )
}

/** Amber, as a record's Details shows something missing. */
const MISSING = "text-amber-700 dark:text-amber-300"

/**
 * A plain row in a dropdown: its icon, its name, and its value (Tyler, 31 Dec
 * 2026: "Add icon to label", then "remove arrow"). On its own it is the trigger
 * of a small box that drops from it, such as a name to type, and stays grey
 * while that is open.
 */
export const MenuRow = React.forwardRef<
  HTMLButtonElement,
  {
    icon: React.ReactNode
    label: React.ReactNode
    value?: React.ReactNode
    empty?: boolean
    /** The value says what is missing, such as "Needs a key": it reads in orange. */
    missing?: boolean
    /** Keeps room after the name for an "i" laid over it. */
    tipRoom?: boolean
  } & Omit<React.ComponentProps<"button">, "value">
>(function MenuRow({ icon, label, value, empty = false, missing = false, tipRoom = false, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        dropdownRow,
        "gap-3 disabled:cursor-default disabled:opacity-60 data-[state=open]:bg-accent",
        focusRingInset,
        className
      )}
      {...props}
    >
      <span className="flex min-w-0 shrink-0 items-center gap-2">
        <span aria-hidden className="grid size-4 shrink-0 place-items-center text-muted-foreground [&>svg]:size-4">
          {icon}
        </span>
        {label}
        {tipRoom ? <span aria-hidden className="size-3.5 shrink-0" /> : null}
      </span>
      <span className={cn("min-w-0 flex-1 truncate text-right text-muted-foreground", empty && "text-muted-foreground/70", missing && MISSING)}>
        {value}
      </span>
    </button>
  )
})

/** A row with an "i" after its name. A button can't hold another, so the "i" lies over the row, after the name's own width. */
function RowTip({ label, tip, children }: { label: string; tip?: React.ReactNode; children: React.ReactNode }) {
  if (!tip) return children
  return (
    <div className="relative">
      {children}
      <div className="pointer-events-none absolute inset-y-0 left-1.5 flex items-center gap-2 text-sm">
        <span aria-hidden className="size-4 shrink-0" />
        <span aria-hidden data-name={label} className="invisible before:content-[attr(data-name)]" />
        <InfoTip about={label} tip={tip} className="pointer-events-auto" />
      </div>
    </div>
  )
}

/**
 * Opens a row by itself when an address asked for it (`TabbedMenu`'s `asked`),
 * unfolding the band it is in first. Answers with the ref its button takes.
 */
function useAskedRow(id: string, open: () => void) {
  const views = React.useContext(MenuViewsContext)
  const openBand = React.useContext(OpenBandContext)
  const rowRef = React.useRef<HTMLButtonElement>(null)
  const asked = views?.asked === id
  const latest = React.useRef(() => {})
  useEffectBeforePaint(() => {
    latest.current = () => {
      views?.answered()
      rowRef.current?.scrollIntoView({ block: "nearest" })
      rowRef.current?.focus()
      open()
    }
  })
  React.useEffect(() => {
    if (!asked) return
    openBand?.()
    // Two frames on, the band has unfolded and the ⋮ has put the keyboard on its first tab.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => latest.current())
    })
    return () => cancelAnimationFrame(frame)
  }, [asked, openBand])
  return rowRef
}

/**
 * Something that opens a view inside its ⋮. What opened it stays drawn behind
 * the view, only hidden, so the view always shows the values as they are now
 * and the keyboard lands back on the row it came from.
 */
function useMenuView(id: string) {
  const views = React.useContext(MenuViewsContext)
  const buttonRef = React.useRef<HTMLButtonElement>(null)
  const open = views?.shown === id
  const wasOpen = React.useRef(false)
  React.useEffect(() => {
    if (wasOpen.current && !open) buttonRef.current?.focus()
    wasOpen.current = open
  }, [open])
  return {
    buttonRef,
    show: () => views?.show(id),
    draw: (view: (leave: () => void) => React.ReactNode) =>
      open && views?.spot ? createPortal(view(() => views.show(null)), views.spot) : null,
  }
}

/** A row that opens its own view in the same box. The view is a `DropdownView`. */
export function MenuViewRow({
  id,
  view,
  ...look
}: {
  id: string
  icon: React.ReactNode
  label: React.ReactNode
  value?: React.ReactNode
  empty?: boolean
  missing?: boolean
  disabled?: boolean
  view: (leave: () => void) => React.ReactNode
}) {
  const { buttonRef, show, draw } = useMenuView(id)
  const askedRef = useAskedRow(id, show)
  return (
    <>
      <MenuRow
        ref={(button) => {
          buttonRef.current = button
          askedRef.current = button
        }}
        data-menu-row={id}
        onClick={show}
        {...look}
      />
      {draw(view)}
    </>
  )
}

/** The action at a tab's foot, such as New plan, when it opens a view in the same box. */
export function MenuViewFooterButton({
  id,
  icon,
  view,
  children,
}: {
  id: string
  icon: React.ReactNode
  view: (leave: () => void) => React.ReactNode
  children: React.ReactNode
}) {
  const { buttonRef, show, draw } = useMenuView(id)
  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        variant="ghost"
        className={dropdownAction}
        onClick={show}
      >
        {icon}
        {children}
      </Button>
      {draw(view)}
    </>
  )
}

/** A small button at the end of a row, such as a pencil, when it opens a view in the same box. */
export function MenuViewIconButton({
  id,
  label,
  className,
  view,
  children,
}: {
  id: string
  label: string
  className?: string
  view: (leave: () => void) => React.ReactNode
  children: React.ReactNode
}) {
  const { buttonRef, show, draw } = useMenuView(id)
  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        className={cn("shrink-0 text-muted-foreground", className)}
        onClick={show}
      >
        {children}
      </Button>
      {draw(view)}
    </>
  )
}

/**
 * A row with a few choices. They drop under its value, at the row's right edge,
 * with the ⋮ still there, and one click picks (Tyler, 1 Jan 2027: "Simple
 * fields in the 3 dot dropdown does not need open its own panel. Those are
 * reserved for settings with a lot of options", then "should appear on the
 * right side"). Twelve or more have a search box over them, and `ask` is the
 * question a pick that changes a lot asks first.
 */
export function MenuChoiceRow({
  id,
  icon,
  label,
  tip,
  value,
  empty,
  missing,
  ...choices
}: {
  id: string
  icon: React.ReactNode
  label: string
  /** Behind an "i" after its name. */
  tip?: React.ReactNode
  value: React.ReactNode
  empty?: boolean
  missing?: boolean
} & Pick<React.ComponentProps<typeof ChoiceDropdown>, "options" | "selected" | "onPick" | "ask" | "searchLabel" | "noMatch">) {
  const [opened, setOpened] = React.useState(false)
  const rowRef = useAskedRow(id, () => setOpened(true))
  return (
    <RowTip label={label} tip={tip}>
      <ChoiceDropdown {...choices} label={label} align="end" modal={false} open={opened || undefined} onClose={() => setOpened(false)}>
        {() => <MenuRow ref={rowRef} data-menu-row={id} icon={icon} label={label} value={value} empty={empty} missing={missing} tipRoom={Boolean(tip)} />}
      </ChoiceDropdown>
    </RowTip>
  )
}

/** A row that is only on or off: one click flips it, and the same click puts it back (Tyler's polish pick, 1 Jan 2027). */
export function MenuSwitchRow({
  id,
  icon,
  label,
  tip,
  on,
  missing,
  onChange,
}: {
  id: string
  icon: React.ReactNode
  label: string
  /** The whole sentence, behind an "i": an on or off row has no inside to say it in. */
  tip: React.ReactNode
  on: boolean
  /** What it needs before it works, in place of "On", in orange. */
  missing?: string | null
  onChange: (on: boolean) => void
}) {
  const rowRef = useAskedRow(id, () => {})
  return (
    <RowTip label={label} tip={tip}>
      <MenuRow
        ref={rowRef}
        data-menu-row={id}
        role="switch"
        aria-checked={on}
        icon={icon}
        label={label}
        value={on ? (missing ?? "On") : "Off"}
        empty={!on}
        missing={on && Boolean(missing)}
        tipRoom
        onClick={() => onChange(!on)}
      />
    </RowTip>
  )
}

/** A row that does one thing as it is clicked. `value` says how it went. */
export function MenuActionRow({
  id,
  icon,
  label,
  tip,
  value,
  busy = false,
  onClick,
}: {
  id: string
  icon: React.ReactNode
  label: string
  tip?: React.ReactNode
  value?: React.ReactNode
  busy?: boolean
  onClick: () => void
}) {
  const rowRef = useAskedRow(id, () => {})
  return (
    <RowTip label={label} tip={tip}>
      <MenuRow
        ref={rowRef}
        data-menu-row={id}
        icon={icon}
        label={label}
        value={<span role="status">{value}</span>}
        tipRoom={Boolean(tip)}
        aria-disabled={busy || undefined}
        onClick={() => (busy ? undefined : onClick())}
      />
    </RowTip>
  )
}

/**
 * A row whose small box of one field drops from its right edge and saves as it
 * is left. `wide="writing"` is for long text.
 *
 * Everything after `wide` is optional, and a row without them is as it was:
 * - `title` is a name over the box, for a row whose own name is too short.
 * - `footer` is the box's buttons, in the grey footer.
 * - `disabled` greys the row, which then opens nothing.
 * - `open` and `onOpenChange` let whoever draws the row hold the box open or shut.
 * - `onLeave` is called as the box shuts, however it shuts.
 */
export function MenuBoxRow({
  id,
  icon,
  label,
  tip,
  value,
  empty,
  missing,
  wide,
  title,
  footer,
  disabled = false,
  open: openFromOutside,
  onOpenChange,
  onLeave,
  children,
}: {
  id: string
  icon: React.ReactNode
  label: string
  tip?: React.ReactNode
  value: React.ReactNode
  empty?: boolean
  missing?: boolean
  title?: React.ReactNode
  /** Handed what shuts the box, for a button that does. */
  footer?: React.ReactNode | ((close: () => void) => React.ReactNode)
  disabled?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onLeave?: () => void
  /** Handed what shuts the box, for a field whose Enter does, and whether the box is open, for what is read only then. */
  children: React.ReactNode | ((close: () => void, open: boolean) => React.ReactNode)
} & Pick<React.ComponentProps<typeof BoxDropdown>, "wide">) {
  const [ownOpen, setOwnOpen] = React.useState(false)
  const open = openFromOutside ?? ownOpen
  const setOpen = (next: boolean) => {
    if (next && disabled) return
    setOwnOpen(next)
    onOpenChange?.(next)
    if (open && !next) onLeave?.()
  }
  const close = () => setOpen(false)
  const rowRef = useAskedRow(id, () => setOpen(true))
  return (
    <RowTip label={label} tip={tip}>
      <BoxDropdown
        label={label}
        align="end"
        wide={wide}
        open={open}
        onOpenChange={setOpen}
        title={title}
        footer={typeof footer === "function" ? footer(close) : footer}
        trigger={() => (
          <MenuRow
            ref={rowRef}
            data-menu-row={id}
            icon={icon}
            label={label}
            value={value}
            empty={empty}
            missing={missing}
            tipRoom={Boolean(tip)}
            disabled={disabled}
          />
        )}
      >
        {typeof children === "function" ? children(close, open) : children}
      </BoxDropdown>
    </RowTip>
  )
}
