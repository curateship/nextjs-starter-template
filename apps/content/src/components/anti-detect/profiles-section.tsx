import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import {
  CopyIcon,
  ExternalLinkIcon,
  FolderCogIcon,
  FolderIcon,
  Loader2Icon,
  MonitorIcon,
  PlusIcon,
  SquareIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react"

import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { EmailTaskStrip, MAKE_EMAIL_ICON, TypeCodeButton } from "@/components/anti-detect/email-task-strip"
import { MakeEmailDialog } from "@/components/anti-detect/make-email-dialog"
import { emailsOnProfile } from "@/components/anti-detect/profile-mail-cards"
import { ProfileRecord } from "@/components/anti-detect/profile-record"
import { BrowserPanel } from "@/components/browser/browser-panel"
import { NewProfileDropdown } from "@/components/browser/profile-dialog"
import { ProfileGroupsDialog } from "@/components/browser/profile-groups-dialog"
import { ProxyGradeBadge } from "@/components/browser/proxy-grade-badge"
import { ProxyTestBadge } from "@/components/browser/proxy-test-badge"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { ListHeader } from "@/components/content-app/list-header"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { EmptyRecord } from "@/components/crm/record-frame"
import { FilterPick } from "@/components/dashboard-page/filter-pick"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TableCell } from "@/components/ui/table"
import type { ProjectReach } from "@/lib/anti-detect/project-reach"
import { browserWords } from "@/lib/anti-detect/rows"
import { BACK_TO_LIST, NO_GROUP, type AntiDetectSearch } from "@/lib/anti-detect/search"
import {
  changeProfiles,
  copyProfile,
  getProfileErrorMessage,
  openCheckPage,
  loadProfilesPage,
  profileJob,
  removeProfiles,
  type BulkProfileAction,
  type ProfileRow,
  type ProfilesPage,
} from "@/lib/api/browser/profiles"
import { profilesWithEmail } from "@/lib/account-emails/words"
import type { EmailView, UnfinishedEmail } from "@/lib/api/account-emails"
import { GRADE_RANK } from "@/lib/browser/proxy-quality"
import { LABEL_DOT } from "@/lib/browser/sorting"
import { deleteSignOutWords, signedInWords } from "@/lib/browser/wording"
import { formatTimeAgo } from "@/lib/format/format-time"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

type Column = "name" | "proxy" | "grade" | "test" | "browser" | "accounts" | "lastRan"

const BROWSER_ORDER = { open: 0, opening: 1, stopped: 2 } as const

function compare(a: ProfileRow, b: ProfileRow, column: Column): number {
  switch (column) {
    case "proxy":
      return (a.proxy?.label ?? "").localeCompare(b.proxy?.label ?? "")
    case "grade":
      return gradeRank(a) - gradeRank(b)
    case "test":
      return testRank(a) - testRank(b)
    case "browser":
      return BROWSER_ORDER[a.browser] - BROWSER_ORDER[b.browser]
    case "accounts":
      return a.accounts.length - b.accounts.length
    case "lastRan":
      return (a.lastRanAt ? new Date(a.lastRanAt).getTime() : 0) - (b.lastRanAt ? new Date(b.lastRanAt).getTime() : 0)
    default:
      return a.name.localeCompare(b.name)
  }
}

/** Bad first when sorted up, as on Proxies; not checked sits between Watch and Good, and no proxy last. */
function gradeRank(profile: ProfileRow): number {
  if (!profile.proxy) return 3
  return profile.proxy.grade ? GRADE_RANK[profile.proxy.grade] : 1.5
}

/** Failed first when sorted up, as on Proxies' Test column, then not tested, then working, and no proxy last. */
function testRank(profile: ProfileRow): number {
  const result = profile.proxy?.lastTestResult
  if (!profile.proxy) return 3
  return result ? (result.ok ? 2 : 0) : 1
}

/** How often the list is read again while a browser is opening or closing. */
const POLL_MS = 2_000

/**
 * A column's words in full up to a cap that grows with the middle, then cut with "…". A cell that can be cut
 * to nothing is as narrow as its heading to the table, which is how "Sample CA proxy" read "Sample CA ..."
 * beside free room (polish batch 8, 30 Nov 2026). The caps are what fits beside a profile's name at each
 * width: 160px, 176px from an 896px middle, 224px from 1,024px.
 */
const WORDS_WHOLE = "w-max max-w-40 truncate @4xl:max-w-44 @5xl:max-w-56"

/**
 * The Anti Detect dashboard's Profiles (Tyler, 12 Nov 2026), where the
 * Browser profiles screen used to be: every isolated browser with its proxy,
 * whether it is open, who is signed in inside it and when it last ran, in
 * the dashboard's one header and table shape.
 *
 * - **Header:** search, Select, Filter (Email, Folder, Label, Tag), New profile; its
 *   ⋮ holds Folders and labels. Ticked rows move to a folder, take a label or
 *   a tag, or are deleted.
 * - **A row** opens the profile on the right (`ProfileRecord`). Its actions
 *   column opens the browser, or shows it while it runs, and has the bin;
 *   its right-click menu adds Make an email, Stop and Duplicate.
 * - **The live browser** takes the list's place in the middle (`BrowserPanel`),
 *   with a back arrow, and is in the address as `?browser=`. Opened from an
 *   email (`?fromEmail=`), the arrow goes back to that email. An email being
 *   made in it has a strip of its own over the picture (`EmailTaskStrip`).
 * - Folders and labels stays a window.
 *
 * Open and Stop write a job for the browser program, and the rows follow
 * what it saves: the list is read again every two seconds while a browser
 * opens, closes, is checked or backed up.
 */
export function ProfilesSection({
  initial,
  emails,
  unfinished,
  search,
  reach,
  startNew = false,
  onStartedNew,
  frame,
}: {
  initial: ProfilesPage
  /** Every saved email, for which profiles hold one. */
  emails: readonly EmailView[]
  /** Emails being made or changed in a profile's browser. */
  unfinished: readonly UnfinishedEmail[]
  search: AntiDetectSearch
  /** The project picked in the Projects block: only the profiles its accounts use. */
  reach: ProjectReach | null
  /** Arrives with New profile open, from Make an email with no profile yet; `onStartedNew` is told once it is. */
  startNew?: boolean
  onStartedNew?: () => void
  frame: CrmFrame
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  // Its own copy, read again while a browser changes; a new read of the route replaces it.
  const [page, setPage] = useSyncedDraft(initial)
  const [error, setError] = React.useState<string | null>(null)
  const profiles = page.profiles
  const q = search.q ?? ""

  const [sort, setSort] = React.useState<Column>("name")
  const [direction, setDirection] = React.useState<"asc" | "desc">("asc")
  const toggleSort = (column: Column) => {
    if (column === sort) setDirection(direction === "asc" ? "desc" : "asc")
    else {
      setSort(column)
      setDirection(column === "lastRan" ? "desc" : "asc")
    }
  }
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [busy, setBusy] = React.useState(false)
  const [creating, setCreating] = React.useState(startNew)
  React.useEffect(() => {
    if (startNew) onStartedNew?.()
  }, [startNew, onStartedNew])
  const [groupsOpen, setGroupsOpen] = React.useState(false)
  // The profile Make an email was started from.
  const [making, setMaking] = React.useState<ProfileRow | null>(null)
  const [deleteTargets, setDeleteTargets] = React.useState<ProfileRow[]>([])
  const [tagging, setTagging] = React.useState(false)
  const [tagText, setTagText] = React.useState("")

  /** Reads the profiles again; `everywhere` also reads the route, so the left page's counts and Overview follow. */
  const refresh = React.useCallback(
    async (everywhere = true) => {
      try {
        setPage(await loadProfilesPage())
        setError(null)
        if (everywhere) void router.invalidate()
      } catch (failure) {
        setError(getProfileErrorMessage(failure))
      }
    },
    [router, setPage]
  )

  // A browser takes a minute to open and a close waits its turn, so the list
  // is read again every two seconds until nothing is changing.
  const changing = profiles.some(
    (profile) => profile.browser === "opening" || profile.closing || profile.checking || profile.siteChecking || profile.backingUp
  )
  React.useEffect(() => {
    if (!changing) return
    const timer = setInterval(() => void refresh(false), POLL_MS)
    return () => clearInterval(timer)
  }, [changing, refresh])

  const tags = React.useMemo(
    () => Array.from(new Set(profiles.flatMap((profile) => profile.tags))).sort((a, b) => a.localeCompare(b)),
    [profiles]
  )
  const folderName = (id: string | null) => page.folders.find((folder) => folder.id === id)?.name
  const labelOf = (id: string | null) => page.labels.find((one) => one.id === id)

  const withEmail = React.useMemo(() => profilesWithEmail(emails), [emails])

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    return profiles
      .filter((profile) => !reach || reach.profiles.has(profile.id))
      .filter((profile) => {
        if (search.profileEmail === "none" && withEmail.has(profile.id)) return false
        if (search.folder && (search.folder === NO_GROUP ? profile.folderId : profile.folderId !== search.folder)) return false
        if (search.label && (search.label === NO_GROUP ? profile.labelId : profile.labelId !== search.label)) return false
        if (search.tag && !profile.tags.includes(search.tag)) return false
        if (!needle) return true
        return (
          profile.name.toLowerCase().includes(needle) ||
          profile.notes.toLowerCase().includes(needle) ||
          profile.tags.some((tag) => tag.toLowerCase().includes(needle)) ||
          profile.accounts.some((account) => account.handle.toLowerCase().includes(needle))
        )
      })
      .sort((a, b) => sign * compare(a, b, sort) || a.name.localeCompare(b.name))
  }, [direction, profiles, q, reach, search.folder, search.label, search.profileEmail, search.tag, sort, withEmail])
  const ids = rows.map((profile) => profile.id)
  const openId = search.open
  const openProfile = profiles.find((profile) => profile.id === openId) ?? null

  // The right panel is never left empty: a filter that leaves the open
  // profile out of the list opens the list's first row instead.
  const firstId = rows[0]?.id
  const openInList = Boolean(openId && rows.some((profile) => profile.id === openId))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }

  // A step of its own in the history, so the browser's Back button returns to the list.
  const showBrowser = (id: string) =>
    void navigate({ to: ".", search: (previous: Record<string, unknown>) => ({ ...previous, open: id, browser: id, fromEmail: undefined }) })
  const browserShown = openProfile && search.browser === openProfile.id ? openProfile : null
  const cameFrom = browserShown ? emails.find((email) => email.id === search.fromEmail) : undefined

  const listKey = `${q}|${search.profileEmail}|${search.folder}|${search.label}|${search.tag}|${reach ? [...reach.profiles].join(",") : ""}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const selected = profiles.filter((profile) => selection.selected.has(profile.id))
  const selectedIds = selected.map((profile) => profile.id)
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  async function openBrowser(profile: ProfileRow) {
    // The job is written before the browser shows, so its panel's first read
    // already says "opening" rather than "not running".
    try {
      if (profile.browser === "stopped") await profileJob(profile.id, "open")
      showBrowser(profile.id)
      await refresh()
    } catch (failure) {
      showErrorToast(getProfileErrorMessage(failure))
    }
  }

  async function stopBrowser(profile: ProfileRow) {
    try {
      await profileJob(profile.id, "close")
      await refresh()
    } catch (failure) {
      showErrorToast(getProfileErrorMessage(failure))
    }
  }

  async function restart(profile: ProfileRow) {
    try {
      await profileJob(profile.id, "restart")
      await refresh()
    } catch (failure) {
      showErrorToast(getProfileErrorMessage(failure))
    }
  }

  async function bulk(action: BulkProfileAction) {
    setBusy(true)
    try {
      await changeProfiles(action)
      await refresh()
      return true
    } catch (failure) {
      showErrorToast(getProfileErrorMessage(failure))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function remove(targets: ProfileRow[]) {
    setBusy(true)
    try {
      const { kept } = await removeProfiles(targets.map((profile) => profile.id))
      if (kept.length) {
        showErrorToast(
          kept.map((one) => `${one.name} was kept: ${one.reason.replace(/\.$/, "")}.`).join(" ") +
            (kept.some((one) => one.reason === "its browser is open") ? " Stop its browser first." : "")
        )
      }
      selection.setSelected(new Set(kept.map((one) => one.id)))
      setDeleteTargets([])
      await refresh()
    } catch (failure) {
      showErrorToast(getProfileErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  async function duplicate(profile: ProfileRow) {
    try {
      const { id } = await copyProfile(profile.id)
      await refresh()
      pick(id)
    } catch (failure) {
      showErrorToast(getProfileErrorMessage(failure))
    }
  }

  /** What a profile can do, for its right-click menu and its ⋮ on the right. */
  async function openPage(profile: ProfileRow, which: "whoer" | "browserleaks") {
    try {
      await openCheckPage(profile.id, which)
      showBrowser(profile.id)
    } catch (failure) {
      showErrorToast(getProfileErrorMessage(failure))
    }
  }

  const actionsFor = (profile: ProfileRow): RowMenuItem[] => [
    profile.browser === "stopped"
      ? { label: "Open the browser", icon: <MonitorIcon className="size-4" />, onSelect: () => void openBrowser(profile) }
      : { label: "Show the browser", icon: <MonitorIcon className="size-4" />, onSelect: () => showBrowser(profile.id) },
    // Not for an open the stopped browser program has not started: its panel has Stop waiting instead.
    ...(profile.browser !== "stopped" && !profile.closing && !profile.waitingForProgram
      ? [
          { label: "Stop the browser", icon: <SquareIcon className="size-4" />, onSelect: () => void stopBrowser(profile) },
          // What those pages see, read by a person in the profile's own window (Proxy quality, part 22).
          { label: "Open whoer.net", icon: <ExternalLinkIcon className="size-4" />, onSelect: () => void openPage(profile, "whoer") },
          { label: "Open browserleaks", icon: <ExternalLinkIcon className="size-4" />, onSelect: () => void openPage(profile, "browserleaks") },
        ]
      : []),
    { label: "Make an email", icon: MAKE_EMAIL_ICON, onSelect: () => setMaking(profile) },
    { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => void duplicate(profile) },
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleteTargets([profile]) },
  ]

  const signedOut = deleteSignOutWords(deleteTargets.flatMap((profile) => profile.accounts))
  const groupOptions = (list: { id: string; name: string }[], none: string): [string, string][] => [
    [NO_GROUP, none],
    ...list.map((one): [string, string] => [one.id, one.name]),
  ]
  const filterCount = [search.profileEmail, search.folder, search.label, search.tag].filter(Boolean).length

  const middle = browserShown ? (
    <BrowserPanel
      key={`browser-${browserShown.id}`}
      profile={browserShown}
      backLabel={cameFrom ? "Back to the email" : undefined}
      onBack={() => {
        if (cameFrom) void navigate({ to: "/admin/anti-detect", search: { section: "emails", open: cameFrom.id } })
        else setListSearch(BACK_TO_LIST)
      }}
      onChanged={() => refresh()}
      tools={(wordsClassName) => <TypeCodeButton profileId={browserShown.id} wordsClassName={wordsClassName} />}
      strip={<EmailTaskStrip key={browserShown.id} profileId={browserShown.id} onChanged={() => refresh()} />}
    />
  ) : (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <ListHeader
        tabs={<MiddleHeading icon={MonitorIcon} label="Profiles" />}
        end={<PanelReopenButton side="right" label="Show the profile" />}
        selected={
          massSelect && selected.length ? (
            <SelectedMenu
              count={selected.length}
              busy={busy}
              onClear={selection.clear}
              pages={{
                folder: {
                  title: "Move to folder",
                  content: (menu) => (
                    <>
                      {page.folders.map((folder) => (
                        <SelectedMenuRow
                          key={folder.id}
                          onClick={() => {
                            menu.close()
                            void bulk({ action: "folder", ids: selectedIds, folderId: folder.id })
                          }}
                        >
                          {folder.name}
                        </SelectedMenuRow>
                      ))}
                      {page.folders.length ? <SelectedMenuSeparator /> : null}
                      <SelectedMenuRow
                        onClick={() => {
                          menu.close()
                          void bulk({ action: "folder", ids: selectedIds, folderId: null })
                        }}
                      >
                        No folder
                      </SelectedMenuRow>
                    </>
                  ),
                },
                label: {
                  title: "Set label",
                  content: (menu) => (
                    <>
                      {page.labels.map((one) => (
                        <SelectedMenuRow
                          key={one.id}
                          onClick={() => {
                            menu.close()
                            void bulk({ action: "label", ids: selectedIds, labelId: one.id })
                          }}
                        >
                          <span aria-hidden className={`size-2 rounded-full ${LABEL_DOT[one.color] ?? LABEL_DOT.slate}`} />
                          {one.name}
                        </SelectedMenuRow>
                      ))}
                      {page.labels.length ? <SelectedMenuSeparator /> : null}
                      <SelectedMenuRow
                        onClick={() => {
                          menu.close()
                          void bulk({ action: "label", ids: selectedIds, labelId: null })
                        }}
                      >
                        No label
                      </SelectedMenuRow>
                    </>
                  ),
                },
              }}
              main={(menu) => (
                <>
                  <SelectedMenuRow page="folder" onClick={() => menu.step("folder")}>
                    <FolderIcon className="size-4 text-muted-foreground" />
                    Move to folder
                  </SelectedMenuRow>
                  <SelectedMenuRow page="label" onClick={() => menu.step("label")}>
                    <TagIcon className="size-4 text-muted-foreground" />
                    Set label
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      setTagging(true)
                    }}
                  >
                    <TagIcon className="size-4 text-muted-foreground" />
                    Add tag
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    className="text-destructive"
                    onClick={() => {
                      menu.close()
                      setDeleteTargets(selected)
                    }}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        menuLabel="More for profiles"
        menuItems={[{ label: "Folders and labels", icon: <FolderCogIcon className="size-4" />, onClick: () => setGroupsOpen(true) }]}
        search={{
          name: "profile-search",
          label: "Search profiles by name, notes, tag or who is signed in",
          placeholder: "Search profiles",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            count={filterCount}
            onClear={() => setListSearch({ profileEmail: undefined, folder: undefined, label: undefined, tag: undefined })}
            save={null}
            contentClassName="w-60"
          >
            <FilterPick
              id="profiles-email"
              label="Email"
              value={search.profileEmail}
              any="Any or none"
              options={[["none", "None"]]}
              onChange={(profileEmail) => setListSearch({ profileEmail })}
            />
            <FilterPick
              id="profiles-folder"
              label="Folder"
              value={search.folder}
              any="All folders"
              options={groupOptions(page.folders, "No folder")}
              onChange={(folder) => setListSearch({ folder })}
            />
            <FilterPick
              id="profiles-label"
              label="Label"
              value={search.label}
              any="All labels"
              options={groupOptions(page.labels, "No label")}
              onChange={(label) => setListSearch({ label })}
            />
            {tags.length ? (
              <FilterPick
                id="profiles-tag"
                label="Tag"
                value={search.tag}
                any="All tags"
                options={tags.map((tag) => [tag, tag])}
                onChange={(tag) => setListSearch({ tag })}
              />
            ) : null}
          </FilterPopover>
        }
        primary={
          <NewProfileDropdown
            open={creating}
            onOpenChange={setCreating}
            page={page}
            onSaved={async (id) => {
              await refresh()
              pick(id)
            }}
            trigger={
              <DashboardToolbarButton type="button">
                <PlusIcon className="size-4" />
                <span className="@max-3xl:sr-only">New profile</span>
              </DashboardToolbarButton>
            }
          />
        }
      />
      {error ? (
        <div className="px-6 py-3">
          <ErrorRow message={error} onRetry={() => void refresh()} />
        </div>
      ) : null}
      <CrmTable<Column>
        columns={[
          // Every column after the name is as wide as its words (`TIGHT_COLUMN`), Last ran included, which
          // held 176px for "2 hours ago". The room that frees goes to Proxy and Signed in (`WORDS_WHOLE`).
          { key: "name", label: "Profile", column: "main", className: "min-w-40" },
          { key: "proxy", label: "Proxy", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @xl:table-cell") },
          { key: "grade", label: "Grade", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell") },
          { key: "test", label: "Test", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @3xl:table-cell") },
          { key: "browser", label: "Browser", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell") },
          { key: "accounts", label: "Signed in", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @3xl:table-cell") },
          { key: "lastRan", label: "Last ran", column: "meta", className: cn(TIGHT_COLUMN, "hidden md:hidden @4xl:table-cell") },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        actions
        select={
          massSelect
            ? {
                noun: "profiles",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0
            ? null
            : profiles.length
              ? "No profiles match that."
              : (
                  // The line names New profile, so it carries it: on a phone the header's button is "+" alone.
                  <InView>
                    <EmptyLine
                      line="No browser profiles yet. Make one with New profile, give it a proxy, and pick it for an account."
                      action={<EmptyLineButton label="New profile" onClick={() => setCreating(true)} />}
                    />
                  </InView>
                )
        }
      >
        {rows.map((profile) => {
          const label = labelOf(profile.labelId)
          const folder = folderName(profile.folderId)
          return (
            <CrmTableRow
              key={profile.id}
              open={profile.id === openId}
              label={profile.name}
              tick={{ shown: massSelect, ticked: selection.selected.has(profile.id), onToggle: () => selection.toggle(profile.id) }}
              onOpen={() => pick(profile.id)}
              cog={
                profile.browser === "stopped"
                  ? { label: `Open the browser of ${profile.name}`, icon: <MonitorIcon className="size-4" />, onPress: () => void openBrowser(profile) }
                  : { label: `Show the browser of ${profile.name}`, icon: <MonitorIcon className="size-4" />, onPress: () => showBrowser(profile.id) }
              }
              onDelete={() => setDeleteTargets([profile])}
              onRightClick={(x, y) => setRightClick({ id: profile.id, x, y })}
            >
              <MainCell name={profile.name}>
                {label ? (
                  <Chip className="shrink-0 gap-1.5 whitespace-nowrap">
                    <span aria-hidden className={`size-1.5 rounded-full ${LABEL_DOT[label.color] ?? LABEL_DOT.slate}`} />
                    {label.name}
                  </Chip>
                ) : null}
                {folder ? <Chip muted className="hidden shrink-0 whitespace-nowrap @2xl:inline-flex">{folder}</Chip> : null}
              </MainCell>
              <TableCell column="meta" className={cn(TIGHT_COLUMN, "hidden md:hidden @xl:table-cell")}>
                {profile.proxy ? (
                  // The name alone: its grade and its last test have their own columns, as on Proxies.
                  <span className={cn(WORDS_WHOLE, "block text-sm")}>{profile.proxy.label || profile.proxy.host}</span>
                ) : (
                  <span className="text-sm text-muted-foreground">This computer</span>
                )}
              </TableCell>
              {/* The proxy's grade in its own column (Proxy quality, part 27), as on Proxies. Empty on "This computer". */}
              <TableCell column="meta" className={cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell")}>
                {profile.proxy ? <ProxyGradeBadge grade={profile.proxy.grade} reasons={profile.proxy.gradeReasons} /> : null}
              </TableCell>
              {/* The proxy's last test in its own column, the badge Proxies' Test column draws. */}
              <TableCell column="meta" className={cn(TIGHT_COLUMN, "hidden md:hidden @3xl:table-cell")}>
                {profile.proxy ? <ProxyTestBadge result={profile.proxy.lastTestResult} compact /> : null}
              </TableCell>
              <TableCell column="meta" className={cn(TIGHT_COLUMN, "hidden text-sm whitespace-nowrap md:hidden @lg:table-cell")}>
                {(profile.closing || profile.browser === "opening") && !profile.waitingForProgram ? (
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <Loader2Icon className="size-3.5 animate-spin" />
                    {browserWords(profile)}
                  </span>
                ) : (
                  <span className={profile.browser === "open" ? undefined : "text-muted-foreground"}>{browserWords(profile)}</span>
                )}
              </TableCell>
              <TableCell column="meta" className={cn(TIGHT_COLUMN, "hidden text-sm md:hidden @3xl:table-cell")}>
                {profile.accounts.length ? (
                  <span className={cn(WORDS_WHOLE, "block")}>{profile.accounts.map(signedInWords).join(", ")}</span>
                ) : (
                  <span className="text-muted-foreground">Nobody</span>
                )}
              </TableCell>
              <TableCell column="mutedMeta" className={cn(TIGHT_COLUMN, "hidden md:hidden @4xl:table-cell")}>
                {profile.lastRanAt ? formatTimeAgo(profile.lastRanAt) : "Never"}
              </TableCell>
            </CrmTableRow>
          )
        })}
      </CrmTable>
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={(() => {
            const profile = profiles.find((each) => each.id === rightClick.id)
            return profile ? actionsFor(profile) : []
          })()}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    // The browser comes to the front on a phone, from the profile's own button too.
    showMiddleFor: `${listKey}|${browserShown?.id ?? ""}`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: "Profile",
      showLabel: "Show the profile",
      content: openProfile ? (
        <ProfileRecord
          key={openProfile.id}
          profile={openProfile}
          page={page}
          actions={actionsFor(openProfile)}
          onOpenBrowser={() => (openProfile.browser === "stopped" ? void openBrowser(openProfile) : showBrowser(openProfile.id))}
          onRestart={restart}
          emails={emailsOnProfile(emails, openProfile.id)}
          unfinished={unfinished.find((work) => work.profileId === openProfile.id)}
          onMakeEmail={() => setMaking(openProfile)}
          showsBrowser={Boolean(browserShown)}
          onChanged={() => refresh()}
        />
      ) : (
        <EmptyRecord
          title="Profile"
          icon={<MonitorIcon aria-hidden />}
          line={profiles.length ? "Click a profile to see it here." : "Make a profile with New profile to see it here."}
          hideLabel="Hide the profile"
        />
      ),
    },
    windows: (
      <>
        {making ? (
          <MakeEmailDialog
            profiles={profiles}
            withEmail={withEmail}
            profileId={making.id}
            onClose={() => setMaking(null)}
            onNewProfile={() => {
              setMaking(null)
              setCreating(true)
            }}
            onStarted={(id) => {
              setMaking(null)
              showBrowser(id)
              void refresh()
            }}
          />
        ) : null}
        <ProfileGroupsDialog
          open={groupsOpen}
          folders={page.folders}
          labels={page.labels}
          onClose={() => setGroupsOpen(false)}
          onChanged={() => refresh()}
        />
        <ConfirmDialog
          open={tagging}
          onOpenChange={(next) => {
            if (!next) {
              setTagging(false)
              setTagText("")
            }
          }}
          title={`Add a tag to ${selected.length} ${selected.length === 1 ? "profile" : "profiles"}?`}
          description="A profile that already has the tag, or already has twenty, is left as it is."
          confirmLabel="Add tag"
          destructive={false}
          loading={busy}
          // Never greyed while the box is empty: a press says what is missing (Polish/14 Part 30).
          onConfirm={async () => {
            if (!tagText.trim()) {
              showErrorToast("Type a tag first.")
              return
            }
            if (await bulk({ action: "tag", ids: selectedIds, tag: tagText })) {
              setTagging(false)
              setTagText("")
            }
          }}
        >
          <div className="grid gap-2 pt-4">
            <Label htmlFor="bulk-tag">Tag</Label>
            <Input id="bulk-tag" value={tagText} onChange={(event) => setTagText(event.target.value)} />
          </div>
        </ConfirmDialog>
        <ConfirmDialog
          open={deleteTargets.length > 0}
          onOpenChange={(next) => {
            if (!next) setDeleteTargets([])
          }}
          title={deleteTargets.length === 1 ? `Delete ${deleteTargets[0].name}?` : `Delete ${deleteTargets.length} profiles?`}
          description={[
            deleteTargets.length === 1
              ? "Its cookies and its backups go with it, so every sign-in inside is lost for good."
              : "Their cookies and their backups go with them, so every sign-in inside is lost for good.",
            signedOut ?? "Nothing is signed in inside.",
            "A profile whose browser is open is kept until it is stopped.",
          ].join(" ")}
          confirmLabel={deleteTargets.length === 1 ? "Delete profile" : "Delete profiles"}
          loading={busy}
          onConfirm={() => void remove(deleteTargets)}
        />
      </>
    ),
  })
}
