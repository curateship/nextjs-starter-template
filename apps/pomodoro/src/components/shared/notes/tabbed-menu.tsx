import * as React from "react"
import { EllipsisVerticalIcon } from "lucide-react"

import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
import { ShownViewContext, type ShownView } from "@/components/shared/use-dropdown-at"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { keepOpenForInnerBoxes } from "@/components/shared/notes/pick-rows"
import { dropdownAction } from "@/lib/layout/dropdown-look"
import { cn } from "@/lib/utils"

/*
 * Copied from Project (`apps/project/src/components/project/my-settings-menu.tsx`)
 * for the Admin 3 panel design: Travel's trip ⋮ and activity ⋮ are this
 * menu (Tyler, 6 Nov 2026).
 */
export type MySettingsTab = {
  value: string
  label: string
  content: React.ReactNode
  /**
   * The tab's one action under its rows, such as Lock blocks or New plan,
   * drawn by the menu under a line across it, the same on every tab (Tyler,
   * 9 Nov 2026: "make both footer the same ui"). It stays in view when the
   * rows scroll. Use `MenuFooterButton`.
   */
  footer?: React.ReactNode
}

/** A tab's footer action: a full-width row with its icon, as every ⋮ footer is. */
export function MenuFooterButton({
  icon,
  disabled = false,
  onClick,
  children,
}: {
  icon: React.ReactNode
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      disabled={disabled}
      // The icon and the words start where a row's do.
      className={cn(dropdownAction, "gap-2 px-[5px]")}
      onClick={onClick}
    >
      {icon}
      {children}
    </Button>
  )
}

/**
 * The line over a menu's red row, edge to edge. It is a child of the tab's
 * `grid gap-3 p-3`, and so is the red row under it, which leaves 12px over
 * the line and 12px on all four sides of the row (Tyler, 30 Dec 2026, of
 * Directory's Delete person: "padding issue").
 */
export function MenuRedLine() {
  return <div aria-hidden className="-mx-3 border-t" />
}

/**
 * A tabbed ⋮'s open state and tab, held by the page so something outside the
 * menu can open it at one tab: a widget's Manage widgets opens the left
 * panel's ⋮ at Widgets (Tyler, 10 Nov 2026). Hand `open`, `tab` and their two
 * setters to `TabbedMenu`; `openAt` opens it showing that tab.
 */
export function useTabbedMenuState() {
  const [state, setState] = React.useState<{ open: boolean; tab: string | undefined }>({
    open: false,
    tab: undefined,
  })
  return {
    open: state.open,
    tab: state.tab,
    onOpenChange: React.useCallback((open: boolean) => setState((was) => ({ ...was, open })), []),
    onTabChange: React.useCallback((tab: string) => setState((was) => ({ ...was, tab })), []),
    openAt: React.useCallback((tab: string) => setState({ open: true, tab }), []),
  }
}

export type TabbedMenuState = ReturnType<typeof useTabbedMenuState>

/**
 * The ⋮ with tabbed settings that My settings is, shared by the task panel's
 * ⋮ (Tyler, 6 Nov 2026: "It needs to copy the Ui of the left panel tabs").
 * `open` and `onOpenChange` let the page close it from outside, `tab` and
 * `onTabChange` pick the tab from outside (`useTabbedMenuState`), and
 * `onCloseAutoFocus` sends the keyboard somewhere other than the ⋮.
 */
export function TabbedMenu({
  label,
  tabs,
  align = "start",
  width = "22.7rem",
  open: openFromOutside,
  onOpenChange,
  tab: tabFromOutside,
  onTabChange,
  onCloseAutoFocus,
  hideLoneTab = false,
  flat = false,
  asked = null,
  onAnswered,
}: {
  label: string
  tabs: MySettingsTab[]
  /**
   * One tab draws no tab bar: a lone tab names nothing to switch to. Only the
   * template's ⋮ asks for it so far (Tyler, 13 Dec 2026, picked "No lone tab
   * in template ⋮"); the other one-tab ⋮s keep their bar until he says.
   */
  hideLoneTab?: boolean
  /**
   * The flat look its rows in `menu-views.tsx` have: a light grey tab row
   * (Tyler, 30 Dec 2026: "add faint light gray bg to header", then "make it a
   * bit darker"). A ⋮ whose rows
   * still sit in boxes leaves it off.
   */
  flat?: boolean
  /** The id of a row in `menu-views.tsx` to open at, as an address can name one. */
  asked?: string | null
  /** That row has opened. */
  onAnswered?: () => void
  align?: "start" | "end"
  /** Its widest, as a CSS length; a phone gets the screen less 2rem. */
  width?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** The tab showing, when the page holds it; undefined shows the first. */
  tab?: string
  onTabChange?: (tab: string) => void
  onCloseAutoFocus?: (event: Event) => void
}) {
  const [ownOpen, setOwnOpen] = React.useState(false)
  const open = openFromOutside ?? ownOpen
  const [ownTab, setOwnTab] = React.useState(tabs[0]?.value ?? "")
  const tab = onTabChange ? (tabFromOutside ?? tabs[0]?.value ?? "") : ownTab
  const setTab = (next: string) => {
    if (onTabChange) onTabChange(next)
    else setOwnTab(next)
  }
  // A row's own view, open over the tabs in the same box (`menu-views.tsx`).
  const [openView, setOpenView] = React.useState<string | null>(null)
  const [viewSpot, setViewSpot] = React.useState<HTMLElement | null>(null)
  const views = { spot: viewSpot, shown: openView, show: setOpenView, asked, answered: () => onAnswered?.() }
  // What the open view says of itself. Always empty in a menu with no views.
  const shownRef = React.useRef<ShownView | null>(null)
  // Opened from its own ⋮, it starts on the first tab.
  function change(next: boolean) {
    // Typed work, or something being sent, holds the menu open.
    if (!next && shownRef.current?.holdsOpen) return
    setOpenView(null)
    if (!next && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (next) setTab(tabs[0]?.value ?? "")
    if (openFromOutside === undefined) setOwnOpen(next)
    onOpenChange?.(next)
  }
  const shown = tabs.find((item) => item.value === tab) ?? tabs[0]
  return (
    <MenuViewsContext.Provider value={views}>
    <ShownViewContext.Provider value={shownRef}>
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} data-more-button="" className={cn(open && "bg-muted")}>
          <EllipsisVerticalIcon className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        collisionPadding={16}
        aria-label={label}
        onCloseAutoFocus={onCloseAutoFocus}
        onInteractOutside={keepOpenForInnerBoxes}
        // A box inside that uses Escape itself, such as a new habit's name, keeps it.
        onEscapeKeyDown={(event) => {
          // Inside a view, Escape goes back one.
          if (shownRef.current) {
            event.preventDefault()
            shownRef.current.leave()
            return
          }
          // The key's own target: the box may already be gone by the time this runs.
          if (event.target instanceof Element && event.target.closest("[data-own-escape]")) event.preventDefault()
        }}
        // 28rem, then 10% narrower twice (Tyler, 6 Nov 2026: "reduce the dropdown by 10%
        // width", then "Reduce width by 10% more").
        style={{ width: `min(${width}, calc(100vw - 2rem))` }}
        className={cn(
          "gap-0 p-0",
          // Cuts the grey tab row to the box's round corners.
          flat && "overflow-hidden",
          // A view is never taller than the screen has room for: its middle scrolls.
          openView
            ? "max-h-[min(44rem,var(--radix-popover-content-available-height))] overflow-hidden"
            : // Nor are the tabs: their list scrolls, so a phone reaches the last
              // row. Half the screen is always free on one side of the ⋮, so a ⋮
              // low on the page opens upwards instead of squeezing in below.
              "max-h-[max(50vh-2rem,var(--radix-popover-content-available-height))]"
        )}
      >
        <div ref={setViewSpot} className={openView ? "flex min-h-0 flex-1 flex-col" : "hidden"} />
        <div className={openView ? "hidden" : "contents"}>
        {/* Underlined, from the left, 32px apart (Tyler, 6 Nov 2026: "the tabs align to
            left and add more spacings, its too condensed", then "a bit more space for the
            tabs"). The line under the tab showing sits on the row's own divider. */}
        {tabs.length > 1 || !hideLoneTab ? (
          <div className={cn("flex h-12 shrink-0 items-stretch border-b px-3", flat && "bg-muted")}>
            <DashboardTabs
              style="underline"
              className="my-0 [&_[role=tablist]]:gap-8"
              value={shown?.value ?? ""}
              onValueChange={setTab}
              tabs={tabs.map(({ value, label }) => ({ value, label }))}
            />
          </div>
        ) : null}
        <ScrollArea className="flex min-h-0 flex-col" viewportClassName="max-h-[min(75vh,44rem)] min-h-0">
          {/* Plain rows, no lines between them (Tyler, 6 Nov 2026: "Remove email and dividers"). A tab's content
              brings its own space, `grid gap-3 p-3`, the same on every side. */}
          <div className="grid grid-cols-[minmax(0,1fr)]">{shown?.content}</div>
        </ScrollArea>
        {shown?.footer ? <div className={cn("shrink-0 border-t px-1.5 py-1", flat && "bg-muted/50")}>{shown.footer}</div> : null}
        </div>
      </PopoverContent>
    </Popover>
    </ShownViewContext.Provider>
    </MenuViewsContext.Provider>
  )
}
