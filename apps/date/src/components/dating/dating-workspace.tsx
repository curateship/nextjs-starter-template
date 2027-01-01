import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { useShowLeftPanel } from "@/components/shared/three-panels"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import {
  loadDatingPage,
  loadDatingWidgets,
  lockDatingPage,
  saveDatingHiddenSectionList,
  saveDatingPage,
  saveDatingSectionOrderList,
  saveDatingWidgetLayout,
  setDatingPageCoverPhoto,
  type DatingPageRead,
} from "@/lib/api/dating/page"
import type { SavedView } from "@/lib/api/saved-views"
import { DATING_SECTIONS_NODE, DATING_WIDGET_OFFER } from "@/lib/dating/dating-page"
import { datingErrorMessage } from "@/lib/dating/errors"
import { findLead, LEAD_TAB_WORDS, readLeadView, shownLeads, type LeadTab, type LeadView } from "@/lib/dating/leads"
import { DATING_PLACE_KEY, GOOGLE_RETURN_WORDS, type GoogleReturn } from "@/lib/dating/options"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { showErrorToast } from "@/lib/toast/error-toast"

import { AddLead } from "./add-lead"
import { AppsToggles, DatingSettingsRows } from "./apps-menu"
import { isTesting } from "./chat-app-words"
import { CHAT_APPS_TOGGLE } from "./chat-apps-toggle"
import { DatingOverview } from "./dating-overview"
import { DevicesSection, useDevices } from "./devices-section"
import { LeadsSection } from "./leads-section"
import { PictureDialog, type OpenPicture } from "./picture-dialog"
import { appRow } from "./settings-rows"
import { StoppedLines } from "./stopped-lines"
import { DatingProvider, useDating, useDatingStore, useLiveRefresh, type Dating, type DatingStore } from "./use-dating"
import { useDatingSettings } from "./use-dating-settings"
import { useMessageSearch } from "./use-message-search"
import { useOpenLead } from "./use-open-lead"
import { useSending } from "./use-sending"
import { DatingYouTab } from "./you-tab"

export type DatingSearch = LeadView & {
  /**
   * The record open on the right: a lead, by its card's id or its chat's when
   * Date never read the card, or under Phone and profile a phone, or `me` for
   * the member's own Tinder profile.
   */
  open?: string
  /** How coming back from Google Calendar's screen went; it opens the ⋮ where Google Calendar is. */
  google?: GoogleReturn
}

/** A row of the ⋮ asked for from outside it: its tab, and the row inside the view it opens. */
type Asked = { tab: "settings" | "you"; row: string; inside?: string }

/** What each row keeps between visits: its filters, never the words typed or the open record. */
const FILTERS = ["app", "group", "by", "score", "over", "real", "matches", "starred", "quiet", "chatApp", "sort", "direction"] as const satisfies readonly (keyof DatingSearch)[]

const API: DashboardApi<DatingPageRead> = {
  remember: "date-dating-page",
  load: loadDatingPage,
  // Every count here comes with the leads, which are read on their own.
  counts: async () => ({}),
  saveSections: async ({ hidden, order }) => {
    await saveDatingHiddenSectionList(hidden)
    await saveDatingSectionOrderList(order)
  },
  page: { save: saveDatingPage, lock: lockDatingPage, setCover: setDatingPageCoverPhoto, message: datingErrorMessage },
  widgets: { load: loadDatingWidgets, save: saveDatingWidgetLayout, message: datingErrorMessage },
}

const BLOCKS = [dashboardsBlock({ key: "sections", node: DATING_SECTIONS_NODE, kind: "dating-sections" })]

/** Lends the dashboard the frame's own "bring the left panel into view", which only what is inside the frame can reach. */
function LendShowLeft({ showRef }: { showRef: React.RefObject<(() => void) | null> }) {
  const showLeft = useShowLeftPanel()
  React.useEffect(() => {
    showRef.current = showLeft
  }, [showLeft, showRef])
  return null
}

/**
 * The Dating dashboard at /admin/dating, in the shell's three-panel frame
 * (`shared/three-panel/dashboard.tsx`, task "Polish/01"), keeping Tyler's rule
 * of 20 Oct 2026: "the left panel summarizes, middle is a list of all the leads
 * and its status and right shows the profile and the chatbox is below it".
 *
 * - **Left:** Overview, Leads, Dates, and Phone and profile, on the member's
 *   own page. The + adds a lead, and the ⋮ holds every Dating setting.
 * - **Middle:** Overview's widgets, or the row's list (`leads-section.tsx`,
 *   `devices-section.tsx`).
 * - **Right:** the open record.
 *
 * It reads everything again every few seconds while the phone or the AI is
 * busy, and every fifteen otherwise, and not at all while its tab is hidden.
 * It is one dashboard for every app the member has (Tyler, 23 Dec 2026, who
 * picked one dashboard over two separate ones).
 */
export function DatingWorkspace({
  initial,
  views,
  initialPage,
  search,
}: {
  initial: DatingDashboard
  views: SavedView[]
  /** The left page as the route read it, or why it could not be read. */
  initialPage: { value: DatingPageRead } | { error: string }
  search: DatingSearch
}) {
  const navigate = useNavigate({ from: "/admin/dating" })
  const store = useDatingStore(initial)
  const section: LeadTab = search.tab ?? "all"
  const loaded = React.useMemo(() => ({ section }), [section])
  const dash = useDashboard(API, { section, loaded, search, filters: FILTERS, filterName: "date-filter", seed: "value" in initialPage ? initialPage.value : null })
  const { openAt } = dash.menu
  const [picture, setPicture] = React.useState<OpenPicture | null>(null)
  // A row of the ⋮ asked for from outside it, until its tab has opened it.
  const [asked, setAsked] = React.useState<Asked | null>(null)
  // The panel comes into view first, since a narrow screen shows one panel at a time and a shut one hides its ⋮.
  const showLeft = React.useRef<(() => void) | null>(null)

  /**
   * The open record goes in the address with a history entry of its own, so
   * Back closes it rather than leaving the list. The arrow keys replace it, so
   * walking down the list is not a hundred Backs. A lead opened from a row with
   * no leads goes to Leads.
   */
  const openLead = React.useCallback(
    (id: string, replace = false) =>
      void navigate({
        search: (previous: DatingSearch) => {
          const next = { ...previous, open: id }
          if (next.tab === "overview" || next.tab === "devices") delete next.tab
          return next
        },
        replace,
      }),
    [navigate]
  )
  const openMenu = React.useCallback(
    (tab: "settings" | "you", row?: string, inside?: string) => {
      showLeft.current?.()
      setAsked(row ? { tab, row, inside } : null)
      openAt(tab)
    },
    [openAt]
  )
  // With no app named, the one the list is narrowed to, else the first set up.
  const anApp = store.data.apps.find((item) => item.app === search.app)?.app ?? store.data.apps[0]?.app ?? "chat-apps"
  const openAppSettings: Dating["openAppSettings"] = React.useCallback(
    (of = anApp, row) => (of === "chat-apps" ? openMenu("settings", CHAT_APPS_TOGGLE) : openMenu("settings", appRow(of), row)),
    [openMenu, anApp]
  )
  const openPhones = React.useCallback(() => void navigate({ search: { tab: "devices" } }), [navigate])

  // Back from Google's screen: the ⋮ opens at Settings, where Google Calendar
  // is, set while rendering so the menu is there on the first paint.
  const [googleSeen, setGoogleSeen] = React.useState<GoogleReturn | undefined>(undefined)
  if (search.google && search.google !== googleSeen) {
    setGoogleSeen(search.google)
    openAt("settings")
  }
  // Then how it went is said once, and the word leaves the address.
  const googleSaid = React.useRef<GoogleReturn | null>(null)
  React.useEffect(() => {
    if (!search.google || googleSaid.current === search.google) return
    googleSaid.current = search.google
    const back = GOOGLE_RETURN_WORDS[search.google]
    // A tick later: on a fresh page load the toaster starts listening after this effect.
    if (!back.ok) setTimeout(() => showErrorToast(back.words))
    void navigate({ search: (previous: DatingSearch) => ({ ...previous, google: undefined }), replace: true })
  }, [search.google, navigate])

  const { data, busy, reload, act, fetchIt } = store
  const dating: Dating = { data, busy, reload, act, fetchIt, openPicture: setPicture, openLead, openPhones, openMenu, openAppSettings }
  return (
    <DatingProvider value={dating}>
      <Frame
        store={store}
        dash={dash}
        search={search}
        section={section}
        views={views}
        asked={asked}
        onAskedOpened={() => setAsked(null)}
        goTo={(next) => void navigate({ search: next })}
        // Its tab goes from the address too, or adding the app again later would open on it.
        onAppDeleted={(app) => search.app === app && void navigate({ search: (previous: DatingSearch) => ({ ...previous, app: undefined }), replace: true })}
        lend={<LendShowLeft showRef={showLeft} />}
      />
      <PictureDialog picture={picture} onClose={() => setPicture(null)} />
    </DatingProvider>
  )
}

/** The frame with everything in it. Apart from what holds its state, so every part of it can read the dashboard. */
function Frame({
  store,
  dash,
  search,
  section,
  views,
  asked,
  onAskedOpened,
  goTo,
  onAppDeleted,
  lend,
}: {
  store: DatingStore
  dash: ReturnType<typeof useDashboard<DatingPageRead, DatingSearch>>
  search: DatingSearch
  section: LeadTab
  views: SavedView[]
  asked: Asked | null
  onAskedOpened: () => void
  goTo: (next: DatingSearch) => void
  onAppDeleted: (app: string) => void
  lend: React.ReactNode
}) {
  const dating = useDating()
  const { data, reload } = store
  const settings = useDatingSettings()
  const devices = useDevices()
  const onLeads = section === "all" || section === "dates"

  // An app's tab shows with two apps set up, so a link naming an app that is
  // gone, or the only one there is, is All.
  const wanted = readLeadView(search)
  const setUp = data.apps.map((item) => item.app)
  const app = wanted.app && setUp.length > 1 && setUp.includes(wanted.app) ? wanted.app : undefined
  const view: LeadView = { ...wanted, app }
  const { found, searching } = useMessageSearch(onLeads ? view.q : undefined)
  const shown = onLeads ? shownLeads(data.leads, view, new Date(), found) : []
  const lead = React.useMemo(() => (onLeads ? (findLead(data.leads, search.open) ?? null) : null), [onLeads, data.leads, search.open])
  const open = useOpenLead({ data, lead, asked: search.open, app, words: view.q, found, alsoReadRef: store.alsoReadRef })
  const sending = useSending({ dating, lead, open, shown })
  useLiveRefresh(reload, Boolean(data.apps.some((item) => item.running || item.walks.current || item.walks.waiting) || data.reads.length || open.active || data.chatApps.some(isTesting)))

  const changed = () => reload().catch(() => {})

  return (
    <ThreePanelDashboard
      dash={dash}
      title="Dating"
      placeKey={DATING_PLACE_KEY}
      sectionLabel={LEAD_TAB_WORDS[section]}
      rows={[
        { key: "all", label: LEAD_TAB_WORDS.all, count: shownLeads(data.leads, {}).length },
        { key: "dates", label: LEAD_TAB_WORDS.dates, count: shownLeads(data.leads, { tab: "dates" }).length },
        { key: "devices", label: LEAD_TAB_WORDS.devices, count: devices.length },
      ]}
      onPick={(row, filters) => goTo({ ...filters, ...(row === "all" ? {} : { tab: row as Exclude<LeadTab, "all"> }) })}
      add={<AddLead />}
      addLabel="New lead"
      settings={<DatingSettingsRows data={data} store={settings} onChanged={changed} />}
      settingsToggles={<AppsToggles data={data} store={settings} onChanged={changed} onDeleted={onAppDeleted} asked={asked?.tab === "settings" ? asked : null} onAskedOpened={onAskedOpened} />}
      tabs={[{ value: "you", label: "You", content: <DatingYouTab store={settings} row={asked?.tab === "you" ? asked.row : null} onRowOpened={onAskedOpened} /> }]}
      offer={DATING_WIDGET_OFFER}
      appBlocks={BLOCKS}
      overview={(layout, onChange) => (
        <>
          {lend}
          <StoppedLines apps={[...data.apps, ...data.chatApps]} gap={pageGutter} className="rounded-lg border" />
          <DatingOverview layout={layout} onChange={onChange} onNeedsYou={() => goTo({ group: "waiting" })} />
        </>
      )}
      recordLabel={section === "devices" ? "Phone" : "Lead"}
    >
      {lend}
      {section === "devices" ? (
        <DevicesSection frame={dash.frame} asked={search.open} />
      ) : (
        // Its own for each row, so Dates never keeps the ticks of Leads.
        <LeadsSection key={section} frame={dash.frame} views={views} view={view} shown={shown} found={found} searching={searching} asked={search.open} lead={lead} open={open} sending={sending} />
      )}
    </ThreePanelDashboard>
  )
}
