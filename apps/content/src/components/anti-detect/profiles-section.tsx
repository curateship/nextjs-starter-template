import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { ExternalLinkIcon, FolderCogIcon, Loader2Icon, MailPlusIcon, MonitorIcon, PlusIcon, SquareIcon } from "lucide-react"

import { When } from "@/components/content-app/when"
import { EmailTaskStrip, TypeCodeButton } from "@/components/anti-detect/email-task-strip"
import { MakeEmailDialog } from "@/components/anti-detect/make-email-dialog"
import { emailsOnProfile } from "@/components/anti-detect/profile-mail-cards"
import { ProfileRecord } from "@/components/anti-detect/profile-record"
import { BrowserPanel } from "@/components/browser/browser-panel"
import { NewProfileDropdown } from "@/components/browser/profile-dialog"
import { ProfileGroupsDialog } from "@/components/browser/profile-groups-dialog"
import { ProxyGradeBadge } from "@/components/browser/proxy-grade-badge"
import { ProxyTestBadge } from "@/components/browser/proxy-test-badge"
import { bulkSorting } from "@/components/content-app/bulk-sorting"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { groupOptions, useListFilters } from "@/components/content-app/list-filters"
import { useLocalList } from "@/components/content-app/local-list"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { Chip, CrmWideRow } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import type { RecordAction } from "@/components/shared/record-footer"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, duplicateAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { ErrorRow } from "@/components/ui/error-row"
import { profilesWithEmail } from "@/lib/account-emails/words"
import type { ProjectReach } from "@/lib/anti-detect/project-reach"
import { browserWords } from "@/lib/anti-detect/rows"
import { BACK_TO_LIST, NO_GROUP, type AntiDetectSearch } from "@/lib/anti-detect/search"
import type { EmailView, UnfinishedEmail } from "@/lib/api/account-emails"
import {
  changeProfiles,
  copyProfile,
  getProfileErrorMessage,
  loadProfilesPage,
  openCheckPage,
  profileJob,
  removeProfiles,
  type BulkProfileAction,
  type ProfileRow,
  type ProfilesPage,
} from "@/lib/api/browser/profiles"
import { GRADE_RANK } from "@/lib/browser/proxy-quality"
import { LABEL_DOT } from "@/lib/browser/sorting"
import { deleteSignOutWords, signedInWords } from "@/lib/browser/wording"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const COLUMNS = ["name", "proxy", "grade", "test", "browser", "accounts", "lastRan"] as const
type Column = (typeof COLUMNS)[number]

const NOUN = { one: "profile", many: "profiles" }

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
 * The Anti Detect dashboard's Profiles: every isolated browser with its
 * proxy, whether it is open, who is signed in inside it and when it last ran,
 * in the shared list (`RecordsList`).
 *
 * - **The header's ⋮** holds Folders and labels. Ticked rows move to a folder,
 *   take a label or a tag, or are deleted.
 * - **A row's icons** open its browser, or show it while it runs, and delete it.
 * - **Right:** the open profile (`ProfileRecord`), which offers what its row does.
 * - **The live browser** takes the list's place in the middle (`BrowserPanel`),
 *   with a back arrow, and is in the address as `?browser=`. Opened from an
 *   email (`?fromEmail=`), the arrow goes back to that email. An email being
 *   made in it has a strip of its own over the picture (`EmailTaskStrip`).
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
  creating,
  onCreating,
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
  /** New profile's form, which the left panel's + and Make an email open too. */
  creating: boolean
  onCreating: (open: boolean) => void
  frame: CrmFrame
}) {
  const router = useRouter()
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  // Its own copy, read again while a browser changes; a new read of the route replaces it.
  const [page, setPage] = useSyncedDraft(initial)
  const [error, setError] = React.useState<string | null>(null)
  const profiles = page.profiles
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>(
    "content-profiles",
    COLUMNS,
    { sort: "name", direction: "asc" },
    (column) => (column === "lastRan" ? "desc" : "asc")
  )
  const [groupsOpen, setGroupsOpen] = React.useState(false)
  // The profile Make an email was started from.
  const [making, setMaking] = React.useState<ProfileRow | null>(null)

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
  const openProfile = profiles.find((profile) => profile.id === search.open) ?? null

  const filterKey = `${q}|${search.profileEmail}|${search.folder}|${search.label}|${search.tag}|${reach ? [...reach.profiles].join(",") : ""}`
  const work = useRecordWork({ describeError: getProfileErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf: (profile) => profile.name,
    search,
    known: openProfile !== null,
    filterKey,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getProfileErrorMessage,
  })
  const filters = useListFilters({
    list: "profiles",
    search,
    clears: { project: undefined },
    fresh: initial,
    describeError: getProfileErrorMessage,
    filters: [
      { key: "profileEmail", label: "Email", any: "All profiles", options: [["none", "None"]] },
      { key: "folder", label: "Folder", any: "All folders", options: groupOptions(NO_GROUP, "No folder", page.folders) },
      { key: "label", label: "Label", any: "All labels", options: groupOptions(NO_GROUP, "No label", page.labels) },
      ...(tags.length ? [{ key: "tag", label: "Tag", any: "All tags", options: tags.map((tag): [string, string] => [tag, tag]) }] : []),
    ],
  })

  // A step of its own in the history, so the browser's Back button returns to the list.
  const showBrowser = (id: string) =>
    void navigate({ to: ".", search: (previous: Record<string, unknown>) => ({ ...previous, open: id, browser: id, fromEmail: undefined }) })
  const browserShown = openProfile && search.browser === openProfile.id ? openProfile : null
  const cameFrom = browserShown ? emails.find((email) => email.id === search.fromEmail) : undefined

  /** One thing done to a profile. A refusal is said and leaves everything as it was. */
  async function run(job: () => Promise<unknown>) {
    try {
      await job()
    } catch (failure) {
      showErrorToast(getProfileErrorMessage(failure))
    }
  }

  const openBrowser = (profile: ProfileRow) =>
    run(async () => {
      // The job is written before the browser shows, so its panel's first read
      // already says "opening" rather than "not running".
      if (profile.browser === "stopped") await profileJob(profile.id, "open")
      showBrowser(profile.id)
      await refresh()
    })

  const restart = (profile: ProfileRow) =>
    run(async () => {
      await profileJob(profile.id, "restart")
      await refresh()
    })

  /** What one of those pages sees, read by a person in the profile's own window (Proxy quality, part 22). */
  const openPage = (profile: ProfileRow, which: "whoer" | "browserleaks") =>
    run(async () => {
      await openCheckPage(profile.id, which)
      showBrowser(profile.id)
    })

  /** Sets one thing on the ticked rows. */
  const sortTicked = async (action: BulkProfileAction) => {
    const { done, skipped } = await changeProfiles(action)
    return { done, same: [], kept: skipped.map((id) => ({ id, reason: "it is gone already" })) }
  }

  const deleteThese = (targets: ProfileRow[], title: string) => {
    const signedOut = deleteSignOutWords(targets.flatMap((profile) => profile.accounts))
    const ids = targets.map((profile) => profile.id)
    return deleteAction({
      confirmLabel: targets.length === 1 ? "Delete profile" : "Delete profiles",
      title,
      description: [
        targets.length === 1
          ? "Its cookies and its backups go with it, so every sign-in inside is lost for good."
          : "Their cookies and their backups go with them, so every sign-in inside is lost for good.",
        signedOut ?? "Nothing is signed in inside.",
        "A profile whose browser is open is kept until it is stopped.",
      ].join(" "),
      describeError: getProfileErrorMessage,
      work: () =>
        list.changeMany(
          ids,
          async () => {
            const { kept } = await removeProfiles(ids)
            const stays = new Set(kept.map((one) => one.id))
            return {
              done: ids.filter((id) => !stays.has(id)),
              same: [],
              kept: kept.map(({ id, reason }) => ({ id, reason: reason === "its browser is open" ? "its browser is open, so stop it first" : reason.replace(/\.$/, "") })),
            }
          },
          { leave: true, could: "could not be deleted" }
        ),
    })
  }

  /** What can be done to a profile, from its row and its own footer. */
  const actionsOf = (profile: ProfileRow): RecordAction[] => [
    {
      tick: "browser",
      label: profile.browser === "stopped" ? "Open browser" : "Show browser",
      short: "Browser",
      icon: MonitorIcon,
      primary: true,
      busy: (profile.browser === "opening" || profile.closing) && !profile.waitingForProgram,
      act: () => (profile.browser === "stopped" ? void openBrowser(profile) : showBrowser(profile.id)),
    },
    // Not for an open the stopped browser program has not started: its panel has Stop waiting instead.
    ...(profile.browser !== "stopped" && !profile.closing && !profile.waitingForProgram
      ? [
          {
            tick: "stop",
            label: "Stop the browser",
            short: "Stop",
            icon: SquareIcon,
            act: () =>
              void run(async () => {
                await profileJob(profile.id, "close")
                await refresh()
              }),
          },
          { tick: "whoer", label: "Open whoer.net", icon: ExternalLinkIcon, act: () => void openPage(profile, "whoer") },
          { tick: "browserleaks", label: "Open browserleaks", icon: ExternalLinkIcon, act: () => void openPage(profile, "browserleaks") },
        ]
      : []),
    { tick: "email", label: "Make an email", short: "Make email", icon: MailPlusIcon, act: () => setMaking(profile) },
    duplicateAction(
      () =>
        void run(async () => {
          const { id } = await copyProfile(profile.id)
          await refresh()
          list.open(id)
        })
    ),
    deleteThese([profile], `Delete ${profile.name}?`),
  ]

  const ticked = profiles.filter((profile) => list.ticked.includes(profile.id))
  const tickedIds = list.ticked
  const narrowed = Boolean(q.trim() || filters.count || reach)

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
    <RecordsList<ProfileRow, Column>
      name="anti-detect-profiles"
      list={list}
      rows={shown}
      heading={{ icon: MonitorIcon, label: "Profiles" }}
      search={{ value: q, label: "Search profiles by name, notes, tag or who is signed in" }}
      filter={filters.filter}
      view={filters.view}
      primary={
        <NewProfileDropdown
          open={creating}
          onOpenChange={onCreating}
          page={page}
          onSaved={async (id) => {
            await refresh()
            list.open(id)
          }}
          trigger={
            <DashboardToolbarButton type="button">
              <PlusIcon className="size-4" />
              <span className="@max-3xl:sr-only">New profile</span>
            </DashboardToolbarButton>
          }
        />
      }
      menuItems={[{ label: "Folders and labels", icon: <FolderCogIcon className="size-4" />, onClick: () => setGroupsOpen(true) }]}
      above={
        error ? (
          <CrmWideRow>
            <ErrorRow message={error} onRetry={() => void refresh()} />
          </CrmWideRow>
        ) : undefined
      }
      main={{
        key: "name",
        label: "Profile",
        cell: (profile) => {
          const label = page.labels.find((one) => one.id === profile.labelId)
          const folder = page.folders.find((one) => one.id === profile.folderId)
          return {
            lead: <MonitorIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />,
            name: profile.name,
            children: (
              <>
                {label ? (
                  <Chip className="shrink-0 gap-1.5 whitespace-nowrap">
                    <span aria-hidden className={`size-1.5 rounded-full ${LABEL_DOT[label.color] ?? LABEL_DOT.slate}`} />
                    {label.name}
                  </Chip>
                ) : null}
                {folder ? (
                  <Chip muted className="hidden shrink-0 whitespace-nowrap @2xl:inline-flex">
                    {folder.name}
                  </Chip>
                ) : null}
              </>
            ),
          }
        },
      }}
      // Every column after the name is as wide as its words (`TIGHT_COLUMN`). The room that frees goes to Proxy and
      // Signed in (`WORDS_WHOLE`).
      columns={[
        {
          key: "proxy",
          label: "Proxy",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @xl:table-cell"),
          cell: (profile) =>
            profile.proxy ? (
              // The name alone: its grade and its last test have their own columns, as on Proxies.
              <span className={cn(WORDS_WHOLE, "block")}>{profile.proxy.label || profile.proxy.host}</span>
            ) : (
              <span className="text-muted-foreground">This computer</span>
            ),
        },
        // The proxy's grade and its last test, as Proxies draws them. None on "This computer".
        {
          key: "grade",
          label: "Grade",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @2xl:table-cell"),
          cell: (profile) => (profile.proxy ? <ProxyGradeBadge grade={profile.proxy.grade} reasons={profile.proxy.gradeReasons} /> : <NoneCell />),
        },
        {
          key: "test",
          label: "Test",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @3xl:table-cell"),
          cell: (profile) => (profile.proxy ? <ProxyTestBadge result={profile.proxy.lastTestResult} compact /> : <NoneCell />),
        },
        {
          key: "browser",
          label: "Browser",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @lg:table-cell"),
          cellClassName: "whitespace-nowrap",
          cell: (profile) =>
            (profile.closing || profile.browser === "opening") && !profile.waitingForProgram ? (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Loader2Icon className="size-3.5 animate-spin" />
                {browserWords(profile)}
              </span>
            ) : (
              <span className={profile.browser === "open" ? undefined : "text-muted-foreground"}>{browserWords(profile)}</span>
            ),
        },
        {
          key: "accounts",
          label: "Signed in",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @3xl:table-cell"),
          cell: (profile) =>
            profile.accounts.length ? <span className={cn(WORDS_WHOLE, "block")}>{profile.accounts.map(signedInWords).join(", ")}</span> : <NoneCell />,
        },
        {
          key: "lastRan",
          label: "Last ran",
          className: cn(TIGHT_COLUMN, "hidden md:hidden @4xl:table-cell"),
          cellClassName: "text-muted-foreground",
          cell: (profile) => <When at={profile.lastRanAt} />,
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={usualSort}
      onSortReset={resetSort}
      actions={actionsOf}
      rowIcons={["browser"]}
      bulk={{
        picks: bulkSorting({
          folders: page.folders,
          labels: page.labels.map((one) => ({ ...one, dot: LABEL_DOT[one.color] ?? LABEL_DOT.slate })),
          onFolder: (folderId) => list.change(() => sortTicked({ action: "folder", ids: tickedIds, folderId })),
          onLabel: (labelId) => list.change(() => sortTicked({ action: "label", ids: tickedIds, labelId })),
          onTag: (tag) => list.changeMany(tickedIds, () => sortTicked({ action: "tag", ids: tickedIds, tag })),
          these: list.these,
          tagTip: "A profile that already has the tag, or already has twenty, is left as it is.",
          describeError: getProfileErrorMessage,
        }),
        actions: [deleteThese(ticked, `Delete ${list.these}?`)],
      }}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="profiles" onClear={filters.clearAll} />
        ) : (
          // The line names New profile, so it carries it: on a phone the header's button is "+" alone.
          <InView>
            <EmptyLine
              line="No browser profiles yet. Make one with New profile, give it a proxy, and pick it for an account."
              action={<EmptyLineButton label="New profile" onClick={() => onCreating(true)} />}
            />
          </InView>
        )
      }
      pager={pager}
    />
  )

  return frame({
    ids: list.ids,
    // The browser comes to the front on a phone, from the profile's own button too.
    showMiddleFor: `${list.listKey}|${browserShown?.id ?? ""}`,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Profile",
      showLabel: "Show the profile",
      content: openProfile ? (
        <ProfileRecord
          key={openProfile.id}
          profile={openProfile}
          page={page}
          actions={actionsOf(openProfile)}
          onOpenBrowser={() => (openProfile.browser === "stopped" ? void openBrowser(openProfile) : showBrowser(openProfile.id))}
          onRestart={restart}
          emails={emailsOnProfile(emails, openProfile.id)}
          unfinished={unfinished.find((one) => one.profileId === openProfile.id)}
          onMakeEmail={() => setMaking(openProfile)}
          showsBrowser={Boolean(browserShown)}
          onChanged={() => refresh()}
        />
      ) : (
        <EmptyRecord
          title="Profile"
          icon={<MonitorIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "Make a profile with New profile to see it here."}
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
              onCreating(true)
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
      </>
    ),
  })
}
