import type * as React from "react"
import { ExternalLinkIcon, MessageCircleReplyIcon, MessagesSquareIcon, MessageSquareTextIcon, UserIcon, FolderIcon, CalendarIcon } from "lucide-react"

import { InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import type { WaitingAnswer } from "@/components/social/commenting/commenting-types"
import { NetworkIcon } from "@/components/social/network-icon"
import { useEveryProject } from "@/components/social/project-names"
import { ErrorRow } from "@/components/ui/error-row"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import type { Network } from "@/lib/social/networks"

const COLUMNS = ["who", "project", "about", "account", "when", "state"] as const
type Column = (typeof COLUMNS)[number]
const directionFor = (column: Column) => (column === "when" ? "desc" : "asc")

const nameOf = (row: { who: string }) => row.who
const stateOf = (answered: boolean): { label: string; tone: StatusTone } => (answered ? { label: "Answered", tone: "live" } : { label: "To answer", tone: "waiting" })

/**
 * What other people wrote to one of ours, with the box that answers it on the
 * right: Today's replies on X, LinkedIn and Medium, and the posts that name an
 * account on X.
 */
export function AnswersList<Box extends object>({
  name,
  network,
  networkName,
  noun,
  emptyLine,
  rows,
  loading,
  error,
  onRetry,
  search,
  frame,
  windows,
  header,
  work,
  describeError,
  onOpen,
  AnswerBox,
  onChanged,
}: {
  /** What its columns are saved under. Never renamed. */
  name: string
  network: Network
  networkName: string
  noun: { one: string; many: string }
  emptyLine: string
  rows: WaitingAnswer<Box>[]
  loading: boolean
  error: string | null
  onRetry: () => void
  search: { q?: string; open?: string; page?: number; size?: number }
  frame: CrmFrame
  windows: React.ReactNode
  header: Pick<React.ComponentProps<typeof PageList>, "tabs" | "filter" | "view" | "primary" | "menuItems" | "projectMenu" | "notice">
  work: RecordWork
  describeError: (error: unknown) => string
  /** Opens what it answers. */
  onOpen: (to: NonNullable<WaitingAnswer<Box>["opens"]>, projectId: string) => void
  AnswerBox: React.ComponentType<Box & { onChanged: () => Promise<void> }>
  onChanged: () => Promise<void>
}) {
  const everyProject = useEveryProject()
  const setListSearch = useListSearchNavigate()
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>(name, COLUMNS, { sort: "when", direction: "desc" }, directionFor)
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const found = sortRows(
    rows.filter((row) => !needle || `${row.who}\n${row.text}\n${row.about}\n${row.account}`.toLowerCase().includes(needle)),
    { sort, direction },
    {
      who: (row) => row.who.toLowerCase(),
      project: (row) => row.projectName.toLowerCase(),
      about: (row) => row.about.toLowerCase(),
      account: (row) => row.account.toLowerCase() || "~",
      when: (row) => (row.postedAt ? new Date(row.postedAt).getTime() : 0),
      state: (row) => (row.answered ? 1 : 0),
    }
  )
  const openRow = rows.find((row) => row.id === search.open) ?? null
  const { list, shown, pager } = useLocalList({
    noun,
    rows: found,
    nameOf,
    search,
    known: loading || openRow !== null,
    filterKey: `${name}|${q}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError,
  })
  const actionsOf = (row: WaitingAnswer<Box>): RecordAction[] => {
    const { opens, url } = row
    return [
      ...(opens ? [{ tick: "ours", label: "sent" in opens ? "Show what it answers" : "Show your post", short: "Yours", icon: MessageSquareTextIcon, primary: true, act: () => onOpen(opens, row.projectId) }] : []),
      ...(url ? [{ tick: "open", label: `Open on ${networkName}`, short: "Open", icon: ExternalLinkIcon, act: () => void window.open(url, "_blank", "noopener,noreferrer") }] : []),
    ]
  }
  const shownRow = rows.find((row) => row.id === list.openId) ?? null
  const title = noun.one[0].toUpperCase() + noun.one.slice(1)

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows,
    middle: (
      <PageList<WaitingAnswer<Box>, Column>
        {...header}
        name={name}
        list={list}
        rows={shown}
        search={{ value: q, label: `Search these ${noun.many} by their words, writer or account` }}
        main={{ key: "who", label: "From", cell: (row) => ({ name: row.who, line: row.text }) }}
        columns={[
          ...(everyProject
            ? [{ key: "project" as const, label: "Project", className: "hidden md:hidden @3xl:table-cell", cellClassName: "max-w-32", cell: (row: WaitingAnswer<Box>) => <span className="block truncate">{row.projectName}</span> }]
            : []),
          { key: "about", label: "Under", className: "hidden md:hidden @2xl:table-cell", cellClassName: "max-w-52", cell: (row) => <span className="block truncate">{row.about || "Names you"}</span> },
          { key: "account", label: "Account", className: "hidden md:hidden @2xl:table-cell", cellClassName: "max-w-32", cell: (row) => <span className="block truncate">{row.account || "Account gone"}</span> },
          { key: "when", label: "When", className: "hidden md:hidden @lg:table-cell", cell: (row) => <When at={row.postedAt} never="Unknown" /> },
          { key: "state", label: "Status", cell: (row) => <StatusLabel tone={stateOf(row.answered).tone}>{stateOf(row.answered).label}</StatusLabel> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        rowIcons={[]}
        // Answered one at a time, in words.
        bulk={null}
        instead={error ? <ErrorRow message={`The ${noun.many} could not be read. ${error}`} onRetry={onRetry} className="p-4" /> : undefined}
        empty={loading ? null : needle && rows.length ? <NoMatches words={q} noun={noun.many} onClear={() => setListSearch({ q: undefined, page: undefined })} /> : <InView>{emptyLine}</InView>}
        pager={pager}
      />
    ),
    right: {
      label: title,
      showLabel: `Show the ${noun.one} and your answer`,
      content: shownRow ? (
        <AnswerRecord key={shownRow.id} network={network} noun={noun} row={shownRow} actions={actionsOf(shownRow)} AnswerBox={AnswerBox} onChanged={onChanged} />
      ) : loading ? null : (
        <EmptyRecord title={title} icon={<NetworkIcon network={network} />} line={needle && rows.length ? NO_MATCH_LINE : `A ${noun.one} opens here, with a box to answer it.`} hideLabel={`Hide the ${noun.one}`} />
      ),
    },
  })
}

function AnswerRecord<Box extends object>({
  network,
  noun,
  row,
  actions,
  AnswerBox,
  onChanged,
}: {
  network: Network
  noun: { one: string }
  row: WaitingAnswer<Box>
  actions: RecordAction[]
  AnswerBox: React.ComponentType<Box & { onChanged: () => Promise<void> }>
  onChanged: () => Promise<void>
}) {
  const everyProject = useEveryProject()
  const state = stateOf(row.answered)
  return (
    <RecordFrame
      avatar={<NetworkIcon network={network} />}
      title={row.who}
      status={{ label: state.label, dot: STATUS_DOT[state.tone] }}
      hideLabel={`Hide the ${noun.one}`}
      body={
        <>
          <RecordDetails storageId="content-waiting-answer-details">
            <PropertyRows>
              {everyProject ? <PropertyFact icon={<FolderIcon />} label="Project" value={row.projectName} /> : null}
              <PropertyFact icon={<UserIcon />} label="Account" value={row.account || "Account gone"} tone={row.account ? "plain" : "empty"} />
              <PropertyFact icon={<MessagesSquareIcon />} label="Under" value={row.about || "A post that names you"} tone={row.about ? "plain" : "empty"} tip={row.about || undefined} />
              <PropertyFact icon={<CalendarIcon />} label="Posted" value={row.postedAt ? <PropertyDate value={row.postedAt} time /> : "Unknown"} tone={row.postedAt ? "plain" : "empty"} />
            </PropertyRows>
          </RecordDetails>
          <PanelCard icon={<MessageCircleReplyIcon />} storageId="content-waiting-answer-box" title="Your answer">
            {row.box ? <AnswerBox {...row.box} onChanged={onChanged} /> : <p className="text-sm text-muted-foreground">The account it was written to is no longer in Content, so it can&apos;t be answered from here.</p>}
          </PanelCard>
        </>
      }
      footer={actions.length ? <RecordFooter kind="content-waiting-answer" defaults={["ours", "open"]} label={`More for this ${noun.one}`} actions={actions} /> : undefined}
    />
  )
}
