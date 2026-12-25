import * as React from "react"
import {
  ClockIcon,
  KeyRoundIcon,
  Loader2Icon,
  MessageSquareShareIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  SquareIcon,
  StarIcon,
  Undo2Icon,
  UserRoundPlusIcon,
  UserRoundXIcon,
} from "lucide-react"

import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmGroupRow, CrmTable, CrmTableRow, OpenBar } from "@/components/crm/crm-table"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { SaveViewDialog, SavedViewsControls, type EditFields, type SavedViewsScreen } from "@/components/shared/saved-views"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { TableCell } from "@/components/ui/table"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import type { SavedView } from "@/lib/api/saved-views"
import { DATING_SAVED_VIEW_KIND, describeLeadView } from "@/lib/dating/lead-views"
import {
  LEAD_GROUP_WORDS,
  LEAD_GROUPS,
  LEAD_OVER_WORDS,
  LEAD_SCORE_FLOORS,
  LEAD_STATUS_WORDS,
  LEAD_STATUSES,
  defaultLeadDirection,
  foundMessage,
  leadApps,
  leadFilterCount,
  leadHalves,
  overAsked,
  overMatches,
  readLeadView,
  type FoundInMessages,
  type LeadGroup,
  type LeadListItem,
  type LeadSort,
  type LeadView,
} from "@/lib/dating/leads"
import { appName, CHAT_APPS, DATING_APP_WORDS, DATING_APPS, type AnyApp, type DatingApp } from "@/lib/dating/options"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSort } from "@/lib/nav/list-search"
import { savedViewScreen, type SavedViewValues } from "@/lib/saved-views"
import { cn } from "@/lib/utils"

import { AppPicker } from "./apps"
import { DatesMonth, DatesSplit } from "./dates-month"
import { LeadAvatar } from "./lead-avatar"
import { NeedsBadge, NeedsLine, StatusPill } from "./lead-status"
import { appList, appNames } from "./phone-apps"
import type { OpenPicture } from "./picture-dialog"
import { StoppedLines } from "./stopped-lines"
import { useFoldedHeadings } from "./use-folded-headings"
import { comingWords, dateDayWords, nameAndAge, phoneReadWords, whenWords } from "./words"

/** The member's own saved views on this site, one set for every app. A view keeps its app's tab. */
function viewsHere(siteId: string): SavedViewsScreen {
  return {
    screen: savedViewScreen(DATING_SAVED_VIEW_KIND, siteId),
    describe: (filters) => describeLeadView(readLeadView(filters)),
    kept: (filters) => readLeadView(filters) as SavedViewValues,
  }
}

/** "Any" in a Select, since a Select item cannot hold an empty value. */
const ANY = "any"

/** What a row's right-click can ask of the dashboard. */
export type LeadRowAction = "later" | "bring-back" | "read-chat" | "move" | "back" | "unmatch"

/** Every row of Filter let go, for its Clear and for opening a saved view. */
const NO_FILTERS = { group: undefined, by: undefined, score: undefined, chatApp: undefined, starred: undefined, quiet: undefined, over: undefined, real: undefined }

/**
 * The headings the list folds under (part 4 of task
 * "features/07-three-panel-design"): leads waiting on the member first, then
 * each status in the order a lead goes through them. A lead waiting on the
 * member shows under Waiting on you only.
 */
const HEADINGS: LeadGroup[] = ["waiting", ...LEAD_STATUSES]

function headingOf(lead: LeadListItem): LeadGroup {
  return lead.waiting !== null ? "waiting" : lead.status
}

/**
 * The Leads, Matches and Dates sections' middle panel, in the Admin 3 panel
 * design (task "features/07-three-panel-design"): the shell's one list
 * header (`CrmListHeader`) and table (`CrmTable`). Every lead and its status
 * (Tyler, 20 Oct 2026: "middle is a list of all the leads and its status").
 *
 * - **Header:** the reopen button for a shut left panel, All and a tab per
 *   app (the section's icon and name with one app), the "N selected" button
 *   while rows are ticked, the search box, Select, Filter and Views, then
 *   Start swiping as the one primary button (Tyler, 18 Nov 2026: "move the
 *   start swiping button here", after Views), then the reopen button for a
 *   shut right panel.
 * - **Start swiping** starts the app whose tab shows. On All with two apps it
 *   drops a small menu to pick one, and while any app swipes it is Stop
 *   swiping, which stops whatever runs. It stays Stop swiping while an app
 *   that ran out of likes is due to swipe again by itself, so that can be
 *   called off.
 * - **Rows** fold under status headings with counts, the closed ones remembered
 *   for each section (`use-folded-headings.ts`), or
 *   run as one list once a column is sorted; a third click on that column
 *   lets the sort go and the headings come back. Each is the lead's photo,
 *   name (with a small star when it is starred) and line, its status, its app, what it needs from the member, its
 *   score, who swiped and the last change; the columns drop out as the panel
 *   narrows. The app shows on All only, since an app's own tab says it, and
 *   leads the grey line while its column has no room.
 *   There is no cog column: a click on the row is the only way in, and the
 *   cog only did the same (task "features/08-dashboard-polish", part 14).
 * - **Right-click** a row: Mass select, Later on a lead that waits on the
 *   member (Bring back now once it is put off), Read the chat again, Move to
 *   (task "features/12"), then Unmatch in red (part 9). Cards are never swiped
 *   together, because the app swipes only the card on the phone's screen.
 * - **The header's ⋮** has Add a lead, for somebody met outside the dating apps.
 * - **The grey line** says when our last message has not gone, and why, and
 *   that the phone is reading the chat again. On a list too narrow for Needs
 *   it starts with what Needs says.
 * - **Search** looks in names, last lines and every message. A row found by a
 *   message shows the line with the words, and opens at it.
 * - A lead is read as the pointer heads for its row, so it opens at once
 *   (part 7).
 */
export function LeadList({
  data,
  leads,
  found,
  searching,
  dateSet,
  onMarkDays,
  view,
  views,
  openId,
  busy,
  heading,
  headingRow,
  headingEnd,
  sending,
  onView,
  onOpen,
  onRows,
  onPrefetch,
  onResume,
  onOpenPicture,
  onClearDead,
  onSendDrafts,
  onRowAction,
  onStart,
  onStop,
  onAddApp,
  onAddLead,
  onPairPhone,
  onAddSamples,
}: {
  data: DatingDashboard
  /** The leads to show, filtered and in order. */
  leads: LeadListItem[]
  /** What the search found inside messages. */
  found: FoundInMessages
  /** The server is still looking in the messages. */
  searching: boolean
  /** The date the member just set, which the month on Dates turns to. */
  dateSet: Date | null
  /** Days marked on the month as not free, or free again. */
  onMarkDays: (days: string[], off: boolean) => void
  view: LeadView
  views: SavedView[]
  openId: string | undefined
  busy: string | null
  /** The reopen button for a shut left panel, then the apps' tabs, or the section's icon and name. */
  heading: React.ReactNode
  /** The apps' tabs again, in a row under the header, for a list too narrow to hold them in it. */
  headingRow: React.ReactNode
  /** The reopen button for a shut right panel. */
  headingEnd: React.ReactNode
  /** What Send drafts just sent, while Undo still can take it back. */
  sending?: React.ReactNode
  onView: (patch: Record<string, unknown>) => void
  onOpen: (id: string) => void
  /** The rows as shown, folded headings left out, for the arrow keys and the first row on arrival. */
  onRows: (ids: string[]) => void
  /** The pointer is heading for this lead's row. */
  onPrefetch: (id: string) => void
  /** Resume, for an app a screen stopped. */
  onResume: (app: AnyApp) => void
  onOpenPicture: (picture: OpenPicture) => void
  onClearDead: (ticked: LeadListItem[]) => void
  /** Send drafts on the ticked chats: opens the window that lists them. */
  onSendDrafts: (ticked: LeadListItem[]) => void
  onRowAction: (action: LeadRowAction, lead: LeadListItem) => void
  onStart: (app: DatingApp) => void
  /** Stop: one app, or on All whatever is running. */
  onStop: (app: DatingApp | null) => void
  onAddApp: () => void
  /** Add a lead, somebody met outside the dating apps. */
  onAddLead: () => void
  /** The empty list's Pair a phone: the Phone panel, where pairing is. */
  onPairPhone: () => void
  /** The empty list's Add sample data, the same as the Phone panel's button. */
  onAddSamples: () => void
}) {
  const sort: LeadSort = view.sort ?? "changed"
  const direction = view.direction ?? defaultLeadDirection(sort)
  const flipSort = useListSort<LeadSort>({ sort, direction }, defaultLeadDirection)
  // A column sorts on the first click and turns round on the second. The
  // third lets the sort go, so the status headings come back: the shell's
  // helper only ever turns it round. Last change is the list's own order, so
  // it keeps its headings and only turns round.
  const toggleSort = (column: LeadSort) => {
    if (column !== "changed" && view.sort === column && view.direction !== undefined) onView({ sort: undefined, direction: undefined })
    else flipSort(column)
  }
  const [filterOpen, setFilterOpen] = React.useState(false)
  const [savingView, setSavingView] = React.useState(false)
  const here = React.useMemo(() => viewsHere(data.siteId), [data.siteId])
  /** The apps this list is of: the tab's, or all of them. */
  const appsHere = view.app ? data.apps.filter((item) => item.app === view.app) : data.apps
  // An app's own tab says the app already, and so does having only one.
  const showApp = appsHere.length > 1

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  useClearSelectionOnListChange(selection.setSelected, JSON.stringify(view))
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    // Turned on from a row, that row starts ticked; from the header, nothing is.
    selection.setSelected(new Set(tickId ? [tickId] : []))
    setMassSelect(true)
  }

  // Grouped under headings unless a column is sorted.
  const grouped = view.sort === undefined
  const headings = useFoldedHeadings(view.tab ?? "all", overAsked(view))
  const groups = grouped
    ? HEADINGS.map((group) => ({ group, rows: leads.filter((lead) => headingOf(lead) === group) })).filter((entry) => entry.rows.length)
    : []
  const visible = grouped ? groups.flatMap((entry) => (headings.isFolded(entry.group) ? [] : entry.rows)) : leads
  const visibleIds = visible.map((lead) => lead.id)
  const idsText = visibleIds.join("\n")
  // The latest callback, so the rows are reported when they change and not on every draw.
  const onRowsRef = React.useRef(onRows)
  React.useEffect(() => {
    onRowsRef.current = onRows
  })
  // Again for another app's tab even when its rows are the same, since the
  // dashboard waits for each tab's own report. Not before the closed headings
  // are read, or a row under one could be opened on arrival.
  const headingsReady = headings.ready
  React.useEffect(() => {
    if (!headingsReady) return
    onRowsRef.current(idsText ? idsText.split("\n") : [])
  }, [idsText, view.app, headingsReady])

  const ticked = leads.filter((lead) => selection.selected.has(lead.id))
  const tickedChats = ticked.filter((lead) => lead.matchId)

  const overFound = overMatches(data.leads, view, found)
  const showOver = () => onView({ over: true })

  const filters = readLeadView({ ...view, tab: undefined, app: undefined, q: undefined, sort: undefined, direction: undefined })
  const currentView = readLeadView({ ...view, tab: undefined }) as SavedViewValues

  const editViewFields: EditFields = ({ filters: values, change }) => (
    <>
      <div className="grid gap-2">
        <Label htmlFor="edit-lead-view-search">Search</Label>
        <Input
          id="edit-lead-view-search"
          value={typeof values.q === "string" ? values.q : ""}
          maxLength={200}
          placeholder="Names and messages"
          onChange={(event) => change({ q: event.target.value || undefined })}
        />
      </div>
      {data.apps.length > 1 ? (
        <FilterRow id="edit-lead-view-app" label="App">
          <Select value={typeof values.app === "string" ? values.app : ANY} onValueChange={(next) => change({ app: next === ANY ? undefined : next })}>
            <SelectTrigger id="edit-lead-view-app" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>All</SelectItem>
              {data.apps.map(({ app }) => (
                <SelectItem key={app} value={app}>
                  {appName(app)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterRow>
      ) : null}
      <LeadFilterRows idPrefix="edit-lead-view" view={readLeadView(values)} onChange={change} />
    </>
  )

  const columns: TableHeaderColumn<LeadSort>[] = [
    // The preset 320px minimum is for a full page; this table sits in a panel.
    { key: "name", label: "Lead", column: "main", className: "min-w-40" },
    { key: "status", label: "Status", sortable: false, column: "meta", className: "hidden @md/list:table-cell" },
    ...(showApp ? [{ key: "app", label: "App", sortable: false, column: "meta", className: "hidden @xl/list:table-cell" } as const] : []),
    { key: "needs", label: "Needs", sortable: false, column: "meta", className: "hidden @2xl/list:table-cell" },
    { key: "score", label: "Score", column: "meta", className: "hidden text-right @lg/list:table-cell" },
    { key: "by", label: "Swiped by", sortable: false, column: "meta", className: "hidden @5xl/list:table-cell" },
    { key: "changed", label: "Last change", column: "meta", className: "hidden text-right @4xl/list:table-cell" },
  ]

  const running = appsHere.some((item) => item.running || item.swipesAgain)
  // On the chat that moved last. For a person on two apps each row names the app it acts on.
  const rowMenuItems = (lead: LeadListItem): RowMenuItem[] => {
    const later: RowMenuItem[] = lead.canPutOff
      ? [{ label: "Later", icon: <ClockIcon className="size-4" />, onSelect: () => onRowAction("later", lead) }]
      : lead.laterUntil
        ? [{ label: "Bring back now", icon: <ClockIcon className="size-4" />, onSelect: () => onRowAction("bring-back", lead) }]
        : []
    const chat = leadHalves(lead).find((half) => half.matchId !== null && half.matchId === lead.matchId)
    if (!chat || chat.overWhy === "blocked") return later
    // The chat that moved last, which may be in a chat app, and the dating app's own.
    const newest = chat.places[0]
    const own = chat.places.find((place) => place.chatId === null)
    const several = lead.halves.length > 0 || chat.places.length > 1
    const moves: RowMenuItem[] = [
      ...(chat.movedToText && own?.open
        ? [{ label: `Back on ${appName(own.app)}`, icon: <Undo2Icon className="size-4" />, onSelect: () => onRowAction("back", lead) }]
        : []),
      ...(chat.overWhy === "no-spark" ? [] : [{ label: "Move to", icon: <MessageSquareShareIcon className="size-4" />, onSelect: () => onRowAction("move", lead) }]),
    ]
    // A sample has no phone to read its chat or unmatch it, and a menu row has no room to say so.
    if (lead.sample) return [...later, ...moves]
    return [
      ...later,
      ...(newest?.open
        ? [{ label: `Read the chat again${several ? ` on ${appName(newest.app)}` : ""}`, icon: <RefreshCwIcon className="size-4" />, onSelect: () => onRowAction("read-chat", lead) }]
        : []),
      ...moves,
      ...(own?.open
        ? [{ label: `Unmatch${several ? ` on ${appName(own.app)}` : ""}`, icon: <UserRoundXIcon className="size-4" />, destructive: true, onSelect: () => onRowAction("unmatch", lead) }]
        : []),
    ]
  }
  const rightClickLead = rightClick ? leads.find((lead) => lead.id === rightClick.id) : undefined

  /** The phone reads this lead's chat again: from the row's right-click, the ⋮ or the AI. */
  const readingWords = (lead: LeadListItem): string => {
    const reading = data.reads.find((read) => read.matchId !== null && leadHalves(lead).some((half) => half.matchId === read.matchId))
    return reading ? `${phoneReadWords(reading)}, ` : ""
  }

  const row = (lead: LeadListItem) => (
    <CrmTableRow
      key={lead.id}
      open={lead.id === openId}
      label={lead.name}
      tick={massSelect ? { shown: true, ticked: selection.selected.has(lead.id), onToggle: () => selection.toggle(lead.id) } : null}
      onOpen={() => onOpen(lead.id)}
      onRightClick={(x, y) => setRightClick({ id: lead.id, x, y })}
    >
      <TableCell column="main" className="min-w-40">
        <span className="flex min-w-0 items-center gap-2" data-lead-id={lead.id}>
          <OpenBar />
          <LeadAvatar name={lead.name} photoId={lead.photoId} className="size-7 text-xs" />
          <span className="grid min-w-0 leading-tight">
            <span className="flex min-w-0 items-center gap-1.5">
              <span data-row-name="" className={cn("line-clamp-1 min-w-0 break-all", lead.unreadCount ? "font-semibold" : "font-medium")}>
                {nameAndAge(lead.name, lead.age)}
              </span>
              {lead.starred ? <StarIcon role="img" aria-label="Starred" className="size-3.5 shrink-0 fill-amber-400 text-amber-500" /> : null}
              {lead.unreadCount ? (
                <span className="size-1.5 shrink-0 rounded-full bg-foreground" role="img" aria-label={`${lead.unreadCount} unread`} />
              ) : null}
              {/* A sample says so, so it is never taken for a real person. It goes where the row is tight, at a phone's width. */}
              {lead.sample ? (
                <Badge variant="secondary" className="hidden shrink-0 font-normal text-muted-foreground @md/list:inline-flex">
                  Sample
                </Badge>
              ) : null}
            </span>
            <span className="line-clamp-1 min-w-0 break-all text-xs text-muted-foreground">
              {readingWords(lead)}
              <NeedsLine lead={lead} />
              {showApp ? <span className="@xl/list:hidden">{appNames(leadApps(lead))}, </span> : null}
              {lead.status === "date" && lead.dateAt ? (
                // The day leads while the Needs column, which holds it, is hidden; it says "Date", so the status is left out.
                <span className="@2xl/list:hidden">{dateDayWords(lead.dateAt)}, </span>
              ) : (
                // The status under the name once its own column has gone.
                <span className="@md/list:hidden">{LEAD_STATUS_WORDS[lead.status]}, </span>
              )}
              {lead.overWhy ? `${LEAD_OVER_WORDS[lead.overWhy]}, ` : ""}
              {foundMessage(lead, view.q, found)?.line ?? secondLine(lead)}
            </span>
          </span>
        </span>
      </TableCell>
      <TableCell column="meta" className="hidden @md/list:table-cell">
        <StatusPill status={lead.status} />
      </TableCell>
      {showApp ? (
        <TableCell column="mutedMeta" className="hidden @xl/list:table-cell">
          {/* Somebody on two apps, or who moved to a chat app, has a line for each. */}
          <span className="grid leading-tight whitespace-nowrap">
            {leadApps(lead).map((app) => (
              <span key={app}>{appName(app)}</span>
            ))}
          </span>
        </TableCell>
      ) : null}
      <TableCell column="meta" className="hidden @2xl/list:table-cell">
        <NeedsBadge lead={lead} />
      </TableCell>
      <TableCell
        column="meta"
        className={cn(
          "hidden text-right font-semibold tabular-nums @lg/list:table-cell",
          (lead.status === "passed" || lead.status === "over") && "font-normal text-muted-foreground"
        )}
      >
        {lead.score ?? <span className="font-normal text-muted-foreground">-</span>}
      </TableCell>
      <TableCell column="mutedMeta" className="hidden @5xl/list:table-cell">
        {lead.swipedBy === "ai" ? "The AI" : lead.swipedBy === "member" ? "You" : "Nobody yet"}
      </TableCell>
      <TableCell column="mutedMeta" className="hidden text-right whitespace-nowrap @4xl/list:table-cell">
        {whenWords(lead.changedAt)}
      </TableCell>
    </CrmTableRow>
  )

  // A lead is read as the pointer or the keyboard reaches its row (part 7).
  const prefetchFrom = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return
    const id = target.closest("tr")?.querySelector<HTMLElement>("[data-lead-id]")?.dataset.leadId
    if (id && id !== openId) onPrefetch(id)
  }

  return (
    <div className="@container/list flex min-h-0 flex-1 flex-col">
      <CrmListHeader
        tabs={heading}
        end={headingEnd}
        menuLabel="More for leads"
        search={{
          name: "lead-search",
          label: "Search leads",
          placeholder: "Search leads",
          value: view.q ?? "",
          onChange: (text) => onView({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        menuItems={[{ label: "Add a lead", icon: <UserRoundPlusIcon />, onClick: onAddLead }]}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy === "mass" || busy === "clear-dead"}
              onClear={selection.clear}
              main={(menu) =>
                tickedChats.length ? (
                  <>
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        onSendDrafts(tickedChats)
                      }}
                    >
                      Send drafts{tickedChats.length < ticked.length ? `, ${tickedChats.length} of them are chats` : ""}
                    </SelectedMenuRow>
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        onClearDead(tickedChats)
                      }}
                    >
                      Unmatch dead chats
                    </SelectedMenuRow>
                  </>
                ) : (
                  <p className="px-2 py-1.5 text-sm text-muted-foreground">
                    None of these is a chat. Cards are swiped one at a time, because an app swipes only the card on the phone's screen.
                  </p>
                )
              }
              pages={{}}
            />
          ) : null
        }
        filter={
          <FilterPopover
            count={leadFilterCount(filters)}
            open={filterOpen}
            onOpenChange={setFilterOpen}
            onClear={() => onView(NO_FILTERS)}
            save={
              <Button
                type="button"
                onClick={() => {
                  setFilterOpen(false)
                  setSavingView(true)
                }}
              >
                Save as view
              </Button>
            }
          >
            <LeadFilterRows idPrefix="lead-filter" view={filters} onChange={onView} />
          </FilterPopover>
        }
        primary={
          running ? (
            <DashboardToolbarButton type="button" disabled={busy === "loop"} onClick={() => onStop(view.app ?? null)}>
              {busy === "loop" ? <Loader2Icon className="animate-spin" /> : <SquareIcon />}
              {/* In a narrow header the words drop and the icon stays, as Filter's do. */}
              <span className="@max-3xl:sr-only">Stop swiping</span>
            </DashboardToolbarButton>
          ) : appsHere.length ? (
            <AppPicker label="Start swiping, on which app" data={data} apps={appsHere} onPick={onStart}>
              {(onClick) => (
                <DashboardToolbarButton type="button" disabled={busy === "loop"} onClick={onClick}>
                  {busy === "loop" ? <Loader2Icon className="animate-spin" /> : <PlayIcon />}
                  <span className="@max-3xl:sr-only">Start swiping</span>
                </DashboardToolbarButton>
              )}
            </AppPicker>
          ) : (
            <DashboardToolbarButton type="button" onClick={onAddApp}>
              <PlusIcon />
              <span className="@max-3xl:sr-only">Add an app</span>
            </DashboardToolbarButton>
          )
        }
        view={
          <SavedViewsControls
            here={here}
            views={views}
            filters={currentView}
            onOpen={(saved) => {
              const next = readLeadView(saved.filters)
              onView({ app: undefined, q: undefined, ...NO_FILTERS, sort: undefined, direction: undefined, ...next, tab: view.tab })
            }}
            editFields={editViewFields}
            saveButton={false}
            buttonVariant="ghost"
          />
        }
      />
      {headingRow}
      {/* The chat apps are no tab of their own, so one that stopped is said on every tab. */}
      <StoppedLines data={data} apps={[...appsHere, ...data.chatApps]} busy={busy} onResume={onResume} onOpenPicture={onOpenPicture} />
      {sending}
      <DatesSplit month={view.tab === "dates" ? <DatesMonth leads={view.app ? data.leads.filter((lead) => lead.apps.includes(view.app as DatingApp)) : data.leads} daysOff={data.daysOff} turnTo={dateSet} onOpen={onOpen} onMarkDays={onMarkDays} /> : null}>
        <div
          className="flex h-full min-h-0 flex-1 flex-col"
          onPointerOver={(event) => prefetchFrom(event.target)}
          onFocusCapture={(event) => prefetchFrom(event.target)}
        >
          <CrmTable
            columns={columns}
            sort={sort}
            direction={direction}
            onSort={toggleSort}
            actions={false}
            select={
              massSelect
                ? {
                    noun: "leads",
                    disabled: visibleIds.length === 0,
                    checked: selection.selectAllState(visibleIds),
                    onToggle: () => selection.toggleVisible(visibleIds),
                  }
                : null
            }
            after={overFound && leads.length ? <OverFound count={overFound} onShow={showOver} /> : undefined}
            empty={leads.length ? undefined : overFound ? <OverFound count={overFound} onShow={showOver} /> : <EmptyWords data={data} view={view} searching={searching} busy={busy} onView={onView} onPairPhone={onPairPhone} onAddSamples={onAddSamples} onAddApp={onAddApp} />}
          >
            {grouped
              ? groups.map((entry) => (
                  <React.Fragment key={entry.group}>
                    <CrmGroupRow
                      label={LEAD_GROUP_WORDS[entry.group]}
                      count={entry.rows.length}
                      folded={headings.isFolded(entry.group)}
                      onToggle={() => headings.toggle(entry.group)}
                    />
                    {headings.isFolded(entry.group) ? null : entry.rows.map(row)}
                  </React.Fragment>
                ))
              : leads.map(row)}
          </CrmTable>
        </div>
      </DatesSplit>
      {rightClick && rightClickLead ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(massSelect ? undefined : rightClick.id) }}
          items={rowMenuItems(rightClickLead)}
          onClose={() => setRightClick(null)}
        />
      ) : null}
      <SaveViewDialog open={savingView} here={here} filters={currentView} onClose={() => setSavingView(false)} />
    </div>
  )
}

/** What a search finds only among the leads that are over, with the button that shows them. */
function OverFound({ count, onShow }: { count: number; onShow: () => void }) {
  return (
    <span className="grid justify-items-center gap-2 py-2 text-center text-sm text-muted-foreground">
      <span>{count === 1 ? "1 lead that is over matches." : `${count} leads that are over match.`}</span>
      <Button type="button" variant="outline" size="sm" onClick={onShow}>
        Show over
      </Button>
    </span>
  )
}

/** Before a last line of ours: "You", or that it has not gone. */
function whoWrote({ lastLineUnsent: unsent }: LeadListItem): string {
  if (!unsent) return "You"
  if (unsent.why === "failed") return "Not sent"
  return unsent.at ? `Sends ${comingWords(unsent.at)}` : "Not sent yet"
}

/** What the grey line under a name says when no search found it by a message: the chat's last line, with "You:" or why it has not gone before one of ours, or what happened to the card. */
export function secondLine(lead: LeadListItem): string {
  const lastLine = lead.lastLine && lead.lastLineOurs ? `${whoWrote(lead)}: ${lead.lastLine}` : lead.lastLine
  // The date's day and time are in Needs, or lead this line while Needs is hidden, so the line holds the place, unless a message to them has not gone.
  if (lead.status === "date") return (lead.lastLineUnsent ? lastLine : lead.datePlace) || lastLine || "Said yes to a date"
  if (lead.matchId) return lastLine || (lead.source === "weekly" ? "Weekly surprise match" : "No messages yet")
  if (lead.waiting === "decide") return "Met on another app"
  if (lead.waiting === "second-look") return "Passed by the AI, just under your line"
  if (lead.status === "new") return lead.source === "likes_you" ? "Liked you first" : "Not swiped yet"
  return `Read ${whenWords(lead.changedAt)}`
}

/** The apps Date can run today, for the words on a dashboard with none. */
const READY_APPS = DATING_APPS.filter((app) => DATING_APP_WORDS[app].ready)

/** What the list says with no rows, with the button that brings rows back where one does. */
function EmptyWords({
  data,
  view,
  searching,
  busy,
  onView,
  onPairPhone,
  onAddSamples,
  onAddApp,
}: {
  data: DatingDashboard
  view: LeadView
  searching: boolean
  busy: string | null
  onView: (patch: Record<string, unknown>) => void
  onPairPhone: () => void
  onAddSamples: () => void
  onAddApp: () => void
}) {
  if (!data.apps.length) {
    return (
      <span className="grid justify-items-center gap-2">
        <span>No app yet. Date runs {appList(READY_APPS)}, one account of each.</span>
        <Button type="button" size="sm" onClick={onAddApp}>
          <PlusIcon /> Add an app
        </Button>
      </span>
    )
  }
  if (!data.leads.length) {
    if (data.phones.some((phone) => phone.paired)) return <>No leads yet. Start swiping, at the top of this list, has the AI read cards and swipe by your rules.</>
    return (
      <span className="grid justify-items-center gap-2">
        <span>No leads yet. Pair a phone to start, or add sample data to look around first.</span>
        <span className="flex flex-wrap justify-center gap-2">
          <Button type="button" size="sm" onClick={onPairPhone}>
            <KeyRoundIcon /> Pair a phone
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={busy === "samples"} onClick={onAddSamples}>
            {busy === "samples" ? <Loader2Icon className="animate-spin" /> : null}
            Add sample data
          </Button>
        </span>
      </span>
    )
  }
  // Names are searched here and messages on the server, so no answer yet is not a no.
  if (searching) {
    return (
      <span className="inline-flex items-center gap-2" aria-live="polite">
        <Loader2Icon className="size-4 animate-spin" /> Looking in messages
      </span>
    )
  }
  if (view.q || leadFilterCount(view)) {
    return (
      <span className="grid justify-items-center gap-2">
        <span>{view.q ? `No lead matches "${view.q}".` : "No lead matches these filters."}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onView({ q: undefined, ...NO_FILTERS })}
        >
          Clear filters
        </Button>
      </span>
    )
  }
  if (view.app && !data.leads.some((lead) => lead.apps.includes(view.app as DatingApp))) return <>No leads on {appName(view.app)} yet.</>
  if (view.tab === "dates") return <>No dates yet. When someone says yes to the drink or coffee the AI offered, they show here.</>
  if (view.tab === "matches") return <>No matches yet.</>
  return (
    <span className="grid justify-items-center gap-2">
      <span>Every lead is over.</span>
      <Button type="button" variant="outline" size="sm" onClick={() => onView({ over: true })}>
        Show over
      </Button>
    </span>
  )
}

/** Filter's rows, also Edit view's: status, who swiped, the lowest score, a chat app, Starred, Gone quiet, Show over and No samples. */
function LeadFilterRows({ idPrefix, view, onChange }: { idPrefix: string; view: LeadView; onChange: (patch: Record<string, string | number | boolean | undefined>) => void }) {
  return (
    <>
      <FilterRow id={`${idPrefix}-group`} label="Status">
        <Select value={view.group ?? ANY} onValueChange={(next) => onChange({ group: next === ANY ? undefined : next })}>
          <SelectTrigger id={`${idPrefix}-group`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any</SelectItem>
            {LEAD_GROUPS.map((group) => (
              <SelectItem key={group} value={group}>
                {LEAD_GROUP_WORDS[group]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      <FilterRow id={`${idPrefix}-by`} label="Swiped by">
        <Select value={view.by ?? ANY} onValueChange={(next) => onChange({ by: next === ANY ? undefined : next })}>
          <SelectTrigger id={`${idPrefix}-by`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Anybody</SelectItem>
            <SelectItem value="member">You</SelectItem>
            <SelectItem value="ai">The AI</SelectItem>
          </SelectContent>
        </Select>
      </FilterRow>
      <FilterRow id={`${idPrefix}-score`} label="Score">
        <Select value={view.score ? String(view.score) : ANY} onValueChange={(next) => onChange({ score: next === ANY ? undefined : Number(next) })}>
          <SelectTrigger id={`${idPrefix}-score`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any score</SelectItem>
            {LEAD_SCORE_FLOORS.map((floor) => (
              <SelectItem key={floor} value={String(floor)}>
                {floor} or more
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      <FilterRow id={`${idPrefix}-chat-app`} label="Chat app">
        <Select value={view.chatApp ?? ANY} onValueChange={(next) => onChange({ chatApp: next === ANY ? undefined : next })}>
          <SelectTrigger id={`${idPrefix}-chat-app`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any</SelectItem>
            {CHAT_APPS.map((app) => (
              <SelectItem key={app} value={app}>
                {appName(app)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      <FilterRow id={`${idPrefix}-starred`} label="Starred">
        <Switch className="justify-self-start" id={`${idPrefix}-starred`} checked={Boolean(view.starred)} onCheckedChange={(on) => onChange({ starred: on || undefined })} />
      </FilterRow>
      <FilterRow id={`${idPrefix}-quiet`} label="Gone quiet">
        <div className="flex items-center gap-2">
          <Switch id={`${idPrefix}-quiet`} checked={Boolean(view.quiet)} onCheckedChange={(on) => onChange({ quiet: on || undefined })} />
          <span className="text-xs text-muted-foreground">No message for 7 days</span>
        </div>
      </FilterRow>
      <FilterRow id={`${idPrefix}-over`} label="Show over">
        <Switch className="justify-self-start" id={`${idPrefix}-over`} checked={Boolean(view.over)} onCheckedChange={(on) => onChange({ over: on || undefined })} />
      </FilterRow>
      <FilterRow id={`${idPrefix}-real`} label="No samples">
        <Switch className="justify-self-start" id={`${idPrefix}-real`} checked={Boolean(view.real)} onCheckedChange={(on) => onChange({ real: on || undefined })} />
      </FilterRow>
    </>
  )
}

function FilterRow({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2">
      <Label htmlFor={id} className="text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  )
}
