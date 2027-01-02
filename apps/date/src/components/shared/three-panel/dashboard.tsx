import * as React from "react"
import { getRouteApi, useNavigate, useRouter } from "@tanstack/react-router"

import { useCrmFrame } from "@/components/crm/crm-frame"
import { ListNoticeProvider } from "@/components/crm/crm-row"
import type { AppBlock } from "@/components/shared/notes/note-block-nodes"
import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { useTabbedMenuState, type MySettingsTab } from "@/components/shared/notes/tabbed-menu"
import type { DashboardsBlockRows } from "@/components/shared/three-panel/dashboards-block"
import { type DashboardListTabs, ListTabsProvider } from "@/components/shared/three-panel/list-tabs"
import { DashboardPagePanel, type DashboardPageApi, type HeldWords } from "@/components/shared/three-panel/page-panel"
import { middleGutterClassName, ThreePanels } from "@/components/shared/three-panels"
import { useWidgetLayout, type WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { ManageWidgetsProvider, WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { widgetsShown, type WidgetLayout, type WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"
import { useLoad } from "@/lib/hooks/use-load"
import { panelLayoutKey } from "@/lib/layout/panel-layout"
import { orderSections } from "@/lib/layout/styling-values"
import type { StoredPage } from "@/lib/notes/page-body"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** What a dashboard reads for its left panel: its page, its rows as arranged, and whatever else it counts. */
type DashboardRead = {
  page: StoredPage
  /** Rows hidden and dragged in the Dashboards block, and the dragged order of the main list's tabs, where it has a ⋮. */
  sections: { hidden: string[]; order: string[]; tabs?: string[] }
}

/** How a dashboard reads and saves itself. Made once, outside a component. */
export type DashboardApi<Read extends DashboardRead> = {
  /** The name the read is kept under between visits, so coming back draws it at once. */
  remember: string
  load: () => Promise<Read>
  /** The counts alone, read again after every change. */
  counts: () => Promise<Partial<Read>>
  saveSections: (sections: Read["sections"]) => Promise<unknown>
  page: DashboardPageApi
  widgets: WidgetStore
}

const authenticatedRoute = getRouteApi("/_authenticated")

/**
 * Each row's own filters, kept per person and site in this browser, so a row
 * opened from the Dashboards block has the ones it was left with (Tyler's
 * polish pick, 18 Nov 2026: "remembered per person and site"). `keys` is what
 * is kept: never the words typed, the page or the open record.
 */
function useRowFilters<Search extends Record<string, unknown>>(
  name: string,
  section: string,
  search: Search,
  keys: readonly (keyof Search & string)[]
) {
  const { user, workspaces } = authenticatedRoute.useLoaderData()
  const site = workspaces.workspaces.find((workspace) => workspace.active) ?? workspaces.workspaces[0]
  const prefix = `${name}:${user.id}:${site?.id ?? ""}`
  const kept = JSON.stringify(Object.fromEntries(keys.flatMap((key) => (search[key] === undefined ? [] : [[key, search[key]]]))))
  React.useEffect(() => {
    if (section === "overview") return
    try {
      if (kept === "{}") localStorage.removeItem(`${prefix}:${section}`)
      else localStorage.setItem(`${prefix}:${section}`, kept)
    } catch {
      // A browser that keeps nothing opens each row on its defaults.
    }
  }, [kept, prefix, section])
  return (row: string): Partial<Search> => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(`${prefix}:${row}`) ?? "null")
      if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {}
      return Object.fromEntries(
        Object.entries(saved).filter(([key]) => (keys as readonly string[]).includes(key))
      ) as Partial<Search>
    } catch {
      return {}
    }
  }
}

/**
 * What a three-panel dashboard holds while its rows change: the left panel's
 * read, the counts, the rows as arranged, Overview's widgets, the left ⋮, and
 * the `frame` its lists draw into. `ThreePanelDashboard` draws it.
 */
export function useDashboard<Read extends DashboardRead, Search extends Record<string, unknown>>(
  api: DashboardApi<Read>,
  {
    section,
    loaded,
    search,
    filters,
    filterName,
    seed,
  }: {
    /** The row the address names. */
    section: string
    /** What the route read, for the row showing. A new one means something changed. */
    loaded: { section: string }
    search: Search
    /** The address words each row keeps between visits. */
    filters: readonly (keyof Search & string)[]
    /** Names them in this browser. Never renamed. */
    filterName: string
    /** The left panel's read as the route brought it, so the panel is there on the first paint. */
    seed?: Read | null
  }
) {
  const router = useRouter()
  const pageRead = useLoad(api.load, api.page.message, { remember: api.remember, seed })
  const read = pageRead.data
  const setRead = pageRead.setData

  // Every change reads the counts again, so a pill on the left never disagrees
  // with the list beside it. Only the newest answer counts.
  const asked = React.useRef(0)
  const firstLoad = React.useRef(loaded)
  React.useEffect(() => {
    if (loaded === firstLoad.current) return
    const mine = ++asked.current
    api
      .counts()
      .then((next) => {
        if (mine === asked.current) setRead((current) => (current ? { ...current, ...next } : current))
      })
      .catch(() => undefined)
  }, [api, loaded, setRead])

  // `sync` waits for the list. Without it the router answers at once, so a
  // deleted record could be opened again as the old list's first row.
  const onChanged = React.useCallback(() => router.invalidate({ sync: true }), [router])

  // Shown at once and saved behind; a refused save puts them back.
  const changeSections = (change: Partial<Read["sections"]>) => {
    if (!read) return
    const was = read.sections
    const next = { ...was, ...change }
    setRead((current) => (current ? { ...current, sections: next } : current))
    api.saveSections(next).catch((error: unknown) => {
      setRead((current) => (current ? { ...current, sections: was } : current))
      showErrorToast(api.page.message(error))
    })
  }

  // For a list that reads itself, and so knows a count before the next read does.
  const setCounts = React.useCallback(
    (counts: Partial<Read>) =>
      setRead((current) =>
        current && Object.entries(counts).some(([key, value]) => current[key as keyof Read] !== value) ? { ...current, ...counts } : current
      ),
    [setRead]
  )

  const widgets = useWidgetLayout(api.widgets, null)
  const menu = useTabbedMenuState()
  const { place, frame, setRightSpot } = useCrmFrame<string>(section)
  const recall = useRowFilters(filterName, section, search, filters)

  return {
    api,
    section,
    search,
    /** False while the address has moved on and its row is still being read. */
    showing: loaded.section === section,
    read,
    error: pageRead.error,
    retry: pageRead.retry,
    setPage: (change: Partial<StoredPage>) =>
      setRead((current) => (current ? { ...current, page: { ...current.page, ...change } } : current)),
    /** Left out until the saved rows are read: saving then would write empty lists over them. */
    changeSections: read ? changeSections : undefined,
    /** Puts a count right straight away. */
    setCounts,
    onChanged,
    widgets,
    menu,
    place,
    frame,
    setRightSpot,
    /** The filters a row was left with. */
    recall,
  }
}

/**
 * The frame of a three-panel dashboard (Tyler, 31 Dec 2026: "We need all 3
 * panels dashboard to share the Ui so one change for one changes for all").
 * The dashboard hands over its rows, its lists and what its ⋮ holds.
 *
 * - **Left:** the shared page panel, with the Dashboards block.
 * - **Middle:** Overview's widgets, straight on the dashboard and taking the
 *   right panel's room too, or the row's one header and list (`children`).
 * - **Right:** the record open. The first row opens on arrival, and the
 *   dashboard goes back to where it was.
 *
 * `?setting=` names one row of the ⋮'s Settings: the ⋮ opens at it, and closing
 * it leaves the dashboard where it was. A dashboard takes only the names it has
 * in its search reader, so an old one opens the dashboard as usual.
 *
 * The frame stays while the row changes, so the left panel, its ⋮ and
 * anything typed there carry on across a switch. Every dashboard drawn here
 * shares one saved width for each side panel, unless it hands over `layoutKeys`.
 */
export function ThreePanelDashboard<Read extends DashboardRead, Search extends Record<string, unknown>>({
  dash,
  title,
  placeKey,
  sectionLabel,
  rows,
  current = dash.section,
  onPick,
  onRepick,
  add,
  addLabel,
  settings,
  settingsToggles,
  tabs = [],
  listTabs,
  offer,
  coverEverywhere,
  appBlocks,
  blocks,
  overview,
  listKey = "",
  recordLabel,
  notice,
  readOnly = false,
  held,
  countOverview = true,
  layoutKeys = { lists: panelLayoutKey.dashboards, overview: panelLayoutKey.dashboardsOverview },
  children,
}: {
  dash: ReturnType<typeof useDashboard<Read, Search>>
  title: string
  /** Where the dashboard remembers its row, filters and open record. */
  placeKey: string
  sectionLabel: string
  /** The Dashboards block's rows after Overview. */
  rows: readonly { key: string; label: string; count?: number | null }[]
  /** The row picked in the block, when a list belongs under another row's name. */
  current?: string
  /** Overview or a row was clicked, with the filters that row was left with. */
  onPick: (key: string, filters: Partial<Search>) => void
  /** A click on the row already showing, such as back from something that took the list's place. Left out, it does nothing. */
  onRepick?: (key: string) => void
  add: React.ReactNode
  addLabel: string
  /** The dashboard's own rows in the ⋮'s Settings tab. */
  settings?: React.ReactNode
  /** Under them, a `MenuBand` for each three or more that belong together, such as the plans a dashboard sells. */
  settingsToggles?: React.ReactNode
  /** The ⋮'s tabs between Settings and Widgets. */
  tabs?: MySettingsTab[]
  /** The main list's tabs, where more lists belong under it. `ListTabs` draws them in each list's header. */
  listTabs?: Omit<DashboardListTabs, "onReorder">
  offer: WidgetOffer
  coverEverywhere?: React.ComponentProps<typeof DashboardPagePanel>["coverEverywhere"]
  appBlocks: readonly AppBlock[]
  blocks?: (children: React.ReactNode) => React.ReactNode
  overview: (layout: WidgetLayout, onChange: (layout: WidgetLayout) => void) => React.ReactNode
  /** A second word for which list shows, when one row holds several: on a phone a new one comes to the front. */
  listKey?: string
  /** What the open record is called until its list has said: "Job". */
  recordLabel: string
  /** A line under every list's header, such as that the public page is switched off. */
  notice?: React.ReactNode
  /** Everything reads and nothing changes, such as with no signal: the left panel has no ⋮ and no +, and its rows stay as they are. */
  readOnly?: boolean
  /** For an app that holds the left page's words when their save is refused. */
  held?: HeldWords
  /** Off, the Overview row has no count, where its widgets counted beside the lists would read as records. */
  countOverview?: boolean
  /** What the panels' widths are kept under, for a dashboard that kept its own before it was drawn here. Never renamed. */
  layoutKeys?: { lists: string; overview: string }
  children: React.ReactNode
}) {
  const { section, read, widgets, menu, place, setRightSpot } = dash
  const changeSections = readOnly ? undefined : dash.changeSections
  const onOverview = section === "overview"
  // A list can draw straight on the page, and can have no record beside it: a flow's builder, with its own panels.
  const bareMiddle = onOverview || (place?.bare ?? false)
  const hasRight = !onOverview && (place?.hasRight ?? true)
  const { openAt } = menu
  const manageWidgets = React.useCallback(() => openAt("widgets"), [openAt])
  const label = place?.rightLabel || recordLabel
  const navigate = useNavigate()
  const { setting } = dash.search
  const asked =
    typeof setting === "string"
      ? {
          setting,
          onClosed: () => void navigate({ to: ".", search: ({ setting: _setting, ...rest }: Record<string, unknown>) => rest, replace: true }),
        }
      : null
  const dashboards: DashboardsBlockRows = {
    current,
    rows: [
      { key: "overview", label: "Overview", count: countOverview && widgets.layout ? widgetsShown(widgets.layout) : null, fixed: true },
      ...rows,
    ],
    hidden: read?.sections.hidden ?? [],
    order: read?.sections.order,
    onPick: (key) => onPick(key, key === "overview" ? {} : dash.recall(key)),
    onRepick,
    onHide: changeSections && ((hidden) => changeSections({ hidden } as Partial<Read["sections"]>)),
    onReorder: changeSections && ((next) => changeSections({ order: next } as Partial<Read["sections"]>)),
  }
  const arrangedTabs: DashboardListTabs | null = listTabs
    ? {
        ...listTabs,
        tabs: orderSections(
          listTabs.tabs.map((tab) => tab.key),
          read?.sections.tabs
        ).flatMap((key) => listTabs.tabs.find((tab) => tab.key === key) ?? []),
        // A dashboard can have tabs under more than one row, all kept in one
        // list, so a drag in one keeps the order of the others.
        onReorder:
          changeSections &&
          ((next) =>
            changeSections({
              tabs: [...(read?.sections.tabs ?? []).filter((key) => !next.includes(key)), ...next],
            } as Partial<Read["sections"]>)),
      }
    : null

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The left page's cover carries on behind the record on the right. */}
      <RightCoverProvider value={read?.page.coverUrl ?? null}>
        <ManageWidgetsProvider value={manageWidgets}>
          <ThreePanels
            layoutKey={hasRight ? layoutKeys.lists : layoutKeys.overview}
            place={{
              key: placeKey,
              search: dash.search,
              ids: place?.ids ?? [],
              // Until the row showing has said which records it shows.
              ready: onOverview || place !== null,
              section,
            }}
            showMiddleFor={`${section}|${listKey}|${place?.showMiddleFor ?? ""}`}
            showRightFor={place?.showRightFor}
            reopenInHeader={!onOverview}
            left={{
              label: "Menu",
              showLabel: "Show the menu",
              content: (
                <DashboardPagePanel
                  title={title}
                  menuState={menu}
                  add={add}
                  addLabel={addLabel}
                  settings={settings}
                  settingsToggles={settingsToggles}
                  tabs={[
                    ...tabs,
                    {
                      value: "widgets",
                      label: "Widgets",
                      content: (
                        <WidgetSettings
                          flat
                          offer={offer}
                          layout={widgets.layout}
                          error={widgets.error}
                          onRetry={widgets.retry}
                          onChange={widgets.change}
                        />
                      ),
                    },
                  ]}
                  coverEverywhere={coverEverywhere}
                  page={read?.page ?? null}
                  error={dash.error}
                  onRetry={dash.retry}
                  api={dash.api.page}
                  onPageChange={dash.setPage}
                  dashboards={dashboards}
                  appBlocks={appBlocks}
                  blocks={blocks}
                  readOnly={readOnly}
                  held={held}
                  asked={asked}
                />
              ),
            }}
            middle={{
              label: sectionLabel,
              bare: bareMiddle,
              content: (
                // The container its tables measure, so their columns drop out as the middle narrows.
                // A list's empty line wraps, so a phone never scrolls sideways to read it.
                <div
                  className={cn(
                    "@container flex h-full min-h-0 flex-col overflow-hidden [&_td[colspan]]:whitespace-normal",
                    !bareMiddle && "bg-card",
                    !onOverview && middleGutterClassName
                  )}
                >
                  {!dash.showing ? null : !onOverview ? (
                    <ListNoticeProvider value={notice}>
                      <ListTabsProvider value={arrangedTabs}>{children}</ListTabsProvider>
                    </ListNoticeProvider>
                  ) : widgets.layout ? (
                    overview(widgets.layout, widgets.change)
                  ) : widgets.error ? (
                    <ErrorRow message={widgets.error} onRetry={widgets.retry} />
                  ) : null}
                </div>
              ),
            }}
            right={
              !hasRight
                ? undefined
                : {
                    label,
                    showLabel: place?.rightShowLabel || `Show the ${label.toLowerCase()}`,
                    content: <div ref={setRightSpot} className="flex h-full min-h-0 flex-col" />,
                  }
            }
          />
        </ManageWidgetsProvider>
      </RightCoverProvider>
    </div>
  )
}
