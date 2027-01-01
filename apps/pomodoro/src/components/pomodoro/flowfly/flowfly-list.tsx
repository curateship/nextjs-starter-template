import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { type LucideIcon, Trash2Icon } from "lucide-react"

import { shortName } from "@/lib/pomodoro/short-name"
import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { EmptyRecord, OpeningRecord } from "@/components/crm/record-frame"
import { AdminMemberRecord } from "@/components/pomodoro/admin-member-record"
import { useFlowflyTab } from "@/components/pomodoro/flowfly/flowfly-context"
import { ActionQuestion } from "@/components/shared/action-question"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { RecordAction } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { NOT_SAVED_YET, readWords, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type Noun, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { flowflyLink, type FlowflySearch, type FlowflyTab, sortOf, usualSortOf } from "@/lib/pomodoro/flowfly-search"

/** One pick in Filter, kept in the address under `key`. */
export type FlowflyFilter = {
  key: string
  label: string
  options: readonly { value: string; label: string }[]
  /** For a filter that always has one picked: the one the list starts on. The others say "Any" while nothing is. */
  usual?: string
  /** Each pick is another list, as on Bans: the search and the sort start again. */
  another?: boolean
}

/** What the shell's list writes itself, such as which ticked rows would not change. Everything else thrown is a code. */
const WRITTEN = [" could not be changed: ", "Nothing changed.", "Nothing was deleted.", NOT_SAVED_YET]

/** Address words that say where the list is, not what is in it. */
const PLACE_WORDS = new Set(["section", "list", "open", "member", "sort", "direction", "page", "size"])

/**
 * What a Flowfly list remembers while it shows, over the shell's
 * `useRecordsList`. Two things are Flowfly's own:
 *
 * - **A member in place of the row.** A name clicked anywhere opens that
 *   person on the right (`?member=`) and the list keeps its place. A click on
 *   a row goes back to the row.
 * - **A record that isn't on the page.** A link can name one past the first
 *   page or outside the filters, and `read` fetches it by its id.
 */
export function useFlowflyList<Row extends { id: string }>({
  noun,
  rows,
  nameOf,
  read,
  tickable,
  describeError: describeCode,
}: {
  noun: Noun
  rows: readonly Row[]
  /** What a row is called in a question or a refusal. */
  nameOf: (row: Row) => string
  /** Left out for a list that is always whole. */
  read?: (id: string) => Promise<Row | null>
  tickable?: string[]
  describeError: (error: unknown) => string
}) {
  const { tab, search, loaded, onChanged } = useFlowflyTab()
  const navigate = useNavigate()
  const order = sortOf(tab, search)
  const filterKey = JSON.stringify(
    Object.entries(search)
      .filter(([key]) => !PLACE_WORDS.has(key))
      .sort(([a], [b]) => a.localeCompare(b))
  )
  const describeError = React.useCallback(
    (error: unknown) => {
      const message = error instanceof Error ? error.message : ""
      return WRITTEN.some((words) => message.includes(words)) ? message : describeCode(error)
    },
    [describeCode]
  )
  const work = useRecordWork({ describeError, refresh: onChanged })
  const list = useRecordsList({
    noun,
    rows: rows.map((row) => ({ id: row.id, name: nameOf(row) })),
    tickable,
    openId: search.open,
    filterKey,
    listKey: [filterKey, order.sort, order.direction, search.page, search.size].join("|"),
    work,
    describeError,
  })

  // Rows ticked on another page are still counted in what a question says.
  const seen = React.useRef(new Map<string, Row>())
  React.useEffect(() => {
    for (const row of rows) seen.current.set(row.id, row)
  })

  const here = rows.find((row) => row.id === search.open)
  const away = useLoad(
    async () => (search.open && !here && read ? { id: search.open, row: await read(search.open) } : null),
    describeError,
    { keys: [search.open, Boolean(here), loaded] }
  )
  const answer = away.data?.id === search.open ? away.data : null

  const [front, setFront] = React.useState<string>()
  const openFromMember = (id: string) => {
    setFront(id)
    void navigate({
      to: ".",
      search: (previous: Record<string, unknown>) => {
        const { member: _member, ...rest } = previous
        return { ...rest, open: id }
      },
    })
  }

  return {
    search,
    work,
    describeError,
    rows,
    nameOf,
    list: {
      ...list,
      open: search.member ? openFromMember : list.open,
      openId: search.member ? undefined : list.openId,
    },
    openRow: here ?? answer?.row ?? undefined,
    opening: { error: away.error, retry: away.retry, gone: Boolean(answer && !answer.row) || Boolean(search.open && !here && !read) },
    showRightFor: search.member ?? (front && front === search.open ? front : list.showRightFor),
    /** The rows behind these ids, the ones seen on other pages too. */
    rowsOf: (ids: readonly string[]) => ids.flatMap((id) => seen.current.get(id) ?? []),
  }
}

type ListProps<Row extends { id: string }, Sort extends string> = React.ComponentProps<typeof RecordsList<Row, Sort>>

/**
 * One Flowfly list and its open record, drawn with the shell's `RecordsList`.
 * A list hands over its columns, its filters, what can be done to a row and
 * how its record looks.
 */
export function FlowflyList<Row extends { id: string }, Sort extends string>({
  state,
  title,
  icon: Icon,
  total,
  pageSize,
  searchLabel,
  filters = [],
  narrowed,
  words = [],
  actions,
  record,
  empty,
  tabs,
  ...rest
}: {
  state: ReturnType<typeof useFlowflyList<Row>>
  /** "Group", for a phone's way back and the right panel with nothing in it. */
  title: string
  icon: LucideIcon
  /** Left out for a list with no pages. */
  total?: number
  pageSize?: number
  /** "Search groups by name or owner". Null for a list with no search. */
  searchLabel: string | null
  filters?: readonly FlowflyFilter[]
  /** Only one person's or one project's, from a link: "Only Sarah". */
  narrowed?: { words: string; clear: Record<string, undefined> } | null
  /** The columns that start from A. The rest start with the newest or the most. */
  words?: readonly Sort[]
  actions?: ListProps<Row, Sort>["actions"]
  record: (row: Row) => React.ReactNode
  /** Said while the list has nothing and no filter is on: "No groups yet." */
  empty: string
} & Pick<ListProps<Row, Sort>, "main" | "columns"> &
  Partial<Pick<ListProps<Row, Sort>, "bulk" | "primary" | "view" | "menuItems" | "grid" | "onOrder" | "notice" | "body" | "tabs" | "rowIcons">>) {
  const { tab, search, frame } = useFlowflyTab()
  const { list, openRow, opening } = state
  const setListSearch = useListSearchNavigate()
  const usual = usualSortOf(tab, search)
  const order = sortOf(tab, search)
  const sort = (order.sort ?? "") as Sort
  const onSort = useListSort<Sort>({ sort, direction: order.direction }, (column) => (words.includes(column) ? "asc" : "desc"))
  const q = search.q ?? ""
  const page = search.page ?? 1

  // The last row of the last page was deleted, so the page is gone.
  const lastPage = total === undefined || !pageSize ? 1 : Math.max(1, Math.ceil(total / pageSize))
  React.useEffect(() => {
    if (total && page > lastPage) setListSearch({ page: lastPage > 1 ? lastPage : undefined })
  }, [total, page, lastPage, setListSearch])

  const on = filters.filter((filter) => search[filter.key] !== undefined && search[filter.key] !== filter.usual)
  const count = on.length + (narrowed ? 1 : 0)
  const noFilters = {
    ...Object.fromEntries(filters.map((filter) => [filter.key, undefined])),
    ...narrowed?.clear,
    page: undefined,
  }
  const pick = (filter: FlowflyFilter, value: string | undefined) =>
    setListSearch({
      ...(filter.another ? { q: undefined, sort: undefined, direction: undefined, open: undefined } : {}),
      [filter.key]: value,
      page: undefined,
    })
  const nothingMatches = Boolean(q.trim() || count)
  const label = title.toLowerCase()

  const middle = (
    <RecordsList<Row, Sort>
      {...rest}
      name={`flowfly-${tab}`}
      list={list}
      rows={state.rows}
      tabs={tabs ?? <ListTabs value={tab} />}
      search={searchLabel ? { value: q, label: searchLabel } : null}
      filter={
        filters.length || narrowed ? (
          <FilterPopover contentClassName="w-60" count={count} onClear={() => setListSearch(noFilters)} save={null}>
            {filters.map((filter) =>
              filter.usual === undefined ? (
                <FilterChoice
                  key={filter.key}
                  id={`flowfly-${tab}-${filter.key}`}
                  label={filter.label}
                  value={search[filter.key] as string | undefined}
                  all="Any"
                  options={filter.options}
                  onPick={(value) => pick(filter, value)}
                />
              ) : (
                <AlwaysPicked
                  key={filter.key}
                  id={`flowfly-${tab}-${filter.key}`}
                  label={filter.label}
                  value={(search[filter.key] as string | undefined) ?? filter.usual}
                  options={filter.options}
                  onPick={(value) => pick(filter, value === filter.usual ? undefined : value)}
                />
              )
            )}
            {narrowed ? <p className="text-sm text-muted-foreground">{narrowed.words}</p> : null}
          </FilterPopover>
        ) : undefined
      }
      sort={sort}
      direction={order.direction}
      onSort={onSort}
      usualSort={{ sort: (usual.sort ?? "") as Sort, direction: usual.direction }}
      actions={actions}
      empty={
        nothingMatches ? (
          <NoMatches words={q} noun={list.noun.many} onClear={() => setListSearch({ q: undefined, ...noFilters })} />
        ) : (
          empty
        )
      }
      pager={total === undefined || !pageSize ? null : { page, pageSize, total }}
    />
  )

  let content: React.ReactNode
  if (search.member) content = <AdminMemberRecord key={search.member} userId={search.member} />
  else if (openRow && (state.rows.length || !nothingMatches)) content = record(openRow)
  else if (search.open && (state.rows.length || !nothingMatches))
    content = (
      <OpeningRecord
        key={search.open}
        title={title}
        icon={<Icon aria-hidden />}
        noun={label}
        error={opening.error}
        onRetry={opening.retry}
        gone={opening.gone}
        onGone={list.skip}
      />
    )
  else
    content = (
      <EmptyRecord title={title} icon={<Icon aria-hidden />} line={nothingMatches ? NO_MATCH_LINE : empty} hideLabel={`Hide the ${label}`} />
    )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: state.showRightFor,
    middle,
    right: { label: search.member ? "Member" : title, showLabel: search.member ? "Show the member" : `Show the ${label}`, content },
  })
}

/** A filter with one always picked, such as which of Bans' three lists shows. */
function AlwaysPicked({
  id,
  label,
  value,
  options,
  onPick,
}: {
  id: string
  label: string
  value: string
  options: FlowflyFilter["options"]
  onPick: (value: string) => void
}) {
  return (
    <FilterRow id={id} label={label}>
      <Select value={value} onValueChange={onPick}>
        <SelectTrigger id={id} className="h-8 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterRow>
  )
}

/** A list narrowed to one member, by a link from their record. The name is read off a row. */
export function onlyPerson(id: unknown, name: string | null | undefined, key: "user" | "person" = "user") {
  return id ? { words: `Only ${name ?? "one member"}`, clear: { [key]: undefined } } : null
}

/** What `deletesOf` is told about a list's delete. */
type Deletes<Row> = {
  run: (ids: string[]) => Promise<{ deleted: string[]; skipped: string[] }>
  /** What goes with these and what stays. `count` is more than the rows when one of them was never on screen. */
  describe: (rows: readonly Row[], count: number) => string | Promise<string>
  /** What its tick in the footer is saved under. */
  tick?: string
  /** "Delete", and what the button and the question start with. */
  label?: string
  icon?: LucideIcon
  /** The question, where "Delete Deep work?" doesn't read right. `names` is one name or "3 cheers". */
  ask?: (names: string, count: number) => string
  /** For an act that is no delete, such as Unban: why a row can be left as it was. */
  kept?: string
  /** Off for an act that can be undone. */
  destructive?: boolean
}

/** A list's delete: the one for a row and its record, and the one for the ticked rows. Each question names what it is about. */
export function deletesOf<Row extends { id: string }>(
  { list, rowsOf, nameOf, describeError }: ReturnType<typeof useFlowflyList<Row>>,
  { run, describe, tick = "delete", label = "Delete", icon = Trash2Icon, ask = (names) => `${label} ${names}?`, kept, destructive = true }: Deletes<Row>
) {
  const work = (ids: string[]) => async () => {
    if (kept === undefined) {
      return list.deleteMany(async () => {
        const { deleted, skipped } = await run(ids)
        return { done: deleted, kept: skipped }
      })
    }
    return list.changeMany(
      ids,
      async () => {
        const { deleted, skipped } = await run(ids)
        return { done: deleted, same: [], kept: skipped.map((id) => ({ id, reason: kept })) }
      },
      { leave: true }
    )
  }
  const action = { tick, label, icon, destructive }
  return {
    one: (row: Row): RecordAction => {
      const { words, before } = readWords(async () => describe([row], 1), describeError)
      return {
        ...action,
        before,
        view: (dropdown) => (
          <ActionQuestion
            {...dropdown}
            title={ask(shortName(nameOf(row)), 1)}
            description={words()}
            confirmLabel={label}
            destructive={destructive}
            describeError={describeError}
            work={work([row.id])}
          />
        ),
      }
    },
    /** `ids`: only these of the ticked rows, where some can't be changed. */
    ticked: (ids: string[] = list.ticked) =>
      list.ask({
        ...action,
        title: ask(`${ids.length.toLocaleString()} ${ids.length === 1 ? list.noun.one : list.noun.many}`, ids.length),
        // Read on the click: a row ticked on another page is counted too.
        description: async () => describe(rowsOf(ids), ids.length),
        confirmLabel: label,
        job: work(ids),
      }),
  }
}

/** Opens another Flowfly list, such as one person's tasks. */
export function useFlowflyGo() {
  const navigate = useNavigate()
  return (tab: FlowflyTab, keep?: Partial<FlowflySearch>) => void navigate({ to: "/admin/flowfly", search: flowflyLink(tab, keep) })
}
