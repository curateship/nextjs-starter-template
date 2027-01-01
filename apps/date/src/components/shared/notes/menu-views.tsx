import * as React from "react"
import { CheckIcon, ChevronDownIcon, ChevronRightIcon } from "lucide-react"
import { createPortal } from "react-dom"

import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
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
      <CollapsibleContent data-collapse-key={noFlashKey} className={form ? "p-3" : "p-1.5"}>
        {form ? <div className="grid grid-cols-[minmax(0,1fr)] gap-3">{children}</div> : children}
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
    /** Keeps room after the name for an "i" laid over it. */
    tipRoom?: boolean
  } & Omit<React.ComponentProps<"button">, "value">
>(function MenuRow({ icon, label, value, empty = false, tipRoom = false, className, ...props }, ref) {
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
      <span className={cn("min-w-0 flex-1 truncate text-right text-muted-foreground", empty && "text-muted-foreground/70")}>
        {value}
      </span>
    </button>
  )
})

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
  disabled?: boolean
  view: (leave: () => void) => React.ReactNode
}) {
  const { buttonRef, show, draw } = useMenuView(id)
  return (
    <>
      <MenuRow ref={buttonRef} onClick={show} {...look} />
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
 * right side").
 */
export function MenuChoiceRow({
  id,
  icon,
  label,
  tip,
  value,
  empty,
  options,
  selected,
  onPick,
}: {
  id: string
  icon: React.ReactNode
  label: string
  /** Behind an "i" after its name. */
  tip?: React.ReactNode
  value: React.ReactNode
  empty?: boolean
  options: { value: string; label: React.ReactNode }[]
  selected: string
  onPick: (value: string) => void
}) {
  const row = (
    // Not modal, or a small box another row has open would never hear the click and would stay open behind this one.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <MenuRow data-menu-row={id} icon={icon} label={label} value={value} empty={empty} tipRoom={Boolean(tip)} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={16} className="w-max max-w-64 min-w-40">
        {options.map((option) => (
          <DropdownMenuItem key={option.value} onSelect={() => (option.value === selected ? undefined : onPick(option.value))}>
            <span className="truncate">{option.label}</span>
            {option.value === selected ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
  if (!tip) return row
  return (
    <div className="relative">
      {row}
      {/* A button can't hold another, so the "i" lies over the row, after the name's own width. */}
      <div className="pointer-events-none absolute inset-y-0 left-1.5 flex items-center gap-2 text-sm">
        <span aria-hidden className="size-4 shrink-0" />
        <span aria-hidden data-name={label} className="invisible before:content-[attr(data-name)]" />
        <InfoTip about={label} tip={tip} className="pointer-events-auto" />
      </div>
    </div>
  )
}
