import * as React from "react"
import { CheckIcon, ChevronDownIcon, ChevronRightIcon } from "lucide-react"
import { createPortal } from "react-dom"

import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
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
 * value), and rows that open inside the same box under a back arrow, in
 * place of a second box beside it.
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

/** A plain row in a dropdown: its icon, its name, and its value (Tyler, 31 Dec 2026: "Add icon to label", then "remove arrow"). */
const MenuRow = React.forwardRef<
  HTMLButtonElement,
  { icon: React.ReactNode; label: React.ReactNode; value?: React.ReactNode; empty?: boolean } & Omit<React.ComponentProps<"button">, "value">
>(function MenuRow({ icon, label, value, empty = false, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        dropdownRow,
        "gap-3 disabled:cursor-default disabled:opacity-60",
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

/** A row whose choices open in the same box: one click picks and goes back. */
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
  /** Behind an "i" beside its name, over the choices. */
  tip?: React.ReactNode
  value: React.ReactNode
  empty?: boolean
  options: { value: string; label: React.ReactNode }[]
  selected: string
  onPick: (value: string) => void
}) {
  return (
    <MenuViewRow
      id={id}
      icon={icon}
      label={label}
      value={value}
      empty={empty}
      view={(leave) => (
        <DropdownView title={label} tip={tip} flush onLeave={leave}>
          <div role="radiogroup" aria-label={label} className="grid p-1.5">
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={option.value === selected}
                className={cn(
                  dropdownRow,
                  focusRingInset
                )}
                onClick={() => {
                  if (option.value !== selected) onPick(option.value)
                  leave()
                }}
              >
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.value === selected ? <CheckIcon aria-hidden className="size-4 shrink-0" /> : null}
              </button>
            ))}
          </div>
        </DropdownView>
      )}
    />
  )
}
