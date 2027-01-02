import * as React from "react"
import { ListChecksIcon, SettingsIcon, TextCursorInputIcon } from "lucide-react"

import { PointAnchor } from "@/components/crm/point-anchor"
import { ChoiceMenu } from "@/components/shared/choice-menu"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { DashboardToolbarButton, DashboardToolbarSearch } from "@/components/shared/dashboard-toolbar"
import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import type { ChoiceChange } from "@/components/shared/picked-value"
import { RenameBox, type RowRename } from "@/components/shared/rename-box"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { cn } from "@/lib/utils"

export type RowMenuItem = {
  label: string
  icon: React.ReactNode
  onSelect: () => void
  /** Drawn red, under a line of its own, last. */
  destructive?: boolean
}

/**
 * A row's right-click menu, at the pointer (the Admin 3 panel design, "A
 * row's right-click menu"): Select first, "Hide select" while on, Rename, then
 * the values that can be picked from a list, each dropping the same choices its
 * cell does (Tyler's polish pick, 1 Jan 2027: a narrow table has no room for
 * the cells), then the row's own actions, then the destructive one under a line.
 */
export function CrmRowMenu({
  at,
  massSelect,
  rename,
  changes = [],
  around = (choices) => choices,
  items,
  onClose,
}: {
  at: { x: number; y: number }
  massSelect: { on: boolean; onToggle: () => void } | null
  rename?: RowRename | null
  /** The row's values that are picked from a list, by their columns' names. */
  changes?: { name: string; change: ChoiceChange }[]
  /** Draws something round a value's choices, such as what their list remembers. */
  around?: (choices: React.ReactNode) => React.ReactNode
  items: RowMenuItem[]
  onClose: () => void
}) {
  const plain = items.filter((item) => !item.destructive)
  const red = items.filter((item) => item.destructive)
  // The menu shuts on any pick. One that opens a box or a value's choices takes its place instead.
  const picked = React.useRef(false)
  const [changing, setChanging] = React.useState<ChoiceChange | "name" | null>(null)
  const open = (next: ChoiceChange | "name") => {
    picked.current = true
    setChanging(next)
  }
  if (changing === "name") {
    return rename ? (
      <RenameBox rename={rename} onClose={onClose}>
        <PointAnchor x={at.x} y={at.y} />
      </RenameBox>
    ) : null
  }
  if (changing) {
    return around(
      <ChoiceMenu change={changing} onClose={onClose}>
        <PointAnchor x={at.x} y={at.y} />
      </ChoiceMenu>
    )
  }
  return (
    // Not modal, so a right-click on another row moves the menu there in one go.
    <DropdownMenu open onOpenChange={(open) => (open || picked.current ? undefined : onClose())} modal={false}>
      <DropdownMenuTrigger asChild>
        <PointAnchor x={at.x} y={at.y} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52" onCloseAutoFocus={(event) => event.preventDefault()}>
        {massSelect ? (
          <DropdownMenuItem onSelect={massSelect.onToggle}>
            <ListChecksIcon className="size-4" />
            {massSelect.on ? "Hide select" : "Select"}
          </DropdownMenuItem>
        ) : null}
        {rename ? (
          <DropdownMenuItem onSelect={() => open("name")}>
            <TextCursorInputIcon className="size-4" />
            Rename
          </DropdownMenuItem>
        ) : null}
        {changes.map(({ name, change }) => (
          <DropdownMenuItem key={name} onSelect={() => open(change)}>
            <SettingsIcon className="size-4" />
            Change {name.toLowerCase()}
          </DropdownMenuItem>
        ))}
        {plain.map((item) => (
          <DropdownMenuItem key={item.label} onSelect={item.onSelect}>
            {item.icon}
            {item.label}
          </DropdownMenuItem>
        ))}
        {red.length ? <DropdownMenuSeparator /> : null}
        {red.map((item) => (
          <DropdownMenuItem key={item.label} variant="destructive" onSelect={item.onSelect}>
            {item.icon}
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const ListNotice = React.createContext<React.ReactNode>(null)

/** A line a dashboard says over every list, such as that its public page is switched off. The list's header draws it under itself. */
export const ListNoticeProvider = ListNotice.Provider

/** Whether the tabs are cut short, so Select and Filter give up their words (`data-tight`). */
function useTightHeader(contents: string) {
  const headerRef = React.useRef<HTMLDivElement>(null)
  const [tight, setTight] = React.useState(false)
  useEffectBeforePaint(() => {
    const header = headerRef.current
    const box = header?.querySelector<HTMLElement>("[data-header-tabs]")
    if (!header || !box || typeof ResizeObserver === "undefined") return
    // The header's width at which the words fit again. Worked out while they show.
    let needed = 0
    const measure = () => {
      if (header.clientWidth === 0) return
      if (needed) {
        if (header.clientWidth < needed) return
        needed = 0
        setTight(false)
        return
      }
      const cut = tabsCut(box)
      if (cut <= 0) return
      needed = header.clientWidth + cut
      setTight(true)
    }
    setTight(false)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(header)
    watch.observe(box)
    return () => watch.disconnect()
  }, [contents])
  return { headerRef, tight }
}

/** How many pixels of the tabs have no room. */
function tabsCut(box: HTMLElement) {
  const room = box.querySelector<HTMLElement>("[data-tabs-room]")
  const ruler = room?.querySelector<HTMLElement>("[data-tabs-ruler]")
  if (room && ruler) {
    const wanted = [...ruler.children].slice(0, Number(ruler.dataset.tabsRuler)) as HTMLElement[]
    return wanted.reduce((sum, copy) => sum + copy.offsetWidth, 0) + 40 - room.clientWidth
  }
  const strip = box.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]")
  return strip ? strip.scrollWidth - strip.clientWidth : 0
}

/**
 * The one middle header every CRM tab has (the Admin 3 panel design,
 * "Middle panel"): the Broadcasts, Inbox and People tabs, then the "N
 * selected" slot while rows are ticked, the search box, Select right after it (Tyler, 9 Nov 2026: "mass
 * select should be after saerch field"), Filter, the view dropdown, the one
 * primary New … button, and
 * a ⋮ only where the tab has rows of its own for it (People's Import).
 * Search and Mass select are buttons of their own, out of the ⋮, and every
 * button but New has a line round it and a white fill, the outline look,
 * so none of them reads as plain text (Tyler, 9 Nov 2026: "Lets take the
 * search and mass selet out of the dropdown and have all the buttons use a
 * more visible button").
 *
 * Search is a box that is always there. Typing waits 300ms before the list
 * is asked again, so the caret never jumps.
 *
 * On a phone the header takes a second line when one is too short: the tabs
 * and the buttons first, the buttons always together, then "N selected" and
 * the search box. On one line the search box lay over Mass select, so it
 * could not be clicked, and a row of tabs had no room at all. A header whose
 * name and buttons need three lines there puts `data-new-on-top` on something
 * in its tabs: New and the ⋮ then sit beside the name, and every other button
 * beside the search box.
 */
export function CrmListHeader({
  tabs,
  selected,
  filter,
  view,
  primary,
  menuLabel,
  search,
  massSelect,
  menuItems,
  end,
}: {
  tabs: React.ReactNode
  /** After the ⋮, last in the header: a button that reopens the right panel. */
  end?: React.ReactNode
  /** The "N selected" menu, while rows are ticked. */
  selected?: React.ReactNode
  filter?: React.ReactNode
  /** Which part of the tab's list shows, a dropdown between Filter and New. */
  view?: React.ReactNode
  /** The New … dropdown. */
  primary?: React.ReactNode
  /** "More for the inbox". */
  menuLabel: string
  /** Null on a list too short to need one, such as Admin's Styling groups. */
  search: { value: string; onChange: (value: string) => void; placeholder: string; label: string; name: string } | null
  massSelect: { on: boolean; onToggle: () => void } | null
  menuItems?: { label: string; icon: React.ReactNode; onClick: () => void }[]
}) {
  const [text, setText] = useSyncedDraft(search?.value ?? "")
  const [menuOpen, setMenuOpen] = React.useState(false)

  // The owner rebuilds the callback every render, so it waits in a ref and the
  // timer is keyed on the words alone.
  const changeRef = React.useRef(search?.onChange)
  React.useEffect(() => {
    changeRef.current = search?.onChange
  })
  const searchValue = search?.value ?? ""
  React.useEffect(() => {
    if (text === searchValue) return
    const timer = setTimeout(() => changeRef.current?.(text), 300)
    return () => clearTimeout(timer)
  }, [text, searchValue])

  const notice = React.useContext(ListNotice)
  const { headerRef, tight } = useTightHeader(`${Boolean(selected)}|${Boolean(massSelect?.on)}`)

  return (
    <>
    <DashboardCardHeader ref={headerRef} data-tight={tight} className="group/list-header @container gap-2 max-sm:flex-wrap">
      {/* What is left after the buttons is the tabs'. On a phone they share the
          first line when they fit and have it to themselves when they don't. */}
      <div
        data-header-tabs=""
        className="flex min-w-0 flex-1 items-center gap-2 self-stretch max-sm:-order-2 max-sm:h-8 max-sm:flex-auto max-sm:self-center max-sm:has-[[data-tabs-room]]:basis-full max-sm:[&_[data-orientation]]:my-0 max-sm:[&_[data-orientation]]:h-8"
      >
        {tabs}
      </div>
      {/* A ghost button here (Filter, the view dropdown, the ⋮) takes the
          outline look too, as Search and Mass select have it. The line is
          a light grey of its own, not the Divider lines colour from
          Settings (Tyler, 9 Nov 2026: "dont wire the border to the
          settings. Let it have its own border and make the border light
          gray", then "reduce the border shade a bit": 60% of that grey).
          The search box takes the same line. */}
      <div className="ml-auto flex min-w-0 shrink items-center gap-1.5 max-sm:contents [&_[data-variant=ghost]]:bg-background [&_[data-variant=ghost]:hover]:bg-muted [&_[data-variant=ghost]]:border-zinc-200/60 [&_[data-variant=outline]]:border-zinc-200/60 [&_input]:border-zinc-200/60 dark:[&_[data-variant=ghost]]:border-zinc-700/60 dark:[&_[data-variant=outline]]:border-zinc-700/60 dark:[&_input]:border-zinc-700/60">
        {selected ? <span className="inline-flex shrink-0 max-sm:order-1">{selected}</span> : null}
        {/* A search box that is always there (Tyler, 9 Nov 2026: "make the
            search an actual search field"); Escape clears it. */}
        {search ? (
        <DashboardToolbarSearch
          // Under a line of tabs the box may be a little narrower, so it stays
          // beside three buttons instead of taking a line of its own.
          className="min-w-0 shrink max-sm:order-1 max-sm:basis-40 max-sm:group-has-[[data-tabs-room]]/list-header:basis-32 max-sm:group-has-[[data-new-on-top]]/list-header:basis-32"
          inputClassName="sm:w-40 lg:w-40 sm:@max-xl:w-28 @3xl:w-48"
          fitPlaceholder
          name={search.name}
          aria-label={search.label}
          placeholder={search.placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && text) setText("")
          }}
        />
        ) : null}
        <div className="flex shrink-0 items-center gap-1.5 empty:hidden max-sm:ml-auto max-sm:group-has-[[data-new-on-top]]/list-header:contents">
          {massSelect || filter || view ? (
          <div className="contents max-sm:group-has-[[data-new-on-top]]/list-header:flex max-sm:group-has-[[data-new-on-top]]/list-header:items-center max-sm:group-has-[[data-new-on-top]]/list-header:gap-1.5">
          {massSelect ? (
            <DashboardToolbarButton
              type="button"
              variant="outline"
              aria-pressed={massSelect.on}
              aria-label={massSelect.on ? "Hide select" : "Select"}
              className={cn(massSelect.on && "bg-muted")}
              onClick={massSelect.onToggle}
            >
              <ListChecksIcon className="size-4" />
              <span className="in-data-[tight=true]:sr-only @max-3xl:sr-only">{massSelect.on ? "Hide select" : "Select"}</span>
            </DashboardToolbarButton>
          ) : null}
          {filter}
          {view}
          </div>
          ) : null}
          {primary || menuItems?.length ? (
          <div className="contents max-sm:group-has-[[data-new-on-top]]/list-header:flex max-sm:group-has-[[data-new-on-top]]/list-header:-order-1 max-sm:group-has-[[data-new-on-top]]/list-header:items-center max-sm:group-has-[[data-new-on-top]]/list-header:gap-1.5">
          {primary}
          {menuItems?.length ? (
          <FoldingMenu label={menuLabel} fit open={menuOpen} onOpenChange={setMenuOpen}>
            {menuItems.map((item) => (
              <MenuAction
                key={item.label}
                icon={item.icon}
                onClick={() => {
                  setMenuOpen(false)
                  item.onClick()
                }}
              >
                {item.label}
              </MenuAction>
            ))}
          </FoldingMenu>
          ) : null}
          </div>
          ) : null}
        </div>
      </div>
      {/* Outside the buttons above, so the reopen button keeps its plain look. */}
      {end}
    </DashboardCardHeader>
    {notice}
    </>
  )
}
