import * as React from "react"
import { AlertTriangleIcon, BriefcaseIcon, CalendarIcon, CheckIcon, CircleDotIcon, ExternalLinkIcon, FolderIcon, InfoIcon, MessageSquareTextIcon, RefreshCwIcon, TargetIcon, UserIcon, UserPlusIcon } from "lucide-react"

import { InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import type { MoreListProps } from "@/components/social/commenting/commenting-types"
import { useEveryProject } from "@/components/social/project-names"
import { Badge } from "@/components/ui/badge"
import { ErrorRow } from "@/components/ui/error-row"
import { acceptLinkedinRequests, getLinkedinErrorMessage, loadLinkedinPeople, readLinkedinPeopleNow, type LinkedinPeople } from "@/lib/api/social/linkedin"
import type { ScopeProject } from "@/lib/content-app/every-project"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useLoad } from "@/lib/hooks/use-load"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { linkedinPersonUrl, type LinkedinConnectStatus, type LinkedinInviteStatus } from "@/lib/social/linkedin/options"
import { showErrorToast } from "@/lib/toast/error-toast"

import { LinkedinConnectForm } from "./linkedin-connect-form"
import { linkedinAccountName } from "./linkedin-words"

/** How often to look again while LinkedIn is being read or a request is on its way. */
const POLL_MS = 5_000

const COLUMNS = ["person", "project", "account", "state", "when"] as const
type Column = (typeof COLUMNS)[number]

/** Which of the list's three parts somebody stands in. */
type Part = "asked" | "viewed" | "sent"
type Person = {
  id: string
  part: Part
  project: ScopeProject
  account: { id: string; handle: string }
  slug: string
  name: string
  headline: string
  fits: string
  note: string
  status: { label: string; tone: StatusTone }
  /** Why it failed. */
  why: string
  at: Date | string | null
  /** What it came from: a comment, or a look at the profile. */
  from: string | null
  canAccept: boolean
  canConnect: boolean
}

const PARTS: { key: Part; label: string }[] = [
  { key: "asked", label: "Requests waiting" },
  { key: "viewed", label: "Viewed your profile" },
  { key: "sent", label: "Requests sent" },
]
const WHEN_WORDS: Record<Part, string> = { asked: "First seen", viewed: "Viewed", sent: "Sent" }

const INVITES: Record<LinkedinInviteStatus, Person["status"]> = {
  waiting: { label: "Waiting for you", tone: "waiting" },
  accepting: { label: "Being accepted", tone: "coming" },
  accepted: { label: "Accepted", tone: "live" },
  failed: { label: "Failed", tone: "wrong" },
}
const CONNECTS: Record<LinkedinConnectStatus, Person["status"]> = {
  waiting: { label: "On its way", tone: "coming" },
  sent: { label: "Sent", tone: "live" },
  failed: { label: "Failed", tone: "wrong" },
}

const nameOf = (person: Person) => person.name
const directionFor = (column: Column) => (column === "when" ? "desc" : "asc")

function peopleOf(project: ScopeProject, data: LinkedinPeople): Person[] {
  const handles = new Map(data.accounts.map((account) => [account.id, account.handle]))
  const base = (row: LinkedinPeople["viewers"][number] | LinkedinPeople["invites"][number] | LinkedinPeople["connects"][number]) => ({
    id: row.id,
    project,
    account: { id: row.account.id, handle: handles.get(row.account.id) ?? row.account.handle },
    slug: row.slug,
    name: row.name || `in/${row.slug}`,
    headline: row.headline,
    fits: row.fits,
  })
  return [
    ...data.invites
      .filter((invite) => invite.status !== "accepted")
      .map((invite): Person => ({
        ...base(invite),
        part: "asked",
        note: invite.note,
        status: INVITES[invite.status],
        why: invite.status === "failed" ? invite.lastError : "",
        at: invite.firstSeenAt,
        from: null,
        canAccept: invite.status === "waiting",
        canConnect: false,
      })),
    ...data.viewers.map((viewer): Person => ({
      ...base(viewer),
      part: "viewed",
      note: "",
      status: viewer.connect ? { ...CONNECTS[viewer.connect], label: `Request ${CONNECTS[viewer.connect].label.toLowerCase()}` } : { label: "Not asked", tone: "quiet" },
      why: "",
      at: viewer.viewedAt,
      from: null,
      canAccept: false,
      canConnect: !viewer.connect,
    })),
    ...data.connects.map((connect): Person => ({
      ...base(connect),
      part: "sent",
      note: connect.note,
      status: CONNECTS[connect.status],
      why: connect.status === "failed" ? connect.lastError : "",
      at: connect.sentAt ?? connect.createdAt,
      from: connect.source === "viewer" ? "They viewed the profile" : "A comment on their post",
      canAccept: false,
      canConnect: false,
    })),
  ]
}

/**
 * LinkedIn's People in Commenting (parts 39, 40 and 41): the requests waiting on
 * the accounts, who viewed their profiles, and the requests they sent, people
 * the project sells to first. Tyler, 22 Oct 2026: nothing is accepted without
 * his click, and a request's note is the AI's, edited before it is sent.
 */
export function LinkedinPeopleList({ frame, tabs, filter, view, windows, search, scope, onChanged }: MoreListProps) {
  const everyProject = useEveryProject()
  const setListSearch = useListSearchNavigate()
  const scopeKey = scope.map((project) => project.id).join(",")
  const read = useLoad(() => Promise.all(scope.map(async (project) => ({ project, data: await loadLinkedinPeople(project.id) }))), getLinkedinErrorMessage, {
    keys: [scopeKey],
    remember: `linkedin-people:${scopeKey}`,
  })
  const { retry } = read
  const work = useRecordWork({
    describeError: getLinkedinErrorMessage,
    refresh: async () => {
      retry()
      await onChanged()
    },
  })
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>("content-linkedin-people", COLUMNS, { sort: "when", direction: "desc" }, directionFor)

  const people = (read.data ?? []).flatMap(({ project, data }) => peopleOf(project, data))
  const accounts = (read.data ?? []).flatMap(({ data }) => data.accounts)
  const perWeek = read.data?.[0]?.data.connectsPerWeek ?? 0
  const moving = accounts.some((account) => account.reading) || people.some((person) => person.status.tone === "coming")
  React.useEffect(() => {
    if (!moving) return
    const timer = setInterval(retry, POLL_MS)
    return () => clearInterval(timer)
  }, [moving, retry])

  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const sorted = sortRows(
    people.filter((person) => !needle || `${person.name}\n${person.headline}\n${person.slug}\n${person.account.handle}`.toLowerCase().includes(needle)),
    { sort, direction },
    {
      person: (person) => person.name.toLowerCase(),
      project: (person) => person.project.name.toLowerCase(),
      account: (person) => person.account.handle.toLowerCase() || "~",
      state: (person) => person.status.label,
      when: (person) => (person.at ? new Date(person.at).getTime() : 0),
    }
  )
  // In the order the headings stand, so the arrow keys walk down the list; people the project sells to first in each.
  const found = PARTS.flatMap(({ key }) => {
    const its = sorted.filter((person) => person.part === key)
    return [...its.filter((person) => person.fits), ...its.filter((person) => !person.fits)]
  })
  const openPerson = people.find((person) => person.id === search.open) ?? null
  const loading = read.data === null && !read.error
  const { list, shown, pager } = useLocalList({
    noun: { one: "person", many: "people" },
    rows: found,
    nameOf,
    tickable: (person) => person.canAccept,
    search,
    known: loading || openPerson !== null,
    filterKey: `people|${scopeKey}|${q}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getLinkedinErrorMessage,
  })
  const shownPerson = people.find((person) => person.id === list.openId) ?? null

  const accept = (ids: readonly string[]) =>
    void work.run(() =>
      list.changeMany(
        [...ids],
        async () => {
          const { skipped } = await acceptLinkedinRequests([...ids])
          const left = new Set(skipped.map((each) => each.id))
          return { done: ids.filter((id) => !left.has(id)), same: [], kept: skipped }
        },
        { could: "could not be accepted" }
      )
    )

  const actionsOf = (person: Person): RecordAction[] => [
    ...(person.canAccept ? [{ tick: "accept", label: "Accept", icon: CheckIcon, primary: true, act: () => accept([person.id]) }] : []),
    ...(person.canConnect
      ? [
          {
            tick: "connect",
            label: `Connect with ${person.name}`,
            short: "Connect",
            icon: UserPlusIcon,
            primary: true,
            view: (dropdown: Parameters<NonNullable<RecordAction["view"]>>[0]) => (
              <LinkedinConnectForm
                {...dropdown}
                accountId={person.account.id}
                accountName={linkedinAccountName(person.account.handle)}
                personName={person.name}
                from={{ viewerId: person.id }}
                onSent={() => work.refresh().then(() => undefined)}
              />
            ),
          },
        ]
      : []),
    { tick: "open", label: "Open on LinkedIn", short: "Open", icon: ExternalLinkIcon, act: () => void window.open(linkedinPersonUrl(person.slug), "_blank", "noopener,noreferrer") },
  ]

  async function readNow() {
    const still = accounts.filter((account) => !account.reading)
    if (!still.length) {
      showErrorToast(accounts.length ? "They are being read already." : "There is no LinkedIn account to read. Add one from a post in To look at.")
      return
    }
    await work.run(async () => {
      for (const account of still) {
        try {
          await readLinkedinPeopleNow(account.id)
        } catch (failure) {
          showErrorToast(`${linkedinAccountName(account.handle)}: ${getLinkedinErrorMessage(failure)}`)
        }
      }
      await work.refresh()
    })
  }

  const notice = accounts.length ? (
    <span className="grid gap-0.5">
      <span>
        Connection requests sent in the last 7 days:{" "}
        {accounts.map((account) => `${linkedinAccountName(account.handle)} ${account.connectsThisWeek} of ${perWeek}${account.reading ? ", being read now" : ""}`).join(" · ")}
      </span>
      {accounts.some((account) => !account.premium && !account.onPhone) ? <span>A free account sees only its last few viewers. Premium shows every one.</span> : null}
    </span>
  ) : undefined

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows,
    middle: (
      <PageList<Person, Column>
        name="content-linkedin-people"
        list={list}
        rows={shown}
        tabs={tabs}
        filter={filter}
        view={view}
        search={{ value: q, label: "Search people by name, job title or account" }}
        menuItems={[{ label: "Read requests and viewers now", icon: <RefreshCwIcon className="size-4" />, onClick: () => void readNow() }]}
        notice={notice}
        groups={PARTS.map(({ key, label }) => ({ key, label, has: (person: Person) => person.part === key }))}
        main={{
          key: "person",
          label: "Person",
          cell: (person) => ({
            name: person.name,
            line: person.headline || undefined,
            narrow: [person.status.label, linkedinAccountName(person.account.handle)].join(" · "),
            children: person.fits ? (
              <Badge variant="secondary" className="shrink-0">
                Sells to
              </Badge>
            ) : null,
          }),
        }}
        columns={[
          ...(everyProject
            ? [{ key: "project" as const, label: "Project", className: "hidden md:hidden @3xl:table-cell", cellClassName: "max-w-32", cell: (person: Person) => <span className="block truncate">{person.project.name}</span> }]
            : []),
          { key: "account", label: "Account", className: "hidden md:hidden @2xl:table-cell", cellClassName: "max-w-32", cell: (person) => <span className="block truncate">{linkedinAccountName(person.account.handle)}</span> },
          { key: "state", label: "Status", className: "hidden md:hidden @md:table-cell", cell: (person) => <StatusLabel tone={person.status.tone}>{person.status.label}</StatusLabel> },
          { key: "when", label: "When", className: "hidden md:hidden @xl:table-cell", cell: (person) => <When at={person.at} never="Unknown" /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={{ actions: [{ tick: "accept", label: "Accept", icon: CheckIcon, act: () => accept(list.ticked) }] }}
        instead={read.error && !read.data ? <ErrorRow message={`The people could not be read. ${read.error}`} onRetry={retry} className="p-4" /> : undefined}
        empty={
          loading ? null : needle && people.length ? (
            <NoMatches words={q} noun="people" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>{accounts.length ? "Nobody yet. Requests and viewers are read once a workday, or with Read requests and viewers now in the ⋮." : "No LinkedIn account here yet. Add one from a post in To look at."}</InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Person",
      showLabel: "Show the person",
      content: shownPerson ? (
        <PersonRecord key={shownPerson.id} person={shownPerson} everyProject={everyProject} actions={actionsOf(shownPerson)} />
      ) : loading ? null : (
        <EmptyRecord title="Person" icon={<UserIcon aria-hidden />} line={needle && people.length ? NO_MATCH_LINE : "A person opens here, with their request or a button to connect."} hideLabel="Hide the person" />
      ),
    },
  })
}

function PersonRecord({ person, everyProject, actions }: { person: Person; everyProject: boolean; actions: RecordAction[] }) {
  return (
    <RecordFrame
      avatar={<UserIcon aria-hidden />}
      title={person.name}
      status={{ label: person.status.label, dot: STATUS_DOT[person.status.tone] }}
      hideLabel="Hide the person"
      body={
        <>
          {person.why ? <RecordNotice>{person.why}</RecordNotice> : null}
          <RecordDetails storageId="content-linkedin-person-details">
            <PropertyRows>
              <PropertyFact icon={<BriefcaseIcon />} label="Job title" value={person.headline || "Unknown"} tone={person.headline ? "plain" : "empty"} tip={person.headline || undefined} />
              {person.fits ? <PropertyFact icon={<TargetIcon />} label="Sells to" value={person.fits} tip="Their job title matches one the project sells to." /> : null}
              {everyProject ? <PropertyFact icon={<FolderIcon />} label="Project" value={person.project.name} /> : null}
              <PropertyFact icon={<UserIcon />} label="Account" value={linkedinAccountName(person.account.handle)} />
              <PropertyFact icon={person.why ? <AlertTriangleIcon /> : <CircleDotIcon />} label="Status" value={person.status.label} tone={person.status.tone === "wrong" ? "wrong" : "plain"} />
              <PropertyFact icon={<CalendarIcon />} label={WHEN_WORDS[person.part]} value={person.at ? <PropertyDate value={person.at} time /> : "Unknown"} tone={person.at ? "plain" : "empty"} />
              {person.from ? <PropertyFact icon={<InfoIcon />} label="After" value={person.from} /> : null}
            </PropertyRows>
          </RecordDetails>
          {person.part === "viewed" ? null : (
            <PanelCard icon={<MessageSquareTextIcon />} storageId="content-linkedin-person-note" title={person.part === "asked" ? "Their note" : "Your note"}>
              <p className={person.note ? "text-sm whitespace-pre-wrap wrap-anywhere" : "text-sm text-muted-foreground"}>{person.note || "No note."}</p>
            </PanelCard>
          )}
        </>
      }
      footer={<RecordFooter kind="content-linkedin-person" defaults={["accept", "connect", "open"]} label="More for this person" actions={actions} />}
    />
  )
}
