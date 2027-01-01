import * as React from "react"
import { CalendarHeartIcon, HeartIcon, KeyRoundIcon, Loader2Icon, PlusIcon, StarIcon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SaveViewDialog, SavedViewsControls, type EditFields, type SavedViewsScreen } from "@/components/shared/saved-views"
import { useTableColumns } from "@/components/shared/table-columns"
import { NO_MATCH_LINE } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, shownRowIds, useRecordsList, type ListColumn, type ListGroup } from "@/components/shared/three-panel/records-list"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FieldLabel } from "@/components/ui/field-label"
import { addSampleData } from "@/lib/api/dating/phone"
import { markDaysOffNow } from "@/lib/api/dating/settings"
import type { SavedView } from "@/lib/api/saved-views"
import { datingErrorMessage } from "@/lib/dating/errors"
import { DATING_SAVED_VIEW_KIND, describeLeadView } from "@/lib/dating/lead-views"
import {
  defaultLeadDirection,
  foundMessage,
  LEAD_STATUS_WORDS,
  LEAD_STATUSES,
  leadApps,
  leadAppCounts,
  leadFilterCount,
  needsYouCount,
  onNeedsYou,
  overAsked,
  overMatches,
  readLeadView,
  type FoundInMessages,
  type LeadListItem,
  type LeadSort,
  type LeadStatus,
  type LeadView,
} from "@/lib/dating/leads"
import { appName, DATING_APP_WORDS, DATING_APPS, type DatingApp } from "@/lib/dating/options"
import { plural } from "@/lib/format/plural"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { savedViewScreen, type SavedViewValues } from "@/lib/saved-views"

import { ADD_APP_ROW } from "./apps-menu"
import { DatesMonth, DatesSplit } from "./dates-month"
import { cardToSwipe, leadActions, swipeLead, type LeadActionTools } from "./lead-actions"
import { LeadAvatar } from "./lead-avatar"
import { leadBulk } from "./lead-bulk"
import { AppCell, NameCell, NeedsCell, ScoreCell, StatusCell } from "./lead-cells"
import { clearedFilters, LeadFilterRows } from "./lead-filter"
import { useLeadKeys } from "./lead-keys"
import { COLUMN_SHOWS, LeadLine } from "./lead-line"
import { LeadRecord, type LeadTab } from "./lead-record"
import { appList } from "./phone-apps"
import { SendingLine } from "./sending-line"
import { StartSwiping } from "./start-swiping"
import { StoppedLines } from "./stopped-lines"
import { useDating } from "./use-dating"
import { useFoldedHeadings } from "./use-folded-headings"
import type { OpenLead } from "./use-open-lead"
import type { Sending } from "./use-sending"
import { nameAndAge, whenWords } from "./words"

const NOUN = { one: "lead", many: "leads" }

/** What the table's columns are saved under. Never renamed. */
const TABLE = "dating-leads"

/** The member's own saved views on this site, one set for every app. */
function viewsHere(siteId: string): SavedViewsScreen {
  return {
    screen: savedViewScreen(DATING_SAVED_VIEW_KIND, siteId),
    describe: (filters) => describeLeadView(readLeadView(filters)),
    kept: (filters) => readLeadView(filters) as SavedViewValues,
  }
}

/** The headings of All, a tab per app, and Dates: each status in the order a lead goes through them. */
const GROUPS: ListGroup<LeadListItem>[] = LEAD_STATUSES.map((status) => ({ key: status, label: LEAD_STATUS_WORDS[status], has: (lead) => lead.status === status }))

/** The tabs that are no app. */
const ALL = "all"
const NEEDS_YOU = "waiting"

type LeadsSectionProps = {
  frame: CrmFrame
  views: SavedView[]
  view: LeadView
  /** The leads to show, filtered and in order. */
  shown: LeadListItem[]
  /** What the search found inside messages, and whether the server is still looking. */
  found: FoundInMessages
  searching: boolean
  /** What the address names, and the lead that is. */
  asked: string | undefined
  lead: LeadListItem | null
  open: OpenLead
  sending: Sending
}

/**
 * Leads and Dates, on the shell's one list and record (task "Polish/01",
 * Section D). Every lead and its status (Tyler, 20 Oct 2026: "middle is a list
 * of all the leads and its status").
 *
 * - **Tabs:** All, Needs you, and a tab per app once two are set up (Tyler,
 *   23 Dec 2026: "the first tab still needs to be an "All" tab"). Needs you
 *   has every lead that waits on the member, from every app, who waited
 *   longest first.
 * - **Rows** stand under their status, the folded headings remembered for
 *   each list, or run as one list once a column is sorted. A third click on
 *   that column lets the sort go, as the × after its arrow does.
 * - **Cells** are changed in the table (`lead-cells.tsx`).
 * - **Right-click** and the open lead's footer have the same actions
 *   (`lead-actions.tsx`).
 * - **Dates** has its month over the list, with a handle between them.
 * - **Search** looks in names, last lines and every message. A row found by a
 *   message shows the line with the words, and opens at it.
 */
export function LeadsSection({ frame, views, view, shown, found, searching, asked, lead, open, sending }: LeadsSectionProps) {
  const dating = useDating()
  const { data, busy, reload, act, openLead } = dating
  const setView = useListSearchNavigate()
  const needsYou = onNeedsYou(view)
  const onDates = view.tab === "dates"
  const sort: LeadSort = view.sort ?? "changed"
  const direction = view.direction ?? defaultLeadDirection(sort)
  const flipSort = useListSort<LeadSort>({ sort, direction }, defaultLeadDirection)
  // A column sorts on the first click and turns round on the second. The
  // third lets the sort go, so the status headings come back: the shell's
  // helper only ever turns it round. Last change is the list's own order, so
  // it keeps its headings and only turns round.
  const onSort = (column: LeadSort) => {
    if (column !== "changed" && view.sort === column && view.direction !== undefined) setView({ sort: undefined, direction: undefined })
    else flipSort(column)
  }

  const [filterOpen, setFilterOpen] = React.useState(false)
  const [savingView, setSavingView] = React.useState(false)
  // The open lead's tab stays while other leads open.
  const [leadTab, setLeadTab] = React.useState<LeadTab>("chat")
  // The day of a date the member just set, which the month on Dates turns to.
  const [dateSet, setDateSet] = React.useState<Date | null>(null)
  const here = React.useMemo(() => viewsHere(data.siteId), [data.siteId])
  const setUp = data.apps.map((item) => item.app)
  /** The apps this list is of: the tab's, or all of them. */
  const appsHere = view.app ? data.apps.filter((item) => item.app === view.app) : data.apps
  // An app's own tab says the app already, and so does having only one.
  const showApp = appsHere.length > 1 || shown.some((each) => leadApps(each).length > 1)

  // Grouped under headings unless a column is sorted. Needs you is one list, the longest wait first.
  const grouped = view.sort === undefined && !needsYou
  const headings = useFoldedHeadings(view.tab ?? "all", overAsked(view))
  const folds = { folded: (key: string) => headings.isFolded(key as LeadStatus), toggle: (key: string) => headings.toggle(key as LeadStatus) }
  // Nothing is in sight until the folded headings are read, or a row under one could be opened on arrival.
  const shownIds = !headings.ready ? [] : grouped ? shownRowIds(shown, GROUPS, folds) : shown.map((each) => each.id)

  const filterKey = JSON.stringify({ ...view, sort: undefined, direction: undefined })
  const work = useRecordWork({ describeError: datingErrorMessage, refresh: reload })
  const kept = useRecordsList({
    noun: NOUN,
    rows: shown,
    shownIds,
    openId: lead?.id,
    filterKey,
    listKey: JSON.stringify(view),
    work,
    describeError: datingErrorMessage,
  })
  const list = {
    ...kept,
    open: (id: string) => {
      // The open lead again, now found by a message: its chat goes there.
      const again = lead && id === lead.id ? foundMessage(lead, view.q, found) : undefined
      if (again && lead) open.setPick({ leadId: lead.id, matchId: again.matchId, chatId: again.chatId, jumpTo: again.messageId })
      kept.open(id)
    },
  }

  const tools: LeadActionTools = {
    dating,
    gone: ({ id }, job) =>
      kept.deleteMany(async () => {
        await job()
        return { done: [id], kept: [] }
      }),
    // After a move the chat with the newest message shows, which is the new one.
    moved: ({ id }) => open.pick?.leadId === id && open.setPick(null),
    dateSet: setDateSet,
  }
  const { start } = kept.rowActions

  // L and P are for a card on its own. Beside a chat, a key meant for the
  // chat must not like the same person on the other app.
  const toSwipe = lead && !open.place && busy === null ? cardToSwipe(lead) : undefined
  useLeadKeys({
    ids: shownIds,
    openId: lead?.id,
    onOpen: (id) => openLead(id, true),
    onSwipe: toSwipe ? (decision) => swipeLead(dating, toSwipe, decision) : null,
  })

  // A link naming the chat opens its lead under the lead's own id, so the place
  // kept for next time names a row of the list.
  const leadId = lead?.id
  React.useEffect(() => {
    if (leadId && asked !== leadId) openLead(leadId, true)
  }, [leadId, asked, openLead])

  const filters = readLeadView({ ...view, tab: undefined, q: undefined, sort: undefined, direction: undefined })
  const currentView = readLeadView({ ...view, tab: undefined }) as SavedViewValues
  const overFound = overMatches(data.leads, view, found)
  const showOver = () => setView({ over: true })

  const editViewFields: EditFields = ({ filters: values, change }) => {
    const edited = readLeadView(values)
    return (
      <>
        <div className="grid gap-1.5">
          <FieldLabel htmlFor="edit-lead-view-search">Search</FieldLabel>
          <Input id="edit-lead-view-search" value={typeof values.q === "string" ? values.q : ""} maxLength={200} placeholder="Names and messages" onChange={(event) => change({ q: event.target.value || undefined })} />
        </div>
        {setUp.length > 1 && !onNeedsYou(edited) ? (
          <FilterChoice id="edit-lead-view-app" label="App" value={edited.app} all="Any" options={setUp.map((app) => ({ value: app, label: appName(app) }))} onPick={(app) => change({ app })} />
        ) : null}
        <LeadFilterRows idPrefix="edit-lead-view" view={edited} apps={setUp} onChange={change} />
      </>
    )
  }

  const counts = leadAppCounts(data.leads, view, found)
  const tab = (value: string, label: string, count: number) => ({ value, label, count, ariaLabel: `${label}, ${count}` })
  const tabs = [
    tab(ALL, "All", counts.all),
    ...(onDates ? [] : [tab(NEEDS_YOU, "Needs you", needsYouCount(data.leads))]),
    ...(setUp.length > 1 ? setUp.map((app) => tab(app, appName(app), counts[app])) : []),
  ]
  const pickTab = (next: string) => {
    if (next === NEEDS_YOU) return setView({ group: NEEDS_YOU, app: undefined, over: undefined })
    setView({ app: next === ALL ? undefined : next, ...(needsYou ? { group: undefined } : {}) })
  }

  const columns: ListColumn<LeadListItem, LeadSort | "status" | "app" | "needs" | "by">[] = [
    { key: "status", label: "Status", sortable: false, className: COLUMN_SHOWS.status.column, cell: (row) => <StatusCell lead={row} tools={tools} start={start} /> },
    ...(showApp ? [{ key: "app" as const, label: "App", sortable: false as const, className: COLUMN_SHOWS.app.column, cell: (row: LeadListItem) => <AppCell lead={row} tools={tools} start={start} /> }] : []),
    { key: "needs", label: "Needs", sortable: false, className: COLUMN_SHOWS.needs.column, cell: (row) => <NeedsCell lead={row} tools={tools} start={start} onOpen={() => list.open(row.id)} /> },
    { key: "score", label: "Score", className: "hidden md:hidden @lg:table-cell", cell: (row) => <ScoreCell lead={row} tools={tools} /> },
    { key: "by", label: "Swiped by", sortable: false, className: "hidden md:hidden @6xl:table-cell", cell: (row) => (row.swipedBy === "ai" ? "The AI" : row.swipedBy === "member" ? "You" : "Nobody yet") },
    { key: "changed", label: "Last change", className: "hidden whitespace-nowrap md:hidden @5xl:table-cell", cell: (row) => whenWords(row.changedAt) },
  ]
  const { hidden } = useTableColumns(TABLE, [{ key: "name", label: "Lead" }, ...columns])

  const ticked = shown.filter((each) => kept.ticked.includes(each.id))

  const middle = (
    <>
      <RecordsList<LeadListItem, LeadSort | "status" | "app" | "needs" | "by">
        name={TABLE}
        list={list}
        rows={shown}
        heading={onDates && tabs.length === 1 ? { icon: CalendarHeartIcon, label: "Dates" } : undefined}
        tabs={<DashboardTabs value={needsYou ? NEEDS_YOU : (view.app ?? ALL)} onValueChange={pickTab} tabs={tabs} />}
        search={{ value: view.q ?? "", label: "Search leads by name or message" }}
        filter={
          <FilterPopover
            contentClassName="w-64"
            count={leadFilterCount(filters)}
            open={filterOpen}
            onOpenChange={setFilterOpen}
            onClear={() => setView(clearedFilters(view))}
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
            <LeadFilterRows idPrefix="lead-filter" view={filters} apps={setUp} onChange={setView} />
          </FilterPopover>
        }
        view={
          <SavedViewsControls
            here={here}
            views={views}
            filters={currentView}
            onOpen={(saved) => {
              const next = readLeadView(saved.filters)
              setView({ ...clearedFilters(view), app: undefined, group: undefined, q: undefined, sort: undefined, direction: undefined, ...next, tab: onNeedsYou(next) ? undefined : view.tab })
            }}
            editFields={editViewFields}
            saveButton={false}
            buttonVariant="ghost"
          />
        }
        primary={<StartSwiping apps={appsHere} app={view.app} />}
        main={{
          key: "name",
          label: "Lead",
          cell: (row) => ({
            lead: <LeadAvatar name={row.name} photoId={row.photoId} className="size-7 text-xs" />,
            name: nameAndAge(row.name, row.age),
            line: <LeadLine lead={row} reads={data.reads} words={view.q} found={found} showApp={showApp} hidden={hidden} />,
            strong: row.unreadCount > 0,
            children: (
              <>
                {row.starred ? <StarIcon role="img" aria-label="Starred" className="size-3.5 shrink-0 fill-amber-400 text-amber-500" /> : null}
                {row.unreadCount ? <span className="size-1.5 shrink-0 rounded-full bg-foreground" role="img" aria-label={`${row.unreadCount} unread`} /> : null}
                {/* A sample says so, so it is never taken for a real person. It goes where the row is tight, so the name keeps the room. */}
                {row.sample ? (
                  <Badge variant="secondary" className="hidden shrink-0 font-normal text-muted-foreground @4xl:inline-flex">
                    Sample
                  </Badge>
                ) : null}
                <NameCell lead={row} tools={tools} />
              </>
            ),
          }),
        }}
        columns={columns}
        // Needs you runs by who waited longest, which is no column's order, so no heading has the arrow.
        sort={needsYou && !view.sort && !view.direction ? "needs" : sort}
        direction={direction}
        onSort={(column) => onSort(column as LeadSort)}
        usualSort={needsYou ? { sort: "needs", direction } : { sort: "changed", direction: defaultLeadDirection("changed") }}
        groups={grouped ? GROUPS : undefined}
        folds={folds}
        around={(table) => (
          <>
            {/* The chat apps are no tab of their own, so one that stopped is said on every tab. */}
            <StoppedLines apps={[...appsHere, ...data.chatApps]} />
            {sending.sentNow.filter((sent) => !sent.to).map((sent) => <SendingLine key={sent.batchId} sent={sent} busy={busy} className="border-b" onUndo={() => void sending.undo(sent)} />)}
            <DatesSplit
              month={
                onDates ? (
                  <DatesMonth
                    leads={view.app ? data.leads.filter((each) => each.apps.includes(view.app as DatingApp)) : data.leads}
                    daysOff={data.daysOff}
                    turnTo={dateSet}
                    onOpen={list.open}
                    onMarkDays={(days, off) => void act("days-off", () => markDaysOffNow(days, off))}
                  />
                ) : null
              }
            >
              <div className="flex h-full min-h-0 flex-1 flex-col">
                {table}
                {overFound && shown.length ? (
                  <div className="shrink-0 border-t p-2">
                    <OverFound count={overFound} onShow={showOver} />
                  </div>
                ) : null}
              </div>
            </DatesSplit>
          </>
        )}
        actions={(row) => leadActions(tools, row)}
        bulk={leadBulk({ list: kept, ticked, dating, run: work.run, leaves: needsYou, onSent: sending.addSent })}
        empty={overFound ? <OverFound count={overFound} onShow={showOver} /> : <EmptyWords view={view} searching={searching} />}
        prefetch={(id) => id !== lead?.id && open.prefetch(id)}
      />
      <SaveViewDialog open={savingView} here={here} filters={currentView} onClose={() => setSavingView(false)} />
    </>
  )

  return frame({
    ids: shownIds,
    showMiddleFor: `${view.app ?? ""}|${view.group ?? ""}`,
    showRightFor: kept.showRightFor,
    middle,
    right: {
      label: "Lead",
      showLabel: "Show the lead",
      content: lead ? (
        <LeadRecord key={lead.id} lead={lead} open={open} tools={tools} sending={sending} tab={leadTab} onTab={setLeadTab} />
      ) : (
        <EmptyRecord
          title="Lead"
          icon={<HeartIcon aria-hidden />}
          line={data.leads.length ? (view.q || leadFilterCount(view) ? NO_MATCH_LINE : "A lead you click shows here.") : "Their profile and your chat show here."}
          hideLabel="Hide the lead"
        />
      ),
    },
  })
}

/** What a search finds only among the leads that are over, with the button that shows them. */
function OverFound({ count, onShow }: { count: number; onShow: () => void }) {
  return (
    <span className="grid justify-items-center gap-2 text-center text-sm text-muted-foreground">
      <span>{`${count} ${plural(count, "lead that is over matches", "leads that are over match")}.`}</span>
      <Button type="button" variant="outline" size="sm" onClick={onShow}>
        Show over
      </Button>
    </span>
  )
}

/** The apps Date can run today, for the words on a dashboard with none. */
const READY_APPS = DATING_APPS.filter((app) => DATING_APP_WORDS[app].ready)

/** What the list says with no rows, with the button that brings rows back where one does. */
function EmptyWords({ view, searching }: { view: LeadView; searching: boolean }) {
  const { data, busy, act, openMenu, openPhones } = useDating()
  const setView = useListSearchNavigate()
  if (!data.apps.length) {
    return (
      <span className="grid justify-items-center gap-2">
        <span>No app yet. Date runs {appList(READY_APPS)}, one account of each.</span>
        <Button type="button" size="sm" onClick={() => openMenu("settings", ADD_APP_ROW)}>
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
          <Button type="button" size="sm" onClick={openPhones}>
            <KeyRoundIcon /> Pair a phone
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={busy === "samples"} onClick={() => void act("samples", addSampleData)}>
            {busy === "samples" ? <Loader2Icon className="animate-spin" /> : null}
            Add sample data
          </Button>
        </span>
      </span>
    )
  }
  // Names are searched here and messages on the server, so no answer yet is not a no.
  if (searching) return <span aria-live="polite">Looking in messages</span>
  if (view.q || leadFilterCount(view)) {
    return (
      <span className="grid justify-items-center gap-2">
        <span>{view.q ? `No lead matches "${view.q}".` : "No lead matches these filters."}</span>
        <Button type="button" variant="outline" size="sm" onClick={() => setView({ q: undefined, ...clearedFilters(view) })}>
          Clear filters
        </Button>
      </span>
    )
  }
  if (onNeedsYou(view)) return <>Nobody waits for you.</>
  if (view.app && !data.leads.some((lead) => lead.apps.includes(view.app as DatingApp))) return <>No leads on {appName(view.app)} yet.</>
  if (view.tab === "dates") return <>No dates yet. When someone says yes to the drink or coffee the AI offered, they show here.</>
  return (
    <span className="grid justify-items-center gap-2">
      <span>Every lead is over.</span>
      <Button type="button" variant="outline" size="sm" onClick={() => setView({ over: true })}>
        Show over
      </Button>
    </span>
  )
}
