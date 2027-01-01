import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { HardDriveIcon } from "lucide-react"

import { AntiDetectOverview } from "@/components/anti-detect/anti-detect-overview"
import { NewOnAntiDetect, type NewOnAntiDetectSection } from "@/components/anti-detect/new-on-anti-detect"
import { BansSection } from "@/components/anti-detect/bans-section"
import { EmailsSection } from "@/components/anti-detect/emails-section"
import { NumbersSection } from "@/components/anti-detect/numbers-section"
import { ProfilesSection } from "@/components/anti-detect/profiles-section"
import { PROJECTS_APP_BLOCK, ProjectPicksProvider } from "@/components/anti-detect/projects-block"
import { ProxiesSection } from "@/components/anti-detect/proxies-section"
import { PhonesSection, phonesInView } from "@/components/anti-detect/phones-section"
import { RACK_APP_BLOCKS, RackBlocksProvider, RackProgramPanel, useRackWindows, type RackBlocks } from "@/components/anti-detect/rack-blocks"
import { AntiDetectSettings } from "@/components/content-app/app-settings/anti-detect-settings"
import { SettingsOpener, type SettingAsk } from "@/components/content-app/app-settings/open-setting"
import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuViewRow } from "@/components/shared/notes/menu-views"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import {
  ANTI_DETECT_LAYOUT_KEY,
  ANTI_DETECT_OVERVIEW_LAYOUT_KEY,
  ANTI_DETECT_PLACE_KEY,
  ANTI_DETECT_SECTIONS_NODE,
  ANTI_DETECT_WIDGET_OFFER,
} from "@/lib/anti-detect/page"
import { projectReach, type ProjectReach } from "@/lib/anti-detect/project-reach"
import {
  ANTI_DETECT_FILTERS,
  ANTI_DETECT_LIST_SECTIONS,
  ANTI_DETECT_SECTION_LABELS,
  antiDetectSectionOf,
  antiDetectSectionSearch,
  BACK_TO_LIST,
  type AntiDetectListSection,
  type AntiDetectSearch,
  type AntiDetectSection,
} from "@/lib/anti-detect/search"
import {
  getAntiDetectErrorMessage,
  loadAntiDetectPage,
  loadAntiDetectWidgets,
  lockAntiDetectPage,
  saveAntiDetectPage,
  saveAntiDetectPageSections,
  saveAntiDetectWidgetLayout,
  setAntiDetectPageCoverPhoto,
  type AntiDetectSections,
} from "@/lib/api/anti-detect"
import type { EmailsPage } from "@/lib/api/account-emails"
import type { NumbersPage } from "@/lib/api/phone-numbers"
import type { BansPage } from "@/lib/api/bans"
import type { ProfilesPage } from "@/lib/api/browser/profiles"
import type { ProxyView } from "@/lib/api/browser/proxies"
import type { PhonesPage } from "@/lib/api/phones/phones"
import type { ProjectRow } from "@/lib/api/social/projects"
import { gradeCountWords } from "@/lib/anti-detect/proxy-overview"
import type { RedditAccountRow } from "@/lib/api/social/reddit-accounts"
import { carryPanelWidths } from "@/lib/content-app/carry-panel-widths"
import { WRAP_ROW_NAMES } from "@/lib/content-app/wrap-row-names"

/** The left page and Overview's layout are each person's own. */
const API: DashboardApi<Awaited<ReturnType<typeof loadAntiDetectPage>>> = {
  remember: "promo-anti-detect-page",
  load: loadAntiDetectPage,
  // Every count comes from the rows the route reads, so there are none to ask for.
  counts: async () => ({}),
  saveSections: (sections) => saveAntiDetectPageSections(sections as AntiDetectSections),
  page: { save: saveAntiDetectPage, lock: lockAntiDetectPage, setCover: setAntiDetectPageCoverPhoto, message: getAntiDetectErrorMessage },
  widgets: { load: loadAntiDetectWidgets, save: saveAntiDetectWidgetLayout, message: getAntiDetectErrorMessage },
}

/** Every block the page knows: Dashboards and Projects, then Racks and Phones. */
const BLOCKS = [
  dashboardsBlock({ key: "promoSections", node: ANTI_DETECT_SECTIONS_NODE, kind: "promo-anti-detect-sections" }),
  PROJECTS_APP_BLOCK,
  ...RACK_APP_BLOCKS,
]

/** What the route reads for every section at once, so each Dashboards row has its count from the start. */
export type AntiDetectData = {
  profiles: ProfilesPage
  proxies: ProxyView[]
  /** Every phone and every rack, with what the phones list and the rack blocks need. */
  phones: PhonesPage
  bans: BansPage
  /** Every email accounts sign up with, and the accounts on each (Emails task). */
  emails: EmailsPage
  /** Every phone number bought for texted codes, and the accounts on each (Numbers task, part 7). */
  numbers: NumbersPage
  projects: ProjectRow[]
  /** The accounts in use, which say what each project's accounts run on. */
  accounts: RedditAccountRow[]
}

/**
 * The Anti Detect dashboard, in the shell's three-panel frame
 * (`shared/three-panel/dashboard.tsx`).
 *
 * - **Left:** each person's own page of blocks: Dashboards, which picks the
 *   section, Projects, which narrows every section to what one project's
 *   accounts use, then Racks and Phones. Its ⋮ also holds the rack program.
 * - **Right:** the row picked. A rack has no page of its own: Phones lists
 *   every phone, and the Racks block picks one rack's (Tyler, 12 Nov 2026: "I
 *   dont think a rack needs its own dashboard").
 */
export function AntiDetectDashboard({ data, search }: { data: AntiDetectData; search: AntiDetectSearch }) {
  const navigate = useNavigate({ from: "/admin/anti-detect" })
  const section = antiDetectSectionOf(search)
  React.useState(() => carryPanelWidths({ three: ANTI_DETECT_LAYOUT_KEY, overview: ANTI_DETECT_OVERVIEW_LAYOUT_KEY }))
  // The route reads every section at once, so the one showing is always read.
  const loaded = React.useMemo(() => ({ section, data }), [section, data])
  const dash = useDashboard(API, { section, loaded, search, filters: ANTI_DETECT_FILTERS, filterName: "content-anti-detect-filter" })
  const [ask, setAsk] = React.useState<SettingAsk | null>(null)
  const onAsked = React.useCallback(() => setAsk(null), [])

  // A project that has since gone narrows nothing.
  const projectId = data.projects.some((project) => project.id === search.project) ? (search.project ?? "") : ""
  const reachOf = React.useCallback(
    (id: string) => projectReach(id, data.accounts, data.profiles.profiles, data.phones.phones),
    [data.accounts, data.profiles.profiles, data.phones.phones]
  )
  const reach: ProjectReach | null = React.useMemo(() => (projectId ? reachOf(projectId) : null), [projectId, reachOf])

  /** How many of a section's rows one project's accounts use, for its row in the Projects block. */
  const countFor = (shown: AntiDetectSection, id: string): number | null => {
    if (shown === "overview") return null
    if (shown === "bans") return data.bans.bans.filter((ban) => ban.project?.id === id).length
    if (shown === "emails") return data.emails.emails.filter((email) => email.accounts.some((account) => account.project?.id === id)).length
    if (shown === "numbers") return data.numbers.numbers.filter((number) => number.accounts.some((account) => account.project?.id === id)).length
    const one = reachOf(id)
    if (shown === "profiles") return one.profiles.size
    if (shown === "proxies") return data.proxies.filter((proxy) => one.proxies.has(proxy.id)).length
    return one.phones.size
  }

  /**
   * On Proxies, each project's proxies by grade, "8 Good, 1 Bad" (Proxy
   * quality, part 29), in place of the count. Undefined elsewhere, or when
   * none of its proxies is graded yet.
   */
  const gradesFor = (id: string): string | undefined => {
    if (section !== "proxies") return undefined
    const one = reachOf(id)
    const mine = data.proxies.filter((proxy) => one.proxies.has(proxy.id))
    const good = mine.filter((proxy) => proxy.grade === "good").length
    const rest = gradeCountWords(mine)
    const words = [good ? `${good} Good` : "", rest ?? ""].filter(Boolean).join(", ")
    return words || undefined
  }

  // The list whose New form is open. The left panel's + opens one, and Make an email with no browser profile yet
  // opens New profile.
  const [creating, setCreating] = React.useState<NewOnAntiDetectSection | null>(null)
  const creatingOn = (list: NewOnAntiDetectSection) => ({ creating: creating === list, onCreating: (open: boolean) => setCreating(open ? list : null) })
  const startNew = (list: NewOnAntiDetectSection) => {
    setCreating(list)
    if (section !== list || search.browser || search.inbox) goTo(antiDetectSectionSearch(list, keep))
  }

  const goTo = (next: AntiDetectSearch) => void navigate({ search: next })
  const keep = projectId ? { project: projectId } : {}

  const counts: Record<AntiDetectListSection, number> = {
    profiles: data.profiles.profiles.filter((profile) => !reach || reach.profiles.has(profile.id)).length,
    proxies: data.proxies.filter((proxy) => !reach || reach.proxies.has(proxy.id)).length,
    phones: phonesInView(data.phones, search.rack, reach?.phones ?? null).length,
    bans: data.bans.bans.filter((ban) => !projectId || ban.project?.id === projectId).length,
    emails: data.emails.emails.filter((email) => !projectId || email.accounts.some((account) => account.project?.id === projectId)).length,
    numbers: data.numbers.numbers.filter((number) => !projectId || number.accounts.some((account) => account.project?.id === projectId)).length,
  }
  const projectPicks = {
    projects: [...data.projects]
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name))
      .map((project) => ({ id: project.id, name: project.name, count: countFor(section, project.id), words: gradesFor(project.id) })),
    picked: projectId,
    // A new project picked starts the section afresh, with nothing open.
    onPick: (id: string) => goTo(antiDetectSectionSearch(section, id ? { project: id } : {})),
  }

  // The rack blocks: a rack picked shows its phones in Phones, whatever section is showing.
  const pickRack = (rack: string) =>
    goTo(rack ? { ...antiDetectSectionSearch("phones", keep), rack } : antiDetectSectionSearch("phones", keep))
  const rackWindows = useRackWindows({ page: data.phones, onPickRack: pickRack, onChanged: dash.onChanged })
  const rackBlocks: RackBlocks = {
    page: data.phones,
    rack: search.rack ?? "",
    onPickRack: pickRack,
    phones: phonesInView(data.phones, search.rack, reach?.phones ?? null),
    status: section === "phones" ? search.status : undefined,
    jobsOpen: section === "phones" && search.list === "jobs",
    onPhonesFilter: (patch) =>
      goTo({ ...antiDetectSectionSearch("phones", keep), ...(search.rack ? { rack: search.rack } : {}), ...patch }),
    openPhoneId: section === "phones" ? search.open : undefined,
    onOpenPhone: (phoneId) =>
      goTo({ ...antiDetectSectionSearch("phones", keep), ...(search.rack ? { rack: search.rack } : {}), open: phoneId }),
    onChanged: dash.onChanged,
    windows: rackWindows.windows,
  }

  let middle: React.ReactNode = null
  if (section === "profiles") {
    middle = (
      <ProfilesSection
        key="profiles"
        initial={data.profiles}
        emails={data.emails.emails}
        unfinished={data.emails.unfinished}
        search={search}
        reach={reach}
        {...creatingOn("profiles")}
        frame={dash.frame}
      />
    )
  } else if (section === "proxies") {
    middle = <ProxiesSection key="proxies" initial={data.proxies} search={search} reach={reach} {...creatingOn("proxies")} frame={dash.frame} />
  } else if (section === "phones") {
    middle = (
      <PhonesSection
        key="phones"
        initial={data.phones}
        search={search}
        projectPhones={reach?.phones ?? null}
        rackWindows={rackWindows.windows}
        {...creatingOn("phones")}
        frame={dash.frame}
      />
    )
  } else if (section === "bans") {
    middle = <BansSection key="bans" page={data.bans} search={search} projectId={projectId} frame={dash.frame} />
  } else if (section === "emails") {
    middle = (
      <EmailsSection
        key="emails"
        initial={data.emails}
        search={search}
        projectId={projectId}
        profiles={data.profiles.profiles}
        {...creatingOn("emails")}
        onNewProfile={() => startNew("profiles")}
        frame={dash.frame}
      />
    )
  } else if (section === "numbers") {
    middle = <NumbersSection key="numbers" initial={data.numbers} search={search} projectId={projectId} frame={dash.frame} />
  }

  return (
    <>
      <ThreePanelDashboard
        dash={dash}
        title="Anti Detect"
        placeKey={ANTI_DETECT_PLACE_KEY}
        sectionLabel={ANTI_DETECT_SECTION_LABELS[section]}
        rows={ANTI_DETECT_LIST_SECTIONS.map((key) => ({ key, label: ANTI_DETECT_SECTION_LABELS[key], count: counts[key] }))}
        onPick={(row, filters) => {
          setCreating(null)
          goTo({ ...antiDetectSectionSearch(row as AntiDetectSection, keep), ...filters })
        }}
        // Profiles clicked while a profile's browser shows: back to the list, its filters kept. Emails does the same
        // while an inbox shows.
        onRepick={search.browser || search.inbox ? () => goTo({ ...search, ...BACK_TO_LIST }) : undefined}
        add={<NewOnAntiDetect onPick={startNew} onNewRack={rackWindows.windows.newRack} />}
        addLabel="New"
        settings={
          // The picked rack's program, or each rack's check-in (Tyler, 12 Nov 2026: "Move the rack program into the settings tab").
          <>
          <MenuViewRow
            id="rack-program"
            icon={<HardDriveIcon />}
            label="Rack program"
            value={data.phones.racks.find((rack) => rack.id === search.rack)?.name}
            view={(leave) => (
              <DropdownView title="Rack program" flush onLeave={leave}>
                <RackProgramPanel blocks={rackBlocks} />
              </DropdownView>
            )}
          />
          <AntiDetectSettings ask={ask} onAsked={onAsked} />
          </>
        }
        offer={ANTI_DETECT_WIDGET_OFFER}
        appBlocks={BLOCKS}
        blocks={(page) => (
          <ProjectPicksProvider value={projectPicks}>
            <RackBlocksProvider value={rackBlocks}>
              <SettingsOpener
                dashboard="anti-detect"
                asked={search.settings}
                onAsk={(next) => {
                  setAsk(next)
                  dash.menu.openAt("settings")
                }}
              />
              <div className={WRAP_ROW_NAMES}>{page}</div>
            </RackBlocksProvider>
          </ProjectPicksProvider>
        )}
        overview={(layout, onChange) => <AntiDetectOverview data={data} reach={reach} projectId={projectId} layout={layout} onChange={onChange} onNewRack={rackWindows.windows.newRack} />}
        recordLabel="Record"
      >
        {middle}
      </ThreePanelDashboard>
      {rackWindows.node}
    </>
  )
}
