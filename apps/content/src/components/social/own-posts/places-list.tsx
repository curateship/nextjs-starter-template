import * as React from "react"
import { AlignLeftIcon, ClockIcon, ExternalLinkIcon, type LucideIcon, PlusIcon, RefreshCwIcon, ScrollTextIcon, XIcon } from "lucide-react"

import { askAction } from "@/components/content-app/ask-action"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import type { ProjectMenuMore } from "@/components/content-app/project-top"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Somewhere a project posts into: an X community, a Medium publication. */
export type Place = {
  id: string
  name: string
  description: string
  url: string
  rules: string
  /** When its rules were last read, or null. */
  readAt: Date | string | null
  /** It is being read now. */
  reading: boolean
  /** The one thing this network knows of each: how many members, or who writes there. */
  fact: { value: string; known: boolean; sort: number | string }
}

const COLUMNS = ["place", "fact", "state", "read"] as const
type Column = (typeof COLUMNS)[number]
const nameOf = (place: Place) => place.name

function stateOf(place: Place): { label: string; tone: StatusTone } {
  if (place.reading) return { label: "Reading", tone: "coming" }
  if (place.rules) return { label: "Rules read", tone: "live" }
  return { label: "No rules yet", tone: "waiting" }
}

/**
 * X's communities and Medium's publications on Promote: one list, with each
 * one's rules on the right, which the AI is given before it writes a post
 * going there.
 */
export function PlacesList({
  name,
  networkName,
  noun,
  icon,
  factLabel,
  rows,
  loading,
  error,
  onRetry,
  search,
  frame,
  windows,
  tabs,
  projectMenu,
  notice,
  work,
  describeError,
  adding,
  read,
  saveRules,
  remove,
  rulesTip,
  removeWords,
}: {
  /** What its columns are saved under. Never renamed. */
  name: string
  networkName: string
  noun: { one: string; many: string }
  icon: LucideIcon
  /** "Members", "Writers". */
  factLabel: string
  rows: Place[]
  loading: boolean
  error: string | null
  onRetry: () => void
  search: { q?: string; open?: string; page?: number; size?: number }
  frame: CrmFrame
  windows: React.ReactNode
  tabs: React.ReactNode
  projectMenu: ProjectMenuMore
  notice?: React.ReactNode
  work: RecordWork
  describeError: (error: unknown) => string
  /** New's one box: the address. `add` returns what it could not do yet, or "". */
  adding: { label: string; placeholder: string; refusal: (address: string) => string | null; add: (address: string) => Promise<string> }
  read: { label: string; job: (id: string) => Promise<unknown> }
  saveRules: (id: string, rules: string) => Promise<unknown>
  remove: (id: string) => Promise<unknown>
  rulesTip: string
  /** What the question says after the name. */
  removeWords: string
}) {
  const setListSearch = useListSearchNavigate()
  const [open, setOpen] = React.useState(false)
  const [address, setAddress] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const id = React.useId()
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>(name, COLUMNS, { sort: "place", direction: "asc" }, (column) => (column === "read" ? "desc" : "asc"))
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const found = sortRows(
    rows.filter((place) => !needle || `${place.name}\n${place.description}`.toLowerCase().includes(needle)),
    { sort, direction },
    {
      place: (place) => place.name.toLowerCase(),
      fact: (place) => place.fact.sort,
      state: (place) => stateOf(place).label,
      read: (place) => (place.readAt ? new Date(place.readAt).getTime() : 0),
    }
  )
  const { list, shown, pager } = useLocalList({
    noun,
    rows: found,
    nameOf,
    search,
    known: loading || rows.some((place) => place.id === search.open),
    filterKey: q,
    sortKey: `${sort}|${direction}`,
    work,
    describeError,
  })
  const title = noun.one[0].toUpperCase() + noun.one.slice(1)
  const Icon = icon
  const refusal = adding.refusal(address)
  const actionsOf = (place: Place): RecordAction[] => [
    { tick: "read", label: read.label, short: "Read", icon: RefreshCwIcon, primary: true, busy: place.reading, act: () => work.act(place.id, () => read.job(place.id)) },
    { tick: "open", label: `Open on ${networkName}`, short: "Open", icon: ExternalLinkIcon, act: () => void window.open(place.url, "_blank", "noopener,noreferrer") },
    askAction({
      tick: "remove",
      label: "Remove from the project",
      short: "Remove",
      icon: XIcon,
      destructive: true,
      title: `Remove ${place.name}?`,
      description: removeWords,
      confirmLabel: `Remove ${noun.one}`,
      describeError,
      work: () => list.deleteMany(async () => {
        await remove(place.id)
        return { done: [place.id], kept: [] }
      }),
    }),
  ]
  const openPlace = rows.find((place) => place.id === list.openId) ?? null

  async function add() {
    setTried(true)
    if (refusal) {
      showErrorToast(refusal)
      return
    }
    setSaving(true)
    try {
      const unread = await adding.add(address.trim())
      setOpen(false)
      setAddress("")
      setTried(false)
      await work.refresh()
      if (unread) showErrorToast(`Added, but not read yet. ${unread}`)
    } catch (failure) {
      showErrorToast(describeError(failure))
    } finally {
      setSaving(false)
    }
  }

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows,
    middle: (
      <PageList<Place, Column>
        name={name}
        list={list}
        rows={shown}
        tabs={tabs}
        search={{ value: q, label: `Search ${noun.many} by name` }}
        primary={
          <NewRecordDropdown label={`New ${noun.one}`} open={open} onOpenChange={setOpen} submitLabel={`Create ${noun.one}`} busy={saving} onSubmit={() => void add()} trigger={
              <Button type="button" className="@max-3xl:size-8 @max-3xl:px-0" aria-label={`New ${noun.one}`}>
                <PlusIcon className="size-4" />
                <span className="@max-3xl:hidden">New {noun.one}</span>
              </Button>
            }>
            <div className="grid gap-2">
              <FieldLabel htmlFor={id}>{adding.label}</FieldLabel>
              <Input id={id} value={address} aria-invalid={(tried && refusal !== null) || undefined} placeholder={adding.placeholder} onChange={(event) => setAddress(event.target.value)} />
            </div>
          </NewRecordDropdown>
        }
        projectMenu={projectMenu}
        notice={notice}
        main={{
          key: "place",
          label: title,
          cell: (place) => ({ name: place.name, line: place.description || undefined, lead: <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />, narrow: [place.fact.value, stateOf(place).label].join(" · ") }),
        }}
        columns={[
          { key: "fact", label: factLabel, className: "hidden md:hidden @lg:table-cell", cellClassName: "max-w-52 tabular-nums", cell: (place) => <span className={place.fact.known ? "block truncate" : "block truncate text-muted-foreground"}>{place.fact.value}</span> },
          { key: "state", label: "Status", className: "hidden md:hidden @md:table-cell", cell: (place) => <StatusLabel tone={stateOf(place).tone}>{stateOf(place).label}</StatusLabel> },
          { key: "read", label: "Last read", className: "hidden md:hidden @2xl:table-cell", cell: (place) => <When at={place.readAt} never="Never" /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={null}
        instead={error ? <ErrorRow message={`The ${noun.many} could not be read. ${error}`} onRetry={onRetry} className="p-4" /> : undefined}
        empty={
          loading ? null : needle && rows.length ? (
            <NoMatches words={q} noun={noun.many} onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>
              <EmptyLine line={`No ${noun.many} yet.`} action={<EmptyLineButton label={`New ${noun.one}`} onClick={() => setOpen(true)} />} />
            </InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: title,
      showLabel: `Show the ${noun.one}`,
      content: openPlace ? (
        <PlaceRecord key={openPlace.id} noun={noun} icon={<Icon aria-hidden />} factLabel={factLabel} place={openPlace} rulesTip={rulesTip} actions={actionsOf(openPlace)} onSaveRules={(rules) => work.work(openPlace.id, () => saveRules(openPlace.id, rules))} describeError={describeError} />
      ) : loading ? null : (
        <EmptyRecord title={title} icon={<Icon aria-hidden />} line={needle && rows.length ? NO_MATCH_LINE : `A ${noun.one} opens here, with its rules for the AI.`} hideLabel={`Hide the ${noun.one}`} />
      ),
    },
  })
}

function PlaceRecord({
  noun,
  icon,
  factLabel,
  place,
  rulesTip,
  actions,
  onSaveRules,
  describeError,
}: {
  noun: { one: string }
  icon: React.ReactNode
  factLabel: string
  place: Place
  rulesTip: string
  actions: RecordAction[]
  onSaveRules: (rules: string) => Promise<unknown>
  describeError: (error: unknown) => string
}) {
  const [rules, setRules] = React.useState(place.rules)
  const [saving, setSaving] = React.useState(false)
  // Rules read again from the network replace the box's words, unless the box was being changed. Worked out while
  // drawing, React's way for state that follows a prop.
  const [shownRules, setShownRules] = React.useState(place.rules)
  if (place.rules !== shownRules) {
    setShownRules(place.rules)
    if (rules === shownRules) setRules(place.rules)
  }
  const id = React.useId()
  const state = stateOf(place)
  return (
    <RecordFrame
      avatar={icon}
      title={place.name}
      status={{ label: state.label, dot: STATUS_DOT[state.tone] }}
      hideLabel={`Hide the ${noun.one}`}
      body={
        <>
          <RecordDetails storageId="content-place-details">
            <PropertyRows>
              <PropertyFact icon={icon} label={factLabel} value={place.fact.value} tone={place.fact.known ? "plain" : "empty"} tip={place.fact.value} />
              <PropertyFact icon={<ClockIcon />} label="Last read" value={place.readAt ? <PropertyDate value={place.readAt} time /> : "Never"} tone={place.readAt ? "plain" : "empty"} />
              {place.description ? (
                <PropertyLong icon={<AlignLeftIcon />} label="About">
                  {place.description}
                </PropertyLong>
              ) : null}
            </PropertyRows>
          </RecordDetails>
          <PanelCard icon={<ScrollTextIcon />} storageId="content-place-rules" title="Rules for the AI" tip={rulesTip}>
            <form
              className="grid gap-3"
              onSubmit={async (event) => {
                event.preventDefault()
                if (rules === place.rules) return
                setSaving(true)
                try {
                  await onSaveRules(rules)
                } catch (failure) {
                  showErrorToast(describeError(failure))
                } finally {
                  setSaving(false)
                }
              }}
            >
              <Textarea id={id} aria-label={`The rules of ${place.name}`} className="min-h-32" value={rules} placeholder="Paste its rules, or click Read again" onChange={(event) => setRules(event.target.value)} />
              {rules === place.rules ? null : (
                <Button type="submit" className="justify-self-end" disabled={saving}>
                  Save changes
                </Button>
              )}
            </form>
          </PanelCard>
        </>
      }
      footer={<RecordFooter kind="content-place" defaults={["read", "open"]} label={`More for this ${noun.one}`} actions={actions} />}
    />
  )
}
