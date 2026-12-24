import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CalendarHeartIcon, HeartIcon, LayoutGridIcon, MessagesSquareIcon, type LucideIcon } from "lucide-react"

import { RightCoverProvider } from "@/components/shared/notes/page-cover"
import { useTabbedMenuState } from "@/components/shared/notes/tabbed-menu"
import { middleGutterClassName, MiddleHeading, PanelReopenButton, ThreePanels, useShowLeftPanel } from "@/components/shared/three-panels"
import { useWidgetLayout, type WidgetStore } from "@/components/shared/widgets/use-widget-layout"
import { ManageWidgetsProvider, WidgetSettings } from "@/components/shared/widgets/widget-menus"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { widgetsShown } from "@/lib/admin-dashboard/overview-widgets"
import {
  bringDraftBack,
  clearDeadMatchesNow,
  deleteMatchFact,
  dismissAiDraft,
  markManyMovedToText,
  markMovedToText,
  markNotOver,
  redraftWithTone,
  restoreMatchFact,
  saveDateOutcome,
  saveDatePlan,
  saveMatchFact,
  saveMatchNote,
  setAiDraftsHere,
  showThreeDrafts,
  tidyMyReply,
  writeBriefAgain,
} from "@/lib/api/dating/chats"
import { deleteDatingApp, loadAppCounts, pauseDatingApp, pauseEverything } from "@/lib/api/dating/apps"
import {
  answerAiQuestion,
  answerSame,
  letAiDraftAgain,
  likeFromSecondLook,
  loadDatingDashboard,
  loadDatingMatch,
  loadDatingProfile,
  markDatingMatchSeen,
  readCardAgain,
  readCardInFront,
  readMatchesNow,
  readMyProfile,
  refreshConversation,
  reportScam,
  reviewMyProfile,
  sendFromPhone,
  separateThem,
  startSwiping,
  stopSwiping,
  swipeCard,
  unmatchOnPhone,
  type DatingDashboard,
  type MatchDetail,
  type ProfileDetail,
} from "@/lib/api/dating/dashboard"
import { putOffLead, sendDraftsNow, setLeadStar, setWrongCall } from "@/lib/api/dating/leads"
import { applyProfileSuggestion, startFirstPhotoTest, stopFirstPhotoTest, undoProfileApply } from "@/lib/api/dating/own-profile"
import {
  loadDatingPage,
  loadDatingWidgets,
  saveDatingHiddenSectionList,
  saveDatingSectionOrderList,
  saveDatingWidgetLayout,
  type DatingPageRead,
} from "@/lib/api/dating/page"
import { addSampleData, resume } from "@/lib/api/dating/phone"
import type { SavedView } from "@/lib/api/saved-views"
import { DATING_WIDGET_OFFER, type DatingSections } from "@/lib/dating/dating-page"
import { datingErrorMessage } from "@/lib/dating/errors"
import { changeKey } from "@/lib/dating/own-profile"
import {
  findLead,
  halfToSwipe,
  LEAD_TAB_WORDS,
  leadCard,
  leadHalves,
  readLeadView,
  shownLeads,
  type LeadGroup,
  type LeadListItem,
  type LeadTab,
  type LeadView,
} from "@/lib/dating/leads"
import {
  DATING_APP_WORDS,
  DATING_PANEL_LAYOUT_KEY,
  DATING_PLACE_KEY,
  DATING_TWO_PANEL_LAYOUT_KEY,
  GOOGLE_RETURN_WORDS,
  MATCHED_SOURCES,
  type DatingApp,
  type GoogleReturn,
  type PauseOf,
} from "@/lib/dating/options"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import type { StoredPage } from "@/lib/notes/page-body"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { AddAppDialog, AppTabs, AppTabsRow } from "./apps"
import type { DatingBlocks } from "./dating-blocks"
import type { DatingMenuActions } from "./dating-menu"
import { DatingOverview } from "./dating-overview"
import { DatingPagePanel } from "./dating-page-panel"
import { DatePlanDialog, type DatePlanTarget } from "./date-plan-dialog"
import { LeadList, type LeadRowAction } from "./lead-list"
import { LeadPanel, type LeadActions } from "./lead-panel"
import { MyProfilePanel } from "./my-profile-panel"
import { appsToAdd, phoneOf } from "./phone-apps"
import { PhonePanel } from "./phone-panel"
import { PictureDialog, type OpenPicture } from "./picture-dialog"
import { StoppedLines } from "./stopped-lines"
import { MoveToTextDialog, NoAboutMeDialog, PauseDialog, SendDraftsDialog } from "./swiping-dialogs"
import { useVisiblePolling } from "./use-visible-polling"

export type DatingSearch = LeadView & {
  /**
   * What the right panel shows: a lead, by its card's id or its chat's when
   * Date never read the card, or `phone` or `me` for the phones and the
   * member's own Tinder profile.
   */
  open?: string
  /** How coming back from Google Calendar's screen went; it opens the ⋮ where Google Calendar is. */
  google?: GoogleReturn
}

/** The right panel's two views that are not a lead, opened from the left panel's ⋮. */
const PANEL_VIEWS = ["phone", "me"] as const

/** While the phone or the AI is working, the dashboard looks again this often. */
const BUSY_EVERY_MS = 4_000
/** Otherwise, this often. */
const QUIET_EVERY_MS = 15_000
/** A lead read as the pointer headed for it is kept this long (part 7). */
const PREFETCH_FRESH_MS = 30_000

const SECTION_ICONS: Record<LeadTab, LucideIcon> = {
  overview: LayoutGridIcon,
  all: HeartIcon,
  matches: MessagesSquareIcon,
  dates: CalendarHeartIcon,
}

/** Where Overview's layout is read and saved: on the member's page row. */
const DATING_WIDGET_STORE: WidgetStore = {
  load: loadDatingWidgets,
  save: saveDatingWidgetLayout,
  message: datingErrorMessage,
}

type Loaded<T> = { id: string; value: T } | { id: string; error: string }
type Settled<T> = { value: T } | { error: string }

/** Lends the dashboard the frame's own "bring the left panel into view", which only what is inside the frame can reach. */
function LendShowLeft({ showRef }: { showRef: React.RefObject<(() => void) | null> }) {
  const showLeft = useShowLeftPanel()
  React.useEffect(() => {
    showRef.current = showLeft
  }, [showLeft, showRef])
  return null
}

/**
 * The Dating dashboard at /admin/dating, in the Admin 3 panel design (task
 * "features/07-three-panel-design", Tyler, 18 Nov 2026: "Revamp the dating
 * dashboard to the new 3 panel design patters"), keeping Tyler's rule of
 * 20 Oct 2026: "the left panel summarizes, middle is a list of all the leads
 * and its status and right shows the profile and the chatbox is below it".
 *
 * - **Left:** the member's page of "/" blocks under its cover
 *   (`dating-page-panel.tsx`). Its fixed Dashboards block picks the section:
 *   Overview, Leads, Matches or Dates. Its ⋮ holds every Dating setting.
 * - **Middle:** Overview's widgets, straight on the page with no right panel,
 *   or the section's list with its one header: All, then a tab per app.
 * - **Right:** the open lead, the phones or My Tinder profile. It always has
 *   something: on arrival the dashboard goes back to where it was, or opens
 *   the first lead ("RIght panel always has something").
 *
 * It reads everything again every few seconds while the phone or the AI is
 * busy, and every fifteen otherwise, and not at all while its tab is hidden.
 * The up and down arrows move through the list as shown, and L or P likes or
 * passes the open lead while it is not swiped yet.
 *
 * It is one dashboard for every app the member has (task
 * "features/09-one-dashboard-for-all-apps", Tyler, 23 Dec 2026, who asked for
 * "a clear direction" and picked one dashboard over two separate ones). An
 * app's tab only narrows the list: the left page, Overview and every count on
 * the left stay everybody's.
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
  const setView = useListSearchNavigate()
  const [data, setData] = React.useState(initial)
  const [profile, setProfile] = React.useState<Loaded<ProfileDetail> | null>(null)
  const [match, setMatch] = React.useState<Loaded<MatchDetail> | null>(null)
  const [busy, setBusy] = React.useState<string | null>(null)
  const [picture, setPicture] = React.useState<OpenPicture | null>(null)
  const [planning, setPlanning] = React.useState<DatePlanTarget | null>(null)
  const [clearing, setClearing] = React.useState<LeadListItem[] | null>(null)
  const [unmatching, setUnmatching] = React.useState<LeadListItem | null>(null)
  const [adding, setAdding] = React.useState(false)
  const [sending, setSending] = React.useState<LeadListItem[] | null>(null)
  const [moving, setMoving] = React.useState<{ ticked: LeadListItem[]; onMoved: () => void } | null>(null)
  const [pausing, setPausing] = React.useState<PauseOf | null>(null)
  // The app Start swiping was clicked for with an empty About me.
  const [starting, setStarting] = React.useState<DatingApp | null>(null)
  // The lead Send went on to, whose reply box takes the cursor.
  const [sentOnTo, setSentOnTo] = React.useState<string | null>(null)
  // How often what is already open on the right was asked for again, from its row or the ⋮, so a narrow
  // screen switches to it. Gone once something else opens, or a lead opened quietly on arrival would jump there too.
  const [askedAgain, setAskedAgain] = React.useState<{ id: string; times: number } | null>(null)
  if (askedAgain && askedAgain.id !== search.open) setAskedAgain(null)
  const askAgain = (id: string) => setAskedAgain((now) => ({ id, times: (now?.id === id ? now.times : 0) + 1 }))
  const [deleting, setDeleting] = React.useState<{ app: DatingApp; leads: number; chats: number } | null>(null)
  // The app whose Rules the ⋮ shows: the one asked for last, else the tab's.
  const [rulesPick, setRulesPick] = React.useState<DatingApp | undefined>(undefined)
  const failing = React.useRef(false)
  const seen = React.useRef<string | null>(null)
  const leftMenu = useTabbedMenuState()
  const { openAt: openLeftMenuAt } = leftMenu
  // From a button outside the left panel: the panel comes into view first, since a narrow screen shows one panel at a time and a shut one hides its ⋮.
  const showLeft = React.useRef<(() => void) | null>(null)
  const showLeftMenuAt = (tab: string) => {
    showLeft.current?.()
    openLeftMenuAt(tab)
  }
  const manageWidgets = React.useCallback(() => openLeftMenuAt("widgets"), [openLeftMenuAt])

  // An app's tab shows with two apps set up, so a link naming an app that is
  // gone, or the only one there is, is All.
  const asked = readLeadView(search)
  const setUp = data.apps.map((item) => item.app)
  const app = asked.app && setUp.length > 1 && setUp.includes(asked.app) ? asked.app : undefined
  const view: LeadView = { ...asked, app }
  const rulesApp = [rulesPick, app, setUp[0]].find((item) => item && setUp.includes(item))
  const section: LeadTab = view.tab ?? "all"
  const overview = section === "overview"
  const shown = shownLeads(data.leads, view)
  // The rows as the list shows them, folded headings left out, and for which section and app.
  const scope = `${section}|${app ?? ""}`
  const [rows, setRows] = React.useState<{ scope: string; ids: string[] } | null>(null)
  const reportRows = (ids: string[]) => setRows({ scope, ids })
  const rowIds = rows?.scope === scope ? rows.ids : null

  // A link to My Tinder profile without Tinder set up opens the first lead instead (below).
  const panelView = PANEL_VIEWS.find((item) => item === search.open && !(item === "me" && !setUp.includes("tinder"))) ?? null
  const openLeadId = panelView ? undefined : search.open
  const lead = React.useMemo(() => findLead(data.leads, openLeadId) ?? null, [data.leads, openLeadId])
  // Whose chat shows, for a person with one on two apps. It is picked as the
  // lead opens (the chat a link names, the tab's app's, or the one that moved
  // last) and then stays: a message on the other app must not swap the chat
  // being typed in.
  const [chatPick, setChatPick] = React.useState<{ leadId: string; app: DatingApp } | null>(null)
  if (lead && chatPick?.leadId !== lead.id) {
    const chats = lead.halves.filter((half) => half.matchId)
    const named = chats.find((half) => half.matchId === search.open) ?? chats.find((half) => half.app === app)
    setChatPick({ leadId: lead.id, app: named?.app ?? lead.app })
  }
  const pickedApp = chatPick?.app
  const openChat = React.useMemo(() => {
    const chats = lead ? leadHalves(lead).filter((half) => half.matchId) : []
    return chats.find((half) => half.app === pickedApp) ?? chats[0]
  }, [lead, pickedApp])
  const openProfileId = React.useMemo(() => (lead ? leadCard(lead) : null), [lead])
  const openMatchId = openChat?.matchId ?? null

  // Leads read as the pointer headed for them (part 7), so opening one draws
  // at once. Each read is kept for half a minute, then dropped.
  const [warm, setWarm] = React.useState<Record<string, Settled<ProfileDetail | MatchDetail>>>({})
  const asking = React.useRef(new Set<string>())
  const warmTimers = React.useRef(new Set<ReturnType<typeof setTimeout>>())
  React.useEffect(() => {
    const timers = warmTimers.current
    return () => timers.forEach((timer) => clearTimeout(timer))
  }, [])
  const prefetch = (leadId: string) => {
    const target = data.leads.find((item) => item.id === leadId)
    if (!target) return
    const reads: [string, () => Promise<ProfileDetail | MatchDetail>][] = []
    const cardId = leadCard(target)
    if (cardId) reads.push([`card:${cardId}`, () => loadDatingProfile(cardId)])
    if (target.matchId) reads.push([`chat:${target.matchId}`, () => loadDatingMatch(target.matchId as string)])
    for (const [key, read] of reads) {
      // One read per lead at a time, and none while the last is still kept.
      if (asking.current.has(key) || key in warm) continue
      asking.current.add(key)
      void settle(read())
        .then((result) => {
          setWarm((current) => ({ ...current, [key]: result }))
          const timer = setTimeout(() => {
            warmTimers.current.delete(timer)
            setWarm((current) => {
              const next = { ...current }
              delete next[key]
              return next
            })
          }, PREFETCH_FRESH_MS)
          warmTimers.current.add(timer)
        })
        .finally(() => asking.current.delete(key))
    }
  }

  const reload = React.useCallback(async () => {
    const [next, card, chat] = await Promise.all([
      loadDatingDashboard(),
      openProfileId ? settle(loadDatingProfile(openProfileId)) : null,
      openMatchId ? settle(loadDatingMatch(openMatchId)) : null,
    ])
    setData(next)
    if (openProfileId && card) setProfile({ id: openProfileId, ...card })
    if (openMatchId && chat) setMatch({ id: openMatchId, ...chat })
  }, [openProfileId, openMatchId])

  const cardRead = openProfileId ? (profile?.id === openProfileId ? profile : (warm[`card:${openProfileId}`] as Settled<ProfileDetail> | undefined) ?? null) : null
  const chatRead = openMatchId ? (match?.id === openMatchId ? match : (warm[`chat:${openMatchId}`] as Settled<MatchDetail> | undefined) ?? null) : null
  const profileValue = cardRead && "value" in cardRead ? cardRead.value : null
  const matchValue = chatRead && "value" in chatRead ? chatRead.value : null
  const detailError = (cardRead && "error" in cardRead ? cardRead.error : null) ?? (chatRead && "error" in chatRead ? chatRead.error : null)
  const loading = Boolean(lead && ((openProfileId && !cardRead) || (openMatchId && !chatRead)))

  const active = Boolean(
    data.apps.some((item) => item.running || item.walks.current || item.walks.waiting) ||
      profileValue?.aiBusy ||
      profileValue?.pendingSwipe ||
      matchValue?.aiBusy ||
      matchValue?.pending.length ||
      matchValue?.messages.some((message) => message.status === "sending")
  )
  const every = active ? BUSY_EVERY_MS : QUIET_EVERY_MS

  useVisiblePolling(
    React.useCallback(
      (live) =>
        reload().then(
          () => {
            failing.current = false
          },
          (error: unknown) => {
            // Said once, not every few seconds while the server is away.
            if (live() && !failing.current) showErrorToast(datingErrorMessage(error))
            failing.current = true
          }
        ),
      [reload]
    ),
    every
  )

  // Opening a chat reads it: its unread count goes back to none.
  React.useEffect(() => {
    if (!matchValue || seen.current === matchValue.id || matchValue.sample) return
    seen.current = matchValue.id
    if (matchValue.messages.length) void markDatingMatchSeen(matchValue.id).catch(() => {})
  }, [matchValue])

  async function act(key: string, work: () => Promise<unknown>): Promise<boolean> {
    setBusy(key)
    dismissErrorToast()
    try {
      await work()
      await reload().catch(() => {})
      return true
    } catch (error) {
      showErrorToast(datingErrorMessage(error))
      return false
    } finally {
      setBusy(null)
    }
  }

  /** A call whose answer the caller needs, with the same busy mark and error toast as `act`. */
  async function fetchIt<T>(key: string, work: () => Promise<T>): Promise<T | null> {
    setBusy(key)
    dismissErrorToast()
    try {
      return await work()
    } catch (error) {
      showErrorToast(datingErrorMessage(error))
      return null
    } finally {
      setBusy(null)
    }
  }

  /**
   * The open lead goes in the address with a history entry of its own, so
   * Back closes it rather than leaving the list. The arrow keys replace it,
   * so walking down the list is not a hundred Backs. Opened from Overview,
   * which has no right panel, it goes to Leads.
   */
  const openLead = React.useCallback(
    (id: string | undefined, replace = false) =>
      void navigate({
        search: (previous: DatingSearch) => {
          const next = { ...previous }
          if (next.tab === "overview") delete next.tab
          if (id) next.open = id
          else delete next.open
          return next
        },
        replace,
      }),
    [navigate]
  )

  /** A Dashboards row: the section's list keeps its filters, and a new section opens its first row. */
  const pickSection = (next: LeadTab) =>
    void navigate({
      search: (previous: DatingSearch) => {
        const moved: DatingSearch = { ...previous }
        delete moved.open
        if (next === "all") delete moved.tab
        else moved.tab = next
        return moved
      },
    })

  /**
   * An app's tab: narrows the list in place.
   * The open lead stays open while the app has it too; otherwise the first
   * row opens, as it does for a section.
   */
  const pickApp = (next: DatingApp | undefined) =>
    void navigate({
      search: (previous: DatingSearch) => {
        const moved: DatingSearch = { ...previous }
        if (next) moved.app = next
        else delete moved.app
        const kept = panelView || (lead && shownLeads(data.leads, readLeadView(moved)).some((item) => item.id === lead.id))
        if (!kept) delete moved.open
        return moved
      },
    })

  /** A Leads block row: narrows the list in place, or opens Leads narrowed from Overview; again lets go. */
  const pickGroup = (group: LeadGroup) => {
    if (overview) {
      void navigate({ search: (previous: DatingSearch) => ({ ...previous, tab: undefined, open: undefined, group }) })
      return
    }
    setView({ group: group === view.group ? undefined : group })
  }

  // Back from Google's screen: the ⋮ opens at General, where Google Calendar
  // is, set while rendering so the menu is there on the first paint.
  const [googleSeen, setGoogleSeen] = React.useState<GoogleReturn | undefined>(undefined)
  if (search.google && search.google !== googleSeen) {
    setGoogleSeen(search.google)
    openLeftMenuAt("general")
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

  // A link naming the chat opens its lead under the lead's own id, so the place
  // kept for next time names a row of the list.
  const leadId = lead?.id
  React.useEffect(() => {
    if (leadId && search.open && leadId !== search.open) openLead(leadId, true)
  }, [leadId, search.open, openLead])

  // A link to a lead that is gone, or to My Tinder profile without Tinder,
  // gives way to the first row, so the right panel always has something
  // ("RIght panel always has something"). It waits for the list to report its
  // rows, which is also when the dashboard has gone back to its own place.
  // Only a list with no rows keeps the address, and shows the empty panel.
  const firstRow = rowIds?.[0]
  const openGone = Boolean(search.open && !panelView && !lead)
  React.useEffect(() => {
    if (openGone && firstRow) openLead(firstRow, true)
  }, [openGone, firstRow, openLead])

  // A sample's phone and AI buttons ask the server nothing: its foot and its
  // reply box say why in a grey line, in place of a red error on every click.
  const onSample = Boolean(lead?.sample)

  const swipe = (decision: "like" | "pass") => {
    if (!profileValue || onSample) return
    void act("swipe", () => swipeCard(profileValue.id, decision))
  }

  // On an app with no phone paired, a button that needs one opens the Phone panel, where Pair a phone is.
  const needsPhone = (which: DatingApp, work: () => void) => {
    const on = data.apps.find((item) => item.app === which)
    if (on && phoneOf(data, on)) work()
    else openLead("phone")
  }
  const swipeable = Boolean(
    lead && profileValue && halfToSwipe(lead)?.profileId === profileValue.id && profileValue.swipe === "none" && !profileValue.pendingSwipe && !MATCHED_SOURCES.includes(profileValue.source)
  )
  // The open card can still be liked on Second Look, until that like is on its way.
  const secondLook = Boolean(
    lead && profileValue && !profileValue.pendingSwipe && leadHalves(lead).some((half) => half.secondLook && half.profileId === profileValue.id)
  )
  // L and P are for a card on its own. Beside a chat, a key meant for the
  // chat must not like the same person on the other app.
  const canSwipe = swipeable && !openMatchId && busy !== "swipe"

  // The newest of each, so the one listener below never goes stale. The
  // arrows walk the rows as the list shows them.
  const order = rowIds ?? shown.map((item) => item.id)
  const openId = lead?.id ?? search.open
  const pictureOpen = picture !== null
  const keys = React.useRef({ order, open: openId, canSwipe, swipe, openLead, overview, pictureOpen })
  React.useEffect(() => {
    keys.current = { order, open: openId, canSwipe, swipe, openLead, overview, pictureOpen }
  })
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || typing(event.target)) return
      const { order: list, open, canSwipe: swipeable, swipe: doSwipe, openLead: go, overview: onOverview, pictureOpen: onPicture } = keys.current
      // The left and right keys, and the rest, are the full size photo's while it is open.
      if (onOverview || onPicture) return
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (!list.length) return
        const at = list.indexOf(open ?? "")
        const next = event.key === "ArrowDown" ? Math.min(at + 1, list.length - 1) : Math.max(at - 1, 0)
        const target = list[at < 0 ? 0 : next]
        if (!target || target === open) return
        event.preventDefault()
        go(target, true)
        showRow(target, list[0] === target)
      } else if ((event.key === "l" || event.key === "p") && swipeable) {
        event.preventDefault()
        doSwipe(event.key === "l" ? "like" : "pass")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // The left page, and the Dashboards block's hidden rows and order, each change saved in turn.
  // The page comes with the route, so it is drawn on the first paint; it is
  // read again from here after a read that failed.
  const [pageRead, setPageRead] = React.useState<DatingPageRead | null>("value" in initialPage ? initialPage.value : null)
  const [pageError, setPageError] = React.useState<string | null>("error" in initialPage ? initialPage.error : null)
  const readPage = () => {
    setPageError(null)
    loadDatingPage().then(setPageRead, (error: unknown) => setPageError(datingErrorMessage(error)))
  }
  const page = pageRead?.page ?? null
  const setPage = (next: StoredPage) => setPageRead((current) => (current ? { ...current, page: next } : current))
  const storedSections = React.useRef<DatingSections | null>(pageRead?.sections ?? null)
  React.useEffect(() => {
    if (pageRead && !storedSections.current) storedSections.current = pageRead.sections
  }, [pageRead])
  const sectionsQueue = React.useRef<Promise<void>>(Promise.resolve())
  const saveSections = (change: Partial<DatingSections>, save: () => Promise<Partial<DatingSections>>) => {
    setPageRead((current) => (current ? { ...current, sections: { ...current.sections, ...change } } : current))
    sectionsQueue.current = sectionsQueue.current.then(async () => {
      try {
        const stored = await save()
        if (storedSections.current) storedSections.current = { ...storedSections.current, ...stored }
      } catch (error) {
        const kept = storedSections.current
        if (kept) setPageRead((current) => (current ? { ...current, sections: kept } : current))
        showErrorToast(datingErrorMessage(error))
      }
    })
  }

  const widgets = useWidgetLayout(DATING_WIDGET_STORE, null)

  const pause = (what: PauseOf, paused: boolean, until = "") =>
    act(`pause:${what}`, () => (what === "everything" ? pauseEverything(paused, until) : pauseDatingApp(what, paused, until)))

  const blocks: DatingBlocks = {
    data,
    section,
    onPickSection: pickSection,
    widgetCount: widgets.layout ? widgetsShown(widgets.layout) : null,
    sectionCounts: {
      all: shownLeads(data.leads, {}).length,
      matches: shownLeads(data.leads, { tab: "matches" }).length,
      dates: shownLeads(data.leads, { tab: "dates" }).length,
    },
    sections: pageRead?.sections ?? null,
    onHiddenSectionsChange: (hidden) => saveSections({ hidden }, async () => ({ hidden: await saveDatingHiddenSectionList(hidden) })),
    onSectionOrderChange: (sectionOrder) =>
      saveSections({ order: sectionOrder as DatingSections["order"] }, async () => ({ order: await saveDatingSectionOrderList(sectionOrder) })),
    group: view.group,
    onGroup: pickGroup,
  }

  const menuActions: DatingMenuActions = {
    onOpen: (id) => (panelView === id && !overview ? askAgain(id) : openLead(id)),
    onAddApp: () => setAdding(true),
    onDeleteApp: (which) =>
      void fetchIt("counts", () => loadAppCounts(which)).then((counts) => {
        if (counts) setDeleting({ app: which, ...counts })
      }),
    onPause: (what, paused) => (paused ? setPausing(what) : void pause(what, false)),
    busy,
  }

  const openRules = (which?: DatingApp) => {
    setRulesPick(which)
    showLeftMenuAt("rules")
  }
  const rulesOf = (which: DatingApp | undefined) => data.apps.find((item) => item.app === which)?.rules

  const resumeApp = (which: DatingApp) => void act(`resume:${which}`, () => resume(which))
  const startLoop = (which: DatingApp) => void act("loop", () => startSwiping(which))
  // Part 17 of "features/10": nothing swipes with Looking for empty, so the
  // click opens the ⋮ at You, where it is typed. An empty About me only warns.
  const start = (which: DatingApp) =>
    needsPhone(which, () => {
      if (!data.filledIn.lookingFor) showLeftMenuAt("you")
      else if (!data.filledIn.aboutMe) setStarting(which)
      else startLoop(which)
    })

  /**
   * Send, then the next lead under Waiting on you, as the list has them (part
   * 11 of "features/10"): the one after this lead, or the first when this was
   * the last. The next one is worked out before the send takes this lead out
   * of the heading, and left alone when another lead was opened meanwhile. A
   * sample sends nothing and moves on, down the list only, since it goes on
   * waiting. With none left the lead stays open. A Second Look card has
   * nobody to write to, so Send goes past it.
   */
  const send = async (text: string): Promise<boolean> => {
    if (!lead || !matchValue) return false
    const waiting = shown.filter((item) => item.waiting !== null && item.waiting !== "second-look" && item.status !== "over")
    const at = waiting.findIndex((item) => item.id === lead.id)
    const next = at < 0 ? undefined : (waiting[at + 1] ?? (onSample ? undefined : waiting.find((item) => item.id !== lead.id)))
    const from = lead.id
    if (!onSample && !(await act("send", () => sendFromPhone(matchValue.id, text)))) return false
    if (next && keys.current.open === from) {
      setSentOnTo(next.id)
      openLead(next.id, true)
    }
    return !onSample
  }

  // On a sample, each button that would reach a phone or the AI does nothing
  // (`onSample`). A confirm that already says "This is a sample" just closes;
  // Send and Answer keep what was typed.
  const actions: LeadActions = {
    swipe,
    likeFromSecondLook: () => profileValue && !onSample && void act(`second-look:${profileValue.id}`, () => likeFromSecondLook(profileValue.id)),
    readCardAgain: () => void act("read-again", () => readCardAgain(profileValue?.id ?? "")),
    refresh: () => !onSample && void act("refresh", () => refreshConversation(matchValue?.id ?? "")),
    unmatch: async () => onSample || act("unmatch", () => unmatchOnPhone(matchValue?.id ?? "")),
    movedToText: (moved) => void act("moved", () => markMovedToText(matchValue?.id ?? "", moved)),
    notOver: () => void act("not-over", () => markNotOver(matchValue?.id ?? "")),
    send,
    showThree: async () => !onSample && act("three", () => showThreeDrafts(matchValue?.id ?? "")),
    tone: async (tone, draft) => !onSample && act(`tone:${tone}`, () => redraftWithTone(matchValue?.id ?? "", tone, draft)),
    dismissDraft: () => act("dismiss", () => dismissAiDraft(matchValue?.id ?? "")),
    undoDraft: () => void act("undo-draft", () => bringDraftBack(matchValue?.id ?? "")),
    tidy: async (text) => (onSample ? null : ((await fetchIt("tidy", () => tidyMyReply(matchValue?.id ?? "", text)))?.text ?? null)),
    saveFact: (matchId, factId, text) => act("fact", () => saveMatchFact(matchId, factId, text)),
    deleteFact: (matchId, factId) => act("fact", () => deleteMatchFact(matchId, factId)),
    restoreFact: (matchId, factId) => act("fact", () => restoreMatchFact(matchId, factId)),
    setAiDrafts: (on) => void act("ai-drafts", () => setAiDraftsHere(matchValue?.id ?? "", on)),
    saveNote: async (note) => {
      try {
        await saveMatchNote(matchValue?.id ?? "", note)
        return true
      } catch (error) {
        showErrorToast(datingErrorMessage(error))
        return false
      }
    },
    planDate: () =>
      matchValue &&
      setPlanning({
        matchId: matchValue.id,
        theirName: matchValue.theirName,
        dateAt: matchValue.dateAt,
        datePlace: matchValue.datePlace,
        sample: matchValue.sample,
        calendarConnected: data.calendarConnected,
        inGoogleCalendar: matchValue.inGoogleCalendar,
        usualPlaces: data.usualPlaces,
      }),
    outcome: (outcome) =>
      void fetchIt(`outcome:${outcome}`, () => saveDateOutcome(matchValue?.id ?? "", outcome)).then(async (saved) => {
        if (!saved) return
        if (saved.googleWords) showErrorToast(saved.googleWords)
        await reload().catch(() => {})
      }),
    writeBriefAgain: () => !onSample && void act("brief", () => writeBriefAgain(matchValue?.id ?? "")),
    star: (on) => lead && void act("star", () => setLeadStar(recordsOf(lead), on)),
    later: (off) => lead && void act("later", () => putOffLead(recordsOf(lead), off)),
    wrongCall: (wrong) => !onSample && void act("wrong-call", () => setWrongCall(profileValue?.id ?? "", wrong)),
    answer: async (answer) => !onSample && act("answer", () => answerAiQuestion(matchValue?.id ?? "", answer)),
    letDraft: () => void act("let-draft", () => letAiDraftAgain(matchValue?.id ?? "")),
    openPicture: setPicture,
    report: async () => onSample || act("report", () => reportScam(matchValue?.id ?? "")),
    openRules: () => openRules(matchValue?.app),
    answerSame: (same) => void act(same ? "same" : "not-same", () => answerSame(profileValue?.id ?? "", same)),
    separate: () => void act("separate", () => separateThem(profileValue?.id ?? "")),
  }

  // A row's right-click (part 9), for its chat. Later is for the whole lead, a card on its own too.
  const rowAction = (action: LeadRowAction, target: LeadListItem) => {
    if (action === "later" || action === "bring-back") return void act("later", () => putOffLead(recordsOf(target), action === "later"))
    const matchId = target.matchId
    if (!matchId) return
    if (action === "unmatch") setUnmatching(target)
    else if (action === "read-chat") void act("refresh", () => refreshConversation(matchId))
    else void act("moved", () => markMovedToText(matchId, action === "moved"))
  }

  const sectionLabel = LEAD_TAB_WORDS[section]
  const rightLabel = panelView === "phone" ? "Phone" : panelView === "me" ? "My Tinder profile" : "Lead"
  const rightShowLabel = panelView === "phone" ? "Show the phone" : panelView === "me" ? "Show my Tinder profile" : "Show the lead"
  let middle: React.ReactNode
  if (overview) {
    middle = widgets.layout ? (
      <>
        <StoppedLines data={data} apps={data.apps} busy={busy} gap={pageGutter} className="shrink-0 rounded-lg border" onResume={resumeApp} onOpenPicture={setPicture} />
        <DatingOverview
          data={data}
          layout={widgets.layout}
          busy={busy}
          onChange={widgets.change}
          onReadCard={(which) => needsPhone(which, () => void act("read-card", () => readCardInFront(which)))}
          onReadChats={(which) => needsPhone(which, () => void act("read-matches", () => readMatchesNow(which)))}
          onChangeRules={openRules}
        />
      </>
    ) : widgets.error ? (
      <ErrorRow message={widgets.error} onRetry={widgets.retry} />
    ) : null
  } else {
    middle = (
      <LeadList
        // A section's own list, so it reports its rows the moment it shows.
        key={section}
        data={data}
        leads={shown}
        view={view}
        views={views}
        openId={lead?.id ?? search.open}
        busy={busy}
        heading={
          // All and a tab per app once there are two; until then, the section's icon and name.
          <AppTabs data={data} view={view} onPick={pickApp} fallback={<MiddleHeading icon={SECTION_ICONS[section]} label={sectionLabel} />} />
        }
        headingRow={<AppTabsRow data={data} view={view} onPick={pickApp} />}
        headingEnd={<PanelReopenButton side="right" label={rightShowLabel} />}
        onView={setView}
        onOpen={(id) => (id === search.open ? askAgain(id) : openLead(id))}
        onRows={reportRows}
        onPrefetch={prefetch}
        onResume={resumeApp}
        onOpenPicture={setPicture}
        onMovedToText={(ticked, onMoved) => setMoving({ ticked, onMoved })}
        onClearDead={(ticked) => setClearing(ticked)}
        onSendDrafts={(ticked) => setSending(ticked)}
        onRowAction={rowAction}
        onStart={start}
        onStop={(which) => void act("loop", () => stopSwiping(which))}
        onAddApp={() => setAdding(true)}
        onPairPhone={() => openLead("phone")}
        onAddSamples={() => void act("samples", addSampleData)}
      />
    )
  }

  const deletingName = deleting ? DATING_APP_WORDS[deleting.app].name : ""
  // Its phone goes with it, unless another app still runs there.
  const deletingPhone = data.apps.find((item) => item.app === deleting?.app)?.phoneId
  const freed = deletingPhone && !data.apps.some((item) => item.app !== deleting?.app && item.phoneId === deletingPhone) ? data.phones.find((phone) => phone.id === deletingPhone && phone.paired) : undefined

  return (
    // The left page's cover carries on behind the right panel.
    <RightCoverProvider value={page?.coverUrl ?? null}>
      <ManageWidgetsProvider value={manageWidgets}>
        <ThreePanels
          // Overview is two panels, with a layout of its own.
          layoutKey={overview ? DATING_TWO_PANEL_LAYOUT_KEY : DATING_PANEL_LAYOUT_KEY}
          // The phone and My Tinder profile go last, so the first lead still opens first, and coming back to either reopens it.
          place={{
            key: DATING_PLACE_KEY,
            search,
            ids: overview ? [] : [...order, ...PANEL_VIEWS],
            ready: overview || rowIds !== null,
            section: scope,
          }}
          showMiddleFor={`${scope}|${view.group ?? ""}`}
          showRightFor={overview ? undefined : askedAgain ? `${askedAgain.id}:${askedAgain.times}` : search.open}
          reopenInHeader={!overview}
          left={{
            label: "Page",
            showLabel: "Show the page",
            content: (
              <DatingPagePanel
                data={data}
                page={page}
                error={pageError}
                onRetry={readPage}
                blocks={blocks}
                menuActions={menuActions}
                onPageChange={setPage}
                menu={leftMenu}
                widgetsTab={
                  <WidgetSettings
                    offer={DATING_WIDGET_OFFER}
                    layout={widgets.layout}
                    error={widgets.error}
                    onRetry={widgets.retry}
                    onChange={widgets.change}
                  />
                }
                rulesApp={rulesApp}
                onRulesApp={setRulesPick}
              />
            ),
          }}
          middle={{
            label: sectionLabel,
            bare: overview,
            content: (
              // The container its table measures, so its columns drop out as the middle narrows.
              <div className={cn("@container flex h-full min-h-0 flex-col overflow-hidden", !overview && cn("bg-card", middleGutterClassName))}>{middle}</div>
            ),
          }}
          right={
            overview
              ? undefined
              : {
                  label: rightLabel,
                  showLabel: rightShowLabel,
                  content:
                    panelView === "phone" ? (
                      <PhonePanel data={data} onChanged={() => void reload().catch(() => {})} onAddApp={() => setAdding(true)} />
                    ) : panelView === "me" ? (
                      <MyProfilePanel
                        own={data.own}
                        busy={busy}
                        onOpenPicture={setPicture}
                        onReadAgain={() => void act("read-own", readMyProfile)}
                        onReviewAgain={() => void act("review", reviewMyProfile)}
                        onApply={(what) => void act(`apply:${changeKey(what)}`, () => applyProfileSuggestion(what))}
                        onUndo={() => void act("undo", undoProfileApply)}
                        onStartTest={() => void act("photo-test", startFirstPhotoTest)}
                        onStopTest={() => act("photo-test", stopFirstPhotoTest)}
                      />
                    ) : (
                      <LeadPanel
                        lead={lead}
                        loading={loading}
                        error={detailError}
                        onRetry={() => void reload().catch((error: unknown) => showErrorToast(datingErrorMessage(error)))}
                        profile={profileValue}
                        match={matchValue}
                        chatApp={openChat?.app ?? null}
                        onChatApp={(next) => lead && setChatPick({ leadId: lead.id, app: next })}
                        automate={rulesOf(openChat?.app)?.automate ?? false}
                        likeAbove={rulesOf(profileValue?.app)?.likeAbove ?? 0}
                        calendarConnected={data.calendarConnected}
                        swipeable={swipeable}
                        secondLook={secondLook}
                        busy={busy}
                        typeHere={lead !== null && lead.id === sentOnTo}
                        actions={actions}
                      />
                    ),
                }
          }
        >
          <PictureDialog picture={picture} onClose={() => setPicture(null)} />
          <PauseDialog
            what={pausing}
            busy={busy === `pause:${pausing}`}
            onClose={() => setPausing(null)}
            onPause={(what, until) => void pause(what, true, until).then((ok) => ok && setPausing(null))}
          />
          <LendShowLeft showRef={showLeft} />
          <NoAboutMeDialog
            open={starting !== null}
            onClose={() => setStarting(null)}
            onFillIn={() => {
              setStarting(null)
              showLeftMenuAt("you")
            }}
            onStart={() => {
              if (starting) startLoop(starting)
              setStarting(null)
            }}
          />
          <SendDraftsDialog
            ticked={sending}
            busy={busy === "send-drafts"}
            onClose={() => setSending(null)}
            onSend={(drafts) =>
              void fetchIt("send-drafts", () => sendDraftsNow(drafts.map(({ matchId, text }) => ({ matchId, text })))).then(async (result) => {
                if (!result) return
                setSending(null)
                // Said only when something the window listed did not go: "6 sent to the phone, 2 left: 20 messages an hour."
                if (result.left || result.skipped) showErrorToast(result.words)
                await reload().catch(() => {})
              })
            }
          />
          <MoveToTextDialog
            ticked={moving?.ticked ?? null}
            busy={busy === "mass"}
            onClose={() => setMoving(null)}
            onMove={(matchIds) =>
              void act("mass", () => markManyMovedToText(matchIds)).then((ok) => {
                if (!ok) return
                moving?.onMoved()
                setMoving(null)
              })
            }
          />
          <AddAppDialog
            open={adding}
            choices={appsToAdd(data)}
            setUp={setUp}
            onClose={() => setAdding(false)}
            onAdded={() => void reload().catch(() => {})}
          />
          <ConfirmDialog
            open={deleting !== null}
            onOpenChange={(open) => !open && setDeleting(null)}
            title={`Delete ${deletingName}?`}
            description={`Its ${countWords(deleting?.leads ?? 0, "lead")} and ${countWords(deleting?.chats ?? 0, "chat")} go with it, with its Rules${freed ? `, and ${freed.name} is unpaired` : ""}. Nothing changes in ${deletingName} itself. This can't be undone.`}
            confirmLabel={`Delete ${deletingName}`}
            loading={busy === "delete"}
            onConfirm={() => {
              if (!deleting) return
              void act("delete", () => deleteDatingApp(deleting.app)).then((ok) => {
                if (!ok) return
                // Its tab goes from the address too, or adding the app again later would open on it.
                if (search.app === deleting.app) void navigate({ search: (previous: DatingSearch) => ({ ...previous, app: undefined }), replace: true })
                setDeleting(null)
              })
            }}
          />
          <ConfirmDialog
            open={unmatching !== null}
            onOpenChange={(open) => !open && setUnmatching(null)}
            title={`Unmatch ${unmatching?.name ?? ""}?`}
            description={
              unmatching?.sample
                ? "This is a sample, so nothing is sent to a phone."
                : `The phone opens your chat with ${unmatching?.name ?? "them"} and unmatches through ${unmatching ? DATING_APP_WORDS[unmatching.app].name : "the app"}'s own menu. It cannot undo an unmatch.`
            }
            confirmLabel="Unmatch"
            loading={busy === "unmatch"}
            onConfirm={() => {
              const matchId = unmatching?.matchId
              if (!matchId) return
              // A sample's window has said nothing is sent; it only closes.
              if (unmatching.sample) return setUnmatching(null)
              void act("unmatch", () => unmatchOnPhone(matchId)).then((ok) => ok && setUnmatching(null))
            }}
          />
          <DatePlanDialog
            target={planning}
            busy={busy === "plan"}
            onClose={() => setPlanning(null)}
            onSave={async (plan) => {
              if (!planning) return false
              if (planning.sample) {
                return true
              }
              const saved = await fetchIt("plan", () => saveDatePlan(planning.matchId, plan.dateAt, plan.place))
              if (!saved) return false
              if (saved.googleWords.startsWith("Saved in Date, but")) showErrorToast(saved.googleWords)
              await reload().catch(() => {})
              return true
            }}
          />
          <ConfirmDialog
            open={clearing !== null}
            onOpenChange={(open) => !open && setClearing(null)}
            title={clearing?.length === 1 ? "Unmatch this chat if it is dead?" : `Unmatch the dead chats among these ${clearing?.length ?? 0}?`}
            description={`Only a chat with no message either way in 30 days is unmatched; the rest are left as they are. The phone unmatches each one through ${clearing?.length && clearing.every((item) => item.apps.length === 1 && item.app === clearing[0].app) ? DATING_APP_WORDS[clearing[0].app].name : "its app"}'s own menu, one at a time. An unmatch cannot be undone.`}
            confirmLabel="Unmatch dead chats"
            loading={busy === "clear-dead"}
            onConfirm={() => {
              // Samples are left out: no phone holds them, and the server refuses the whole list for one.
              const ids = (clearing ?? []).flatMap((item) => leadHalves(item).flatMap((half) => (half.matchId && !half.sample ? [half.matchId] : [])))
              if (!ids.length) return setClearing(null)
              void fetchIt("clear-dead", () => clearDeadMatchesNow(ids)).then(async (result) => {
                if (!result) return
                setClearing(null)
                await reload().catch(() => {})
              })
            }}
          >
            <ScrollArea viewportClassName="max-h-60">
              <ul className="grid gap-1 pr-3 text-sm">
                {(clearing ?? []).map((item) => (
                  <li key={item.id} className="truncate font-medium">
                    {item.name}
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </ConfirmDialog>
        </ThreePanels>
      </ManageWidgetsProvider>
    </RightCoverProvider>
  )
}

/** Every card and chat of a lead, on each of its apps, for a mark that is the whole lead's. */
function recordsOf(lead: LeadListItem) {
  return leadHalves(lead).map((half) => ({ cardId: half.profileId, matchId: half.matchId }))
}

function countWords(count: number, one: string): string {
  return `${count} ${count === 1 ? one : `${one}s`}`
}

/**
 * Scrolls the list just enough to show a lead's row after an arrow key, clear
 * of the column headings, which stay at the top. The first row brings its
 * status heading with it. A click never moves the list.
 */
function showRow(leadId: string, first: boolean) {
  const row = document.querySelector(`[data-lead-id="${CSS.escape(leadId)}"]`)?.closest("tr")
  const list = row?.closest<HTMLElement>("[data-slot=scroll-area-viewport]")
  if (!row || !list) return
  if (first) {
    list.scrollTop = 0
    return
  }
  const at = row.getBoundingClientRect()
  const box = list.getBoundingClientRect()
  const top = box.top + (list.querySelector("thead")?.getBoundingClientRect().height ?? 0)
  if (at.top < top) list.scrollTop -= top - at.top
  else if (at.bottom > box.bottom) list.scrollTop += at.bottom - box.bottom
}

/** A key pressed while typing belongs to the box, not to the list. */
function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || Boolean(target.closest("[role='dialog'],[role='menu'],[role='listbox']"))
}

/** A detail's answer or its error, so one lead that is gone never stops the dashboard refreshing. */
async function settle<T>(work: Promise<T>): Promise<Settled<T>> {
  try {
    return { value: await work }
  } catch (error) {
    return { error: datingErrorMessage(error) }
  }
}
