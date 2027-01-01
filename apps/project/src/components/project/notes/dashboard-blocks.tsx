import * as React from "react"
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react"
import { CalendarDaysIcon, ChartLineIcon, CheckIcon, ChevronDownIcon, FolderKanbanIcon, LayoutListIcon, Repeat2Icon, SunriseIcon } from "lucide-react"

import { ProjectBlock, ProjectBlockButtons } from "@/components/project/admin-project-cards"
import { DailyCard, type DailyNow } from "@/components/project/daily-card"
import { DailySettingsDropdown } from "@/components/project/daily-settings"
import { LookBack, RatingMonth, RatingTrend, type LookBackView } from "@/components/project/daily-look-back"
import { InboxCard, type InboxPage } from "@/components/project/inbox-card"
import { ADVANCED_BLOCK_FRAME, BlockLine, type BlockEditing } from "@/components/project/notes/note-block-drawings"
import {
  BlockTabs,
  FLAT_SECTIONS,
  ProjectBlockCard,
  QuietHeadingButtons,
  TILE_BODY,
} from "@/components/project/notes/project-block-card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { AdminDashboard } from "@/lib/api/project/admin-dashboard"
import type { DailyCard as DailyCardData } from "@/lib/api/project/daily-card"
import { DAILY_SETTINGS, type DailySetting } from "@/lib/project/daily-card"
import { cn } from "@/lib/utils"
import { editingOf } from "@/components/project/notes/block-editing"
import { MyDailyCard, useMyBlocks } from "@/components/project/notes/my-blocks"

/**
 * The blocks only the site admin's own page on My dashboard offers (task "My
 * dashboard/left-panel-blocks", Tyler, 6 Nov 2026): Projects, Daily card,
 * Rating calendar and Rating trend, then Inbox (Tyler, 11 Nov 2026: "turn
 * look back and inbox tabs into blocks"). Look back is the Daily habits
 * block's History tab since 13 Nov 2026. They draw from what the dashboard already
 * loaded, handed down by `DashboardBlocksProvider`, so they follow its live
 * reloads and never ask the server on their own, except the two rating
 * blocks, which read the ratings as Look back does.
 */

export type DashboardBlocks = {
  projects: AdminDashboard["projects"]
  projectCards: AdminDashboard["projectCards"]
  /** The site admin's own today. */
  today: string
  /** The project My tasks is filtered to, and how a Projects block sets it. */
  picked: string | undefined
  onPick: (projectId: string | undefined) => void
  daily: DailyCardData
  now: DailyNow
  /** Their inbox's first page, as the dashboard loaded it. */
  inbox: InboxPage
}

const DashboardBlocksContext = React.createContext<DashboardBlocks | null>(null)

export function DashboardBlocksProvider({ value, children }: { value: DashboardBlocks; children: React.ReactNode }) {
  return <DashboardBlocksContext.Provider value={value}>{children}</DashboardBlocksContext.Provider>
}

function useDashboardBlocks() {
  return React.useContext(DashboardBlocksContext)
}

/** The frame each block sits in, as every other "/" block's. */
function Frame({ selected, children }: { selected: boolean; children: React.ReactNode }) {
  return (
    <NodeViewWrapper data-selected={selected || undefined} data-note-block="" data-note-atom="" className={ADVANCED_BLOCK_FRAME}>
      {children}
    </NodeViewWrapper>
  )
}

/** Fills the block in, then puts the cursor on the line under it, as the other blocks do. */
function fill(props: NodeViewProps, attrs: Record<string, unknown>) {
  props.updateAttributes(attrs)
  window.requestAnimationFrame(() => {
    const { editor } = props
    const at = props.getPos()
    if (editor.isDestroyed || typeof at !== "number") return
    const after = at + props.node.nodeSize
    const next = editor.state.doc.nodeAt(after)
    if (next?.isTextblock) editor.chain().focus().setTextSelection(after + 1).run()
    else editor.commands.focus()
  })
}

function textAttr(value: unknown) {
  return typeof value === "string" ? value : null
}

/** What an empty block or a gone one shows when the page isn't My dashboard's, which can't happen today. */
function NotHere({ editing, label }: { editing: BlockEditing; label: string }) {
  return (
    <BlockLine editing={editing} label={label}>
      This block shows on your My dashboard.
    </BlockLine>
  )
}

// --- Projects -----------------------------------------------------------------

export function ProjectBlockView(props: NodeViewProps) {
  const projectId = textAttr(props.node.attrs.projectId)
  return (
    <Frame selected={props.selected}>
      <ProjectDrawing projectId={projectId} editing={editingOf(props)} onPick={(next) => fill(props, { projectId: next })} />
    </Frame>
  )
}

export function ProjectDrawing({
  projectId,
  editing,
  onPick,
}: {
  projectId: string | null
  editing: BlockEditing
  onPick: (projectId: string) => void
}) {
  const blocks = useDashboardBlocks()
  if (!blocks) return <NotHere editing={editing} label="Remove projects block" />
  if (!projectId) {
    return (
      <ProjectBlockCard editing={editing} kind="project-new" title="Projects" icon={<FolderKanbanIcon className="size-4" />}>
        <div className={TILE_BODY}>
          <ProjectSearch projects={blocks.projects} onPick={onPick} />
        </div>
      </ProjectBlockCard>
    )
  }
  const project = blocks.projects.find((row) => row.id === projectId)
  if (!project) {
    return (
      <BlockLine editing={editing} label="Remove projects block">
        Removed: this project is no longer open.
      </BlockLine>
    )
  }
  const picked = blocks.picked === project.id
  return (
    <ProjectBlockCard
      editing={editing}
      kind={`project-${project.id}`}
      title={project.name}
      // The "/" menu's Projects icon, as every block's heading has its icon (Tyler,
      // 9 Nov 2026: "the headers are missing icons"); it was the project's colour dot.
      icon={<FolderKanbanIcon className="size-4" />}
    >
      <QuietHeadingButtons>
        <ProjectBlockButtons project={project} />
      </QuietHeadingButtons>
      <ProjectBlock
        project={project}
        extras={blocks.projectCards}
        today={blocks.today}
        picked={picked}
        onPick={() => blocks.onPick(picked ? undefined : project.id)}
      />
    </ProjectBlockCard>
  )
}

/** The list an empty Projects block shows: every team's open projects, narrowed by what is typed. */
function ProjectSearch({ projects, onPick }: { projects: DashboardBlocks["projects"]; onPick: (projectId: string) => void }) {
  const [query, setQuery] = React.useState("")
  const inputId = React.useId()
  const words = query.trim().toLowerCase()
  const found = projects
    .filter((project) => !words || `${project.team.name} ${project.name}`.toLowerCase().includes(words))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div className="grid gap-2">
      <Label htmlFor={inputId}>Pick a project</Label>
      <Input id={inputId} value={query} placeholder="Type part of its name" onChange={(event) => setQuery(event.target.value)} />
      {projects.length === 0 ? (
        <p className="py-1 text-sm text-muted-foreground">No team has an open project yet.</p>
      ) : found.length === 0 ? (
        <p className="py-1 text-sm text-muted-foreground">No open project has that in its name.</p>
      ) : (
        // A long list scrolls inside the block, so the page under it stays in reach.
        <ScrollArea viewportClassName="max-h-60">
        <ul role="listbox" aria-label="Projects" className="grid gap-0.5">
          {found.map((project) => (
            <li key={project.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                className="flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                onClick={() => onPick(project.id)}
              >
                <FolderKanbanIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="grid min-w-0">
                  <span className="truncate">{project.name}</span>
                  <span className="truncate text-xs text-muted-foreground">{project.team.name}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        </ScrollArea>
      )}
    </div>
  )
}

// --- Daily card -----------------------------------------------------------------

/**
 * The whole Daily card as a block (Tyler, 6 Nov 2026: "The habits block doesnt
 * really work properly. Just make it the same as the habits and greeting card
 * in the footer (and remove the footer card)"): the greeting, Start day, the
 * habits, Next meeting, Tomorrow, the reviews and Rate your day. It is the
 * card itself, so every tick and button saves the way the card always has.
 * One per page.
 *
 * In the block card every block has, headed "Daily habits" with the "/"
 * menu's Daily card icon (Tyler, 12 Nov 2026), folding like any block; the
 * greeting is the first line inside, over the date. Until then the greeting
 * was the heading (9 Nov 2026).
 */
export function DailyCardBlockView(props: NodeViewProps) {
  return (
    <Frame selected={props.selected}>
      <DailyCardDrawing editing={editingOf(props)} />
    </Frame>
  )
}

export function DailyCardDrawing({ editing }: { editing: BlockEditing }) {
  const blocks = useDashboardBlocks()
  const mine = useMyBlocks()
  if (mine) return <MyDailyCard mine={mine} editing={editing} />
  if (!blocks) return <NotHere editing={editing} label="Remove daily card" />
  return <DailyCardBlock daily={blocks.daily} now={blocks.now} editing={editing} />
}

/** History's choices, in the dropdown at the top of History. */
const LOOK_BACK_VIEWS: { value: LookBackView; label: string }[] = [
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
  { value: "search", label: "Search" },
]

/**
 * Month, Year or Search, drawn as the shell's `ViewMenu` is. It is not modal,
 * as a block's ⋮ is not (`block-card.tsx`): a modal menu opened inside the
 * page made the editor draw the page again, which threw the block back to Today.
 */
function LookBackViewMenu({ view, onPick }: { view: LookBackView; onPick: (view: LookBackView) => void }) {
  const shown = LOOK_BACK_VIEWS.find((choice) => choice.value === view) ?? LOOK_BACK_VIEWS[0]
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" aria-label={`Look back: ${shown.label}`} className="gap-1.5">
          {shown.label}
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-40">
        {LOOK_BACK_VIEWS.map((choice) => (
          <DropdownMenuItem key={choice.value} onSelect={() => onPick(choice.value)}>
            <span className="min-w-0 flex-1 truncate">{choice.label}</span>
            <CheckIcon className={choice.value === view ? "size-4" : "size-4 opacity-0"} aria-hidden />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The Daily card in its block card, for a test to draw without the page around it. */
export function DailyCardBlock({ daily, now, editing }: { daily: DailyCardData; now: DailyNow; editing: BlockEditing }) {
  const [tab, setTab] = React.useState<"today" | "history">("today")
  const [view, setView] = React.useState<LookBackView>("month")
  const [setting, setSetting] = React.useState<DailySetting | null>(null)
  return (
    <>
      <DailyCard
        daily={daily}
        now={now}
        checkin={null}
        frame={(body) => (
          // The heading names the block; the card opens with its own greeting
          // (Tyler, 12 Nov 2026: "rename the header to "Daily habits"", then
          // "revamp daily card ui").
          <ProjectBlockCard
            editing={editing}
            kind="daily-card"
            title="Daily habits"
            icon={<SunriseIcon className="size-4" />}
            menu={[
              { label: DAILY_SETTINGS.habits, icon: <Repeat2Icon className="size-4" />, onSelect: () => setSetting("habits") },
              { label: DAILY_SETTINGS.layout, icon: <LayoutListIcon className="size-4" />, onSelect: () => setSetting("layout") },
            ]}
          >
            {/* Today and History (Tyler, 13 Nov 2026: "Add 2 tabs here. First tab
                "Today" second tab "History" move the "look back" block into the
                history tab"), drawn as the Inbox block's tabs. History's Month,
                Year and Search are a dropdown at the top of History itself: in the
                header it pushed History out of sight in a narrow panel. */}
            <BlockTabs
              value={tab}
              onValueChange={(value) => setTab(value as typeof tab)}
              tabs={[
                { value: "today", label: "Today" },
                { value: "history", label: "History" },
              ]}
            />
            {/* Today stays mounted under History, so its folds keep their place. */}
            <div
              className={cn(
                "p-3 pt-2.5",
                FLAT_SECTIONS,
                tab !== "today" && "hidden"
              )}
            >
              {body}
            </div>
            {tab === "history" ? (
              <>
                <div className="-mb-3 flex px-1.5 pt-1.5">
                  <LookBackViewMenu view={view} onPick={setView} />
                </div>
                <LookBack view={view} />
              </>
            ) : null}
          </ProjectBlockCard>
        )}
      />
      {setting ? <DailySettingsDropdown shown={setting} daily={daily} onClose={() => setSetting(null)} /> : null}
    </>
  )
}

// --- Rating calendar and Rating trend -----------------------------------------

export function RatingMonthBlockView(props: NodeViewProps) {
  return (
    <Frame selected={props.selected}>
      <RatingMonthDrawing editing={editingOf(props)} />
    </Frame>
  )
}

export function RatingMonthDrawing({ editing }: { editing: BlockEditing }) {
  const blocks = useDashboardBlocks()
  if (!blocks) return <NotHere editing={editing} label="Remove rating calendar" />
  return (
    <ProjectBlockCard editing={editing} kind="rating-month" title="Rating calendar" icon={<CalendarDaysIcon className="size-4" />}>
      <div className={TILE_BODY}>
        <RatingMonth today={blocks.daily.cardDay} />
      </div>
    </ProjectBlockCard>
  )
}

export function RatingTrendBlockView(props: NodeViewProps) {
  return (
    <Frame selected={props.selected}>
      <RatingTrendDrawing editing={editingOf(props)} />
    </Frame>
  )
}

export function RatingTrendDrawing({ editing }: { editing: BlockEditing }) {
  const blocks = useDashboardBlocks()
  if (!blocks) return <NotHere editing={editing} label="Remove rating trend" />
  return (
    <ProjectBlockCard editing={editing} kind="rating-trend" title="Rating trend" icon={<ChartLineIcon className="size-4" />}>
      <div className={TILE_BODY}>
        <RatingTrend today={blocks.daily.cardDay} />
      </div>
    </ProjectBlockCard>
  )
}

// --- Inbox ------------------------------------------------------------------------

/**
 * The site admin's inbox as a block (Tyler, 11 Nov 2026: "turn look back and
 * inbox tabs into blocks"): All, Unread, Tasks, Flows and News, the unread
 * count by the title and Mark all read in the heading. It was a view a tray
 * icon in the panel's header swapped the page for. One per page.
 */
export function InboxBlockView(props: NodeViewProps) {
  return (
    <Frame selected={props.selected}>
      <InboxDrawing editing={editingOf(props)} />
    </Frame>
  )
}

export function InboxDrawing({ editing }: { editing: BlockEditing }) {
  const blocks = useDashboardBlocks()
  const mine = useMyBlocks()
  const inbox = (blocks ?? mine)?.inbox
  if (!inbox) return <NotHere editing={editing} label="Remove inbox" />
  return <InboxCard inbox={inbox} block={editing} />
}
