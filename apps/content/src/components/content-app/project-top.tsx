import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { ArrowLeftIcon, LayersIcon, MegaphoneIcon, ShapesIcon, UsersIcon, WorkflowIcon } from "lucide-react"

import { IconChoiceMenu, type ChoiceIcon } from "@/components/content-app/content-kind-menu"
import { ProjectTabs } from "@/components/content-app/project-tabs"
import type { MySettingsTab } from "@/components/shared/notes/tabbed-menu"
import { ViewMenu, type ViewChoice } from "@/components/shared/view-menu"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { useWideScreen } from "@/lib/layout/wide-screen"

/**
 * A project's controls, at the start of the one header its middle panel has
 * (`workspace/docs/content-app.md`, "A project's own page"; Tyler, 27 Nov
 * 2026: "The middle panel header would have these tabs [Content] [Research]
 * [Promote]", then "I dont like the 2 extra subheader. Lets put them all in
 * the top header so we have just one header. The tabs can now be either
 * dropdowns or filter"):
 *
 * - the arrow back to the Projects list, with this project's row open;
 * - Content, Research, Promote, Voices, Accounts, Assets and Flow as tabs
 * (Voices and Accounts since 28 Nov 2026: "voice and accounts moved here as
 * tabs"; Assets the same day: "put the assets tab here"; Flow after it:
 * "merge flow to projects").
 *
 * The tab's own choice is a dropdown on the right, first after the search
 * icon (`ProjectSubChoice`): Promote's network with its Posts or Commenting
 * ("Reddit · Commenting"). Content has none: its one dropdown is in its
 * lists' own headers (`content-kind-menu.tsx`).
 *
 * The project's ⋮ is the last thing in the same header, after the list's own
 * New button (`ProjectMenuButton`; Tyler, 27 Nov 2026, pointing past Add:
 * "the 3 dot ... should be here").
 *
 * Below a 1500px window the three tabs are a dropdown too, so the header has
 * room for the list's own buttons. The project's name is not shown (Tyler: "remove the name"). Every list a
 * project's page shows draws these first in its own header, through
 * `ProjectHeaderLead`, so there is one header and no row above it.
 */

export type ProjectTab = "content" | "promote" | "accounts" | "assets" | "flow"

/** The tab's own choice, a dropdown after the tabs. */
export type ProjectSubChoice = {
  label: string
  value: string
  /** With an icon on every choice, the dropdown shows the icon, alone in a header under 768px (`IconChoiceMenu`). */
  choices: Array<ViewChoice & { icon?: ChoiceIcon }>
  onChange: (value: string) => void
}

export type ProjectTopValue = {
  projectId: string
  /** A guest sent from Project: no arrow back, and no Accounts, Assets or Flow, which are the owner's. */
  guest: boolean
  tab: ProjectTab
  onTab: (tab: ProjectTab) => void
  sub: ProjectSubChoice | null
  /** The project's ⋮ (`project-menu.tsx`), with what the list showing adds after the project's own tabs. */
  menu: (more: ProjectMenuMore) => React.ReactNode
}

/**
 * What a list adds to the project's ⋮: its own settings as tabs (Content's
 * Carousels), and its own actions (YouTube's description templates) as one
 * more tab, so a header has one ⋮.
 */
export type ProjectMenuMore = {
  extraTabs?: MySettingsTab[]
  actions?: { title: string; items: { label: string; icon: React.ReactNode; onClick: () => void }[] }
  /** The list's Select, first of General's actions ("Move all the mass select button to here"). */
  select?: ListSelect
  /** The network's Jobs window, with how many run or wait, after Select (Tyler, 27 Nov 2026: "Move jobs button here"). */
  jobs?: { waiting: number; onOpen: () => void } | null
  /** Content's Free up space for every finished video in the project, after Select (free-up-space.md, Part 24). */
  freeUp?: (() => void) | null
}

const ProjectTopContext = React.createContext<ProjectTopValue | null>(null)

export const ProjectTopProvider = ProjectTopContext.Provider

const TAB_LABELS: Record<ProjectTab, string> = {
  content: "Content",
  promote: "Promote",
  accounts: "Accounts",
  assets: "Assets",
  flow: "Flow",
}

/** Each tab's icon, which its dropdown shows alone on a phone, where its word read "C…" (Polish/07 Part 14). */
const TAB_ICONS: Record<ProjectTab, ChoiceIcon> = {
  content: LayersIcon,
  promote: MegaphoneIcon,
  accounts: UsersIcon,
  assets: ShapesIcon,
  flow: WorkflowIcon,
}

/** The project's controls; nothing outside a project's page. */
export function ProjectControls() {
  const top = React.useContext(ProjectTopContext)
  const desktop = useWideScreen()
  if (!top) return null
  // Accounts after Promote (Tyler, 28 Nov 2026: "voice and accounts moved here as tabs"), then Assets ("put the
  // assets tab here"), then Flow ("merge flow to projects"). Research left on 30 Nov 2026 for IG Research in the
  // Research block (`ig-research.md`), and Voices went into Assets' dropdown the same day ("move voice into
  // assets"). A guest has no Accounts, Assets or Flow, which are the owner's.
  const tabs = (["content", "promote", "accounts", "assets", "flow"] as const).filter(
    (tab) => !top.guest || tab === "content" || tab === "promote"
  )
  const choices = tabs.map((tab) => ({ value: tab, label: TAB_LABELS[tab], icon: TAB_ICONS[tab] }))
  return <TabsOrDropdown desktop={desktop} value={top.tab} onTab={top.onTab} choices={choices} back={top.guest ? null : <BackToProjects projectId={top.projectId} />} />
}

/**
 * The project's tabs from 1500px, and its dropdown below that, where the
 * list's own buttons need the room. From 1500px the tabs also give way to the
 * dropdown whenever they would run under the header's buttons on the right:
 * six tabs beside Content's search, its two dropdowns, Filter, Grid and
 * List, Add and the ⋮ show as tabs from a 1,670px window (measured 30 Nov
 * 2026, when Research left for IG Research and six tabs stayed).
 * They come back once the header has room for them again.
 *
 * The choice is made once for every tab, not per tab: each tab draws its own
 * header, and Content's carries more buttons than the rest, so a
 * per-tab choice showed the dropdown on Content and the tabs on Promote, and
 * the header changed shape on every press (Tyler, 28 Nov 2026, polish batch 3,
 * "One header shape"). The room kept is the widest right side any tab has
 * drawn at this window width (`widestRight`).
 */
function TabsOrDropdown({
  desktop,
  value,
  onTab,
  choices,
  back,
}: {
  desktop: boolean
  value: ProjectTab
  onTab: (tab: ProjectTab) => void
  choices: { value: ProjectTab; label: string; icon: ChoiceIcon }[]
  back: React.ReactNode
}) {
  const [fits, setFits] = React.useState(true)
  const tabsRef = React.useRef<HTMLSpanElement>(null)
  const menuRef = React.useRef<HTMLSpanElement>(null)
  // How wide the tabs were when last shown, to know when they fit again.
  const tabsWidth = React.useRef(0)
  // Before paint, so a header that has no room never shows the tabs under its buttons first.
  useEffectBeforePaint(() => {
    if (!desktop) return
    const anchor = tabsRef.current ?? menuRef.current
    const header = anchor?.closest("[data-slot=dashboard-card-header]")
    const right = header?.querySelector<HTMLElement>(":scope > .ml-auto")
    if (!header || !right) return
    const measure = () => {
      const tabs = tabsRef.current
      const menu = menuRef.current
      // Where the right side's buttons start when they are as narrow as they go,
      // kept as wide as the widest tab's at this window width.
      const rightWidth = widestRightAt(window.innerWidth, right.scrollWidth)
      const rightStarts = right.getBoundingClientRect().right - rightWidth
      const shown = tabs && tabs.getBoundingClientRect().width > 0 ? tabs : null
      if (shown) {
        const box = shown.getBoundingClientRect()
        tabsWidth.current = box.width
        setFits(box.right + RIGHT_GAP <= rightStarts)
      } else if (menu && tabsWidth.current) {
        setFits(menu.getBoundingClientRect().left + tabsWidth.current + RIGHT_GAP <= rightStarts)
      }
    }
    // The observer reports each box once as it starts watching, then on every change.
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    observer.observe(right)
    return () => observer.disconnect()
  }, [desktop, fits])
  const showTabs = desktop && fits
  return (
    <>
      {back}
      {showTabs ? (
        <span ref={tabsRef} className="hidden shrink-0 items-center min-[1500px]:flex">
          <ProjectTabs value={value} onValueChange={(next) => onTab(next as ProjectTab)} choices={choices} />
        </span>
      ) : null}
      {/* Gives way like the header's other dropdowns, down to the tab's icon alone in a header under 768px:
          kept whole on a phone it was drawn 19px over the search button (polish batch 15), and cut it read
          "C…" (Polish/07 Part 14). */}
      <span ref={menuRef} className={showTabs ? "flex shrink-0 min-[1500px]:hidden" : "flex min-w-0 shrink"}>
        <IconChoiceMenu label="Which part of the project" value={value} onPick={onTab} choices={choices} />
      </span>
    </>
  )
}

/** The room kept between the tabs and the header's buttons on the right. */
const RIGHT_GAP = 8

/** Where this browser keeps the widest right side, so a page opened straight on Promote knows Content's. */
const WIDEST_RIGHT_KEY = "content-project-header-room"

/** The widest right side of buttons any tab has drawn, and the window width it was drawn at. */
let widestRight: { windowWidth: number; width: number } | null = null

function storedWidestRight(): { windowWidth: number; width: number } {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(WIDEST_RIGHT_KEY) ?? "null")
    if (stored && typeof stored === "object" && "windowWidth" in stored && "width" in stored) {
      const { windowWidth, width } = stored as { windowWidth: unknown; width: unknown }
      if (typeof windowWidth === "number" && typeof width === "number") return { windowWidth, width }
    }
  } catch {
    // Storage that is off or holds something else starts the count afresh.
  }
  return { windowWidth: 0, width: 0 }
}

/**
 * The right side's width every tab keeps room for: the widest drawn so far at
 * this window width, kept in this browser across reloads. A new window width
 * starts over, since the buttons' words show or hide with the room they have.
 */
function widestRightAt(windowWidth: number, width: number): number {
  const last = widestRight ?? storedWidestRight()
  const next = last.windowWidth === windowWidth ? { windowWidth, width: Math.max(last.width, width) } : { windowWidth, width }
  if (next.width !== last.width || next.windowWidth !== last.windowWidth) {
    try {
      window.localStorage.setItem(WIDEST_RIGHT_KEY, JSON.stringify(next))
    } catch {
      // Not kept; this page still keeps it in memory.
    }
  }
  widestRight = next
  return next.width
}

/**
 * The class that lets a header dropdown give way when the header is full,
 * cutting its words short: to 56px in a header narrower than 768px, as on a
 * phone, and 96px otherwise.
 */
export const SHRINKING_MENU =
  "flex min-w-14 shrink @3xl:min-w-24 [&_button]:max-w-none [&_button]:min-w-0 [&_button]:shrink [&_button]:overflow-hidden [&_button>span:first-child]:min-w-0"

/**
 * The tab's own dropdown, the first thing after the search icon on the right
 * of every list's header (`list-header.tsx`; Tyler, 27 Nov 2026, of "All items
 * 0 ⌄ Every kind ⌄": "This should be on the right side after search icon (same
 * goes for other tabs too)"). Nothing outside a project's page, or on a tab
 * with no choice of its own.
 */
export function ProjectSubChoice() {
  const top = React.useContext(ProjectTopContext)
  if (!top?.sub) return null
  const sub = top.sub
  const iconed = sub.choices.flatMap(({ value, label, count, icon }) => (icon ? [{ value, label, count, icon }] : []))
  if (iconed.length === sub.choices.length) {
    return <IconChoiceMenu label={sub.label} value={sub.value} onPick={sub.onChange} choices={iconed} />
  }
  return (
    <span className={SHRINKING_MENU}>
      <ViewMenu label={sub.label} value={sub.value} choices={sub.choices} onValueChange={sub.onChange} />
    </span>
  )
}

/** Whether this is a project's page, where Select goes into the project's ⋮. */
export function useInProject() {
  return React.useContext(ProjectTopContext) !== null
}

/** The list's Select, handed from its header to the project's ⋮ in the same header. */
type ListSelect = { on: boolean; onToggle: () => void } | null
const ListSelectContext = React.createContext<ListSelect>(null)
export const ListSelectProvider = ListSelectContext.Provider

/**
 * The project's ⋮, last in the middle's one header. Research hands it its own
 * settings as two more tabs, so there is one ⋮ (Tyler, 27 Nov 2026: "should
 * be merged"). Nothing outside a project's page.
 */
export function ProjectMenuButton(more: ProjectMenuMore) {
  const top = React.useContext(ProjectTopContext)
  // The Select of the list whose header this ⋮ ends (`ListHeader`), unless one is handed in.
  const select = React.useContext(ListSelectContext)
  return top ? <>{top.menu({ select, ...more })}</> : null
}

/** The arrow back to the Projects list, with this project's row open (Tyler, 12 Nov 2026: "put the arrow back again"). */
function BackToProjects({ projectId }: { projectId: string }) {
  const navigate = useNavigate()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="-ml-1 shrink-0"
          aria-label="Back to the Projects list"
          onClick={() => void navigate({ to: "/admin/projects", search: { open: projectId } })}
        >
          <ArrowLeftIcon className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Back to the Projects list</TooltipContent>
    </Tooltip>
  )
}
