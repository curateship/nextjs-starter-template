import { type LinkOptions, useNavigate } from "@tanstack/react-router"
import {
  AlignLeftIcon,
  CalendarClockIcon,
  CalendarPlusIcon,
  CircleDotIcon,
  DollarSignIcon,
  type LucideIcon,
  MailIcon,
  MapIcon,
  RepeatIcon,
  SquareArrowOutUpRightIcon,
  StarIcon,
  StarOffIcon,
} from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { PropertyButton, PropertyDate, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel } from "@/components/shared/status-label"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { changeOneAtATime } from "@/lib/bulk-change"
import type { FeaturedRenewalState } from "@/lib/directory/featured-renewal"
import {
  DEFAULT_SPOT_SORT,
  type FeaturedSpot,
  SPOT_SORTS,
  spotEndsSoon,
  type SpotFilter,
  spotPlanText,
  type SpotSort,
  spotSortDirection,
} from "@/lib/directory/featured-spots"
import { namedMoney } from "@/lib/directory/named-money"
import { formatDate } from "@/lib/format/format-time"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

/** What a dashboard says about one spot, beside what every spot has. */
export type SpotWords = {
  /** Under the name in the list: a role, "For sale", the date. */
  line: string
  /** What is featured, and the link that opens it: "Person". */
  about: { icon: LucideIcon; label: string; link: LinkOptions }
  /** When a running one ends, in the list and in Details, where that isn't a day of its own. */
  ends?: { short: string; long: string }
  /** Where it puts the record first. */
  shows?: string
  /** A monthly spot: where its renewal stands, and when it is next charged. */
  renewal?: { state: FeaturedRenewalState; at: Date }
}

type Search = {
  open?: string
  q?: string
  spots?: Exclude<SpotFilter, "running">
  sort?: string
  direction?: "asc" | "desc"
}

const NO_REFUND = "Nothing is refunded."

const RENEWAL_WORDS: Record<FeaturedRenewalState, string> = {
  on: "Every month",
  cancelled: "Cancelled, runs to the end of the paid month",
  ended: "Stopped",
}

const paidText = (spot: FeaturedSpot) =>
  spot.kind === "admin" || spot.amount === null || !spot.currency ? "Free" : namedMoney(spot.amount, spot.currency)

/**
 * A dashboard's featured spots: Featured listings, people, properties and
 * events (Tyler's polish picks, 31 Dec 2026: "One Featured list" and
 * "Featured lists sit in one place"). It opens from the ⋮ after the main
 * list's tabs. A dashboard says what is featured and where; what a spot is,
 * and what ending one does, is the same on all four.
 *
 * - **Filter** shows the ones running now, or ended ones too.
 * - **A spot ending within a week** has an amber date.
 * - **End the spot** switches an admin's off, or revokes one somebody paid
 *   for. Nothing is refunded, and nobody is emailed.
 */
export function FeaturedSpots<Row extends FeaturedSpot>({
  name,
  tab,
  heading,
  many,
  rows,
  page,
  search,
  frame,
  onChanged,
  wordsOf,
  end,
  describeError,
  none,
}: {
  /** What its columns and its footer are saved under. Never renamed. */
  name: string
  /** Its own tab, for `ListTabs`. */
  tab: string
  /** The first column: "Person". */
  heading: string
  /** "featured people", for the search, Select and an empty list. */
  many: string
  rows: Row[]
  page: { page: number; pageSize: number; total: number }
  search: Search
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
  wordsOf: (row: Row) => SpotWords
  end: (row: Row) => Promise<unknown>
  describeError: (error: unknown) => string
  /** What an empty list says while it shows the running ones. */
  none: string
}) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const spots: SpotFilter = search.spots ?? "running"
  const sort = readOneOf(search.sort, SPOT_SORTS) ?? DEFAULT_SPOT_SORT
  const direction = search.direction ?? spotSortDirection(sort)
  const toggleSort = useListSort<SpotSort>({ sort, direction }, spotSortDirection)
  const openId = search.open
  // The page too: an id alone doesn't say whether it was paid for, so the ticks are this page's.
  const filterKey = [q, spots, page.page, page.pageSize].join("|")
  const work = useRecordWork({ describeError, refresh: onChanged })
  const list = useRecordsList({
    noun: { one: "spot", many: "spots" },
    rows: rows.map(({ id, title }) => ({ id, name: title })),
    tickable: rows.filter((row) => row.running).map((row) => row.id),
    openId,
    filterKey,
    listKey: [filterKey, sort, direction].join("|"),
    work,
    describeError,
  })
  const openRow = rows.find((row) => row.id === openId)
  /** Ends these one by one. One that would not end doesn't stop the rest, and is named. */
  const endAll = (going: Row[]) =>
    list.changeMany(
      going.map((row) => row.id),
      () => changeOneAtATime(going.map((row) => row.id), (id) => end(going.find((row) => row.id === id)!), describeError),
      { leave: spots === "running", could: "could not be ended" }
    )

  const actionsOf = (row: Row): RecordAction[] => {
    if (!row.running) return []
    const { about, renewal } = wordsOf(row)
    return [
      {
        ...deleteAction({
          label: "End the spot",
          title: `End the spot for ${row.title}?`,
          description: [
            "It stops coming first now, and loses its Featured tag.",
            row.kind === "admin"
              ? `Switch Featured on in the ${about.label.toLowerCase()} to put it back.`
              : `${row.buyerEmail ?? "Somebody"} paid for it. ${NO_REFUND}`,
            renewal?.state === "on" ? "The monthly charge stops." : "",
          ]
            .filter(Boolean)
            .join(" "),
          describeError,
          work: () => endAll([row]),
        }),
        tick: "end",
        icon: StarOffIcon,
      },
    ]
  }

  const endsText = (row: Row) => {
    const { ends, renewal } = wordsOf(row)
    if (!row.running) return "Ended"
    if (renewal?.state === "on") return `Renews ${formatDate(renewal.at)}`
    return ends?.short ?? (row.endsAt ? formatDate(row.endsAt) : "Until switched off")
  }
  const endsCell = (row: Row) => {
    if (!row.running) return <StatusLabel tone="quiet">{endsText(row)}</StatusLabel>
    return spotEndsSoon(row, wordsOf(row).renewal?.state === "on") ? <StatusLabel tone="waiting">{endsText(row)}</StatusLabel> : endsText(row)
  }

  const narrowed = Boolean(q.trim())
  const middle = (
    <RecordsList<Row, SpotSort>
      name={name}
      list={list}
      rows={rows}
      tabs={<ListTabs value={tab} />}
      search={{ value: q, label: `Search ${many} by name` }}
      filter={
        <FilterPopover
          contentClassName="w-60"
          count={spots === "running" ? 0 : 1}
          onClear={() => setListSearch({ spots: undefined, page: undefined })}
          save={null}
        >
          <FilterChoice
            id={`${name}-spots`}
            label="Show"
            value={spots === "all" ? "all" : undefined}
            all="Running now"
            options={[{ value: "all", label: "Ended ones too" }]}
            onPick={(next) => setListSearch({ spots: next, page: undefined })}
          />
        </FilterPopover>
      }
      main={{ key: "name", label: heading, cell: (row) => ({ name: row.title, line: wordsOf(row).line, narrow: endsText(row) }) }}
      columns={[
        { key: "plan", label: "Plan", className: "hidden md:hidden @xl:table-cell", cell: spotPlanText },
        { key: "ends", label: "Ends", className: "hidden md:hidden @md:table-cell", cell: endsCell },
        { key: "paid", label: "Paid", className: "hidden md:hidden @2xl:table-cell", cellClassName: "tabular-nums", cell: paidText },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      actions={actionsOf}
      bulk={{
        actions: [
          list.ask({
            tick: "end",
            label: "End the spots",
            icon: StarOffIcon,
            destructive: true,
            title: `End ${list.these}?`,
            description: `They stop coming first now, and lose their Featured tag. ${NO_REFUND}`,
            confirmLabel: `End ${list.these}`,
            job: () => endAll(rows.filter((row) => list.ticked.includes(row.id))),
          }),
        ],
      }}
      empty={
        narrowed ? (
          <NoMatches words={q} noun={many} onClear={() => setListSearch({ q: undefined, spots: undefined, page: undefined })} />
        ) : spots === "running" ? (
          none
        ) : (
          "Nothing has been featured yet."
        )
      }
      pager={page}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Featured spot",
      showLabel: "Show the spot",
      content: openRow ? (
        <SpotRecord key={openRow.id} name={name} spot={openRow} words={wordsOf(openRow)} actions={actionsOf(openRow)} />
      ) : (
        <EmptyRecord
          title="Featured spot"
          icon={<StarIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : "A featured one shows here."}
          hideLabel="Hide the spot"
        />
      ),
    },
  })
}

/** One spot on the right: what is featured, on which plan, until when, and who paid. Nothing here is typed. */
function SpotRecord({
  name,
  spot,
  words: { about, ends, shows, renewal },
  actions,
}: {
  name: string
  spot: FeaturedSpot
  words: SpotWords
  actions: RecordAction[]
}) {
  const navigate = useNavigate()
  const open = () => void navigate(about.link)
  const soon = spotEndsSoon(spot, renewal?.state === "on")
  const status = spot.running ? "Running" : "Ended"
  return (
    <RecordFrame
      avatar={<StarIcon aria-hidden />}
      title={spot.title}
      line={`${status} · ${spotPlanText(spot)}`}
      status={{ label: status, dot: STATUS_DOT[spot.running ? "live" : "quiet"] }}
      hideLabel="Hide the spot"
      body={
        <RecordDetails storageId={`${name}-details`}>
          <PropertyRows>
            <PropertyFact
              icon={<CircleDotIcon />}
              label="Status"
              value={<StatusLabel tone={spot.running ? "live" : "quiet"}>{status}</StatusLabel>}
            />
            <PropertyButton icon={<about.icon />} label={about.label} value={spot.title} onClick={open} />
            <PropertyFact icon={<StarIcon />} label="Plan" value={spotPlanText(spot)} />
            {spot.startsAt ? <PropertyFact icon={<CalendarPlusIcon />} label="Started" value={<PropertyDate value={spot.startsAt} />} /> : null}
            {renewal ? <PropertyFact icon={<RepeatIcon />} label="Renews" value={RENEWAL_WORDS[renewal.state]} /> : null}
            {renewal?.state === "on" ? (
              <PropertyFact icon={<CalendarClockIcon />} label="Next charge" value={<PropertyDate value={renewal.at} />} />
            ) : spot.running ? (
              <PropertyFact
                icon={<CalendarClockIcon />}
                label="Ends"
                value={
                  ends?.long ??
                  (!spot.endsAt ? (
                    "When Featured is switched off"
                  ) : soon ? (
                    <StatusLabel tone="waiting">{`${formatDate(spot.endsAt)}, within a week`}</StatusLabel>
                  ) : (
                    <PropertyDate value={spot.endsAt} />
                  ))
                }
              />
            ) : spot.endedAt ? (
              <PropertyFact icon={<CalendarClockIcon />} label="Ended" value={<PropertyDate value={spot.endedAt} />} />
            ) : null}
            {spot.running ? null : (
              <PropertyLong icon={<AlignLeftIcon />} label="Why it ended">
                {spot.endedWords}
              </PropertyLong>
            )}
            <PropertyFact icon={<DollarSignIcon />} label="Paid" value={paidText(spot)} />
            {spot.kind === "paid" ? (
              <PropertyFact
                icon={<MailIcon />}
                label="Bought by"
                value={spot.buyerEmail ?? "An account since deleted"}
                tone={spot.buyerEmail ? "plain" : "empty"}
              />
            ) : null}
            {shows ? (
              <PropertyLong icon={<MapIcon />} label={spot.running ? "Shows" : "Showed"}>
                {shows}
              </PropertyLong>
            ) : null}
          </PropertyRows>
        </RecordDetails>
      }
      footer={
        <RecordFooter
          kind={name}
          defaults={["open", "end"]}
          label="More for this spot"
          actions={[
            { tick: "open", label: `Open the ${about.label.toLowerCase()}`, short: "Open", icon: SquareArrowOutUpRightIcon, act: open },
            ...actions,
          ]}
        />
      }
    />
  )
}
