import * as React from "react"
import { ShapesIcon, UsersIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import type { PeopleLoaded, PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { NewPersonDropdown } from "@/components/directory-people/people-dashboard/new-person-dropdown"
import { PersonRecord } from "@/components/directory-people/people-dashboard/person-record"
import { personCache, usePersonActions } from "@/components/directory-people/people-dashboard/person-actions"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { ListingPicker } from "@/components/directory/listing-picker"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { ViewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { deleteBulk, featureBulk, publishBulk } from "@/components/directory/record-bulk"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { ChoiceCell, NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { changeOne, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type BulkPick, BulkPickRows, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { Button } from "@/components/ui/button"
import { changeManyPeople, getPersonErrorMessage, type PersonListRow, removePeople } from "@/lib/api/directory-people/people"
import type { PeopleGapFilter, PeopleSearch } from "@/lib/directory-people/people-dashboard-search"
import { LEFT_REASON_LABELS, PERSON_GAP_LABELS, PERSON_GAPS } from "@/lib/directory-people/person-fields"
import type { PeopleRole } from "@/lib/directory-people/person-roles"
import { PEOPLE_SORT_COLUMNS, type PeopleListTab, type PeopleSortColumn, peopleSortDirection } from "@/lib/directory-people/person-sort"
import { formatDate } from "@/lib/format/format-time"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Extract<PeopleLoaded, { section: "people" }>

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = { role: undefined, place: undefined, gap: undefined, claimed: undefined, days: undefined, page: undefined } satisfies PeopleSearch

const NOUN = { one: "person", many: "people" }

/**
 * The People row (task people/01, Part 1): the site's people behind their
 * tabs, searched, sorted and paged on the server.
 *
 * - **Published, Off the lists and Draft** list people. Select sets a role, publishes,
 *   unpublishes, features and deletes.
 * - **Needs you and Waiting** are `person-needs-section.tsx`.
 * - **Right:** the open person, saving themselves (`person-record.tsx`).
 */
export function PeopleSection({ data, search, frame, onChanged }: PeopleSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const tab = (search.tab ?? "published") as PeopleListTab
  const viewDays = search.days ?? "all"
  const sort = PEOPLE_SORT_COLUMNS.find((each) => each === search.sort) ?? "changed"
  const direction = search.direction ?? peopleSortDirection(sort)
  const toggleSort = useListSort<PeopleSortColumn>({ sort, direction }, peopleSortDirection)

  const { people, tabCounts } = data.page
  const openId = search.open
  const filterKey = [tab, q, search.role, search.place, search.gap, search.claimed].join("|")
  const work = useRecordWork({
    describeError: getPersonErrorMessage,
    refresh: () => {
      personCache.forget()
      return onChanged()
    },
  })
  const list = useRecordsList({
    noun: NOUN,
    rows: people,
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, viewDays, data.page.page, data.page.pageSize].join("|"),
    work,
    describeError: getPersonErrorMessage,
  })
  const { ticked, these } = list
  const newsletters = useNewsletterPicks("people")
  React.useEffect(() => () => personCache.forget(), [])

  const openName = people.find((person) => person.id === openId)?.name

  const actionsOf = usePersonActions({ work, list, newsletters })

  const bulk = {
    picks: [
      {
        key: "role",
        label: "Set a role",
        icon: ShapesIcon,
        content: (menu) => (
          <BulkPickRows
            menu={menu}
            none={NO_ROLES}
            rows={data.roles.map((role) => ({ key: role.id, label: <ListingTypeChip type={role} />, value: role }))}
            onPick={(role) =>
              list.rowActions.start(
                list.ask({
                  tick: "role",
                  label: "Set a role",
                  icon: ShapesIcon,
                  title: `Set ${these} to ${role.name}?`,
                  description: `${role.name} becomes the main role of each. The roles they have now stay, after it. Visitors see it at once.`,
                  confirmLabel: `Set ${these}`,
                  job: () => list.changeMany(ticked, () => changeManyPeople(ticked, { kind: "role", roleId: role.id })),
                })
              )
            }
          />
        ),
      },
      newsletters.pick(ticked),
    ] satisfies BulkPick[],
    actions: [
      ...publishBulk(
        list,
        (status) => changeManyPeople(ticked, { kind: "status", status }),
        "Visitors can see each of them at once. One with no name or no role stays a draft, and is named."
      ),
      ...featureBulk(list, "the People page", (featured) => changeManyPeople(ticked, { kind: "featured", featured })),
      deleteBulk(list, "They go for good, and their pages stop existing. The places they are linked to stay.", () => removePeople(ticked)),
    ],
  }

  const filterCount = [search.role, search.place, search.gap, search.claimed, search.days].filter(Boolean).length
  const narrowed = Boolean(q.trim() || filterCount)
  const anybody = tabCounts.published + tabCounts.draft + tabCounts.left > 0
  const empty = narrowed ? (
    <NoMatches words={q} noun="people" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
  ) : anybody ? (
    EMPTY_TAB[tab]
  ) : (
    "Nobody here yet. Add the first one with New person."
  )
  const frameProps = {
    list,
    tabs: <ListTabs value={tab} counts={tabCounts} />,
    search: { value: q, label: "Search people by name, other names included" },
    primary: <NewPersonDropdown />,
    empty,
    pager: data.page,
    prefetch: (id: string) => personCache.prefetch(id),
  }

  const middle = (
    <RecordsList<PersonListRow, PeopleSortColumn>
      {...frameProps}
      name="people"
      rows={people}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      filter={
        <PeopleFilter search={search} roles={data.roles} count={filterCount} onPick={(patch) => setListSearch({ ...patch, page: undefined })} />
      }
      main={{
        key: "name",
        label: "Person",
        cell: (person) => ({
          lead: <PersonPhoto person={person} color={person.roles[0]?.color} sizes="28px" className="size-7 rounded-full text-xs" />,
          name: person.name,
          narrow: person.roles.map((role) => role.name).join(", ") || "No role",
          line: person.leftReason ? LEFT_REASON_LABELS[person.leftReason] : undefined,
        }),
      }}
      columns={[
        {
          key: "role",
          label: "Roles",
          className: "hidden md:hidden @md:table-cell",
          cell: (person) => (
            <ChoiceCell
              label={`Main role of ${person.name}`}
              value={person.roles[0]?.id ?? ""}
              options={data.roles.map((role) => ({ value: role.id, label: role.name }))}
              empty={NO_ROLES}
              onPick={(roleId) => work.saves(person.id, () => changeOne(changeManyPeople([person.id], { kind: "role", roleId })))}
            >
              {(roleId) => <RoleChips main={data.roles.find((role) => role.id === roleId)} more={person.roles.filter((role) => role.id !== roleId)} />}
            </ChoiceCell>
          ),
        },
        {
          key: "place",
          label: "Places",
          className: "hidden md:hidden @xl:table-cell",
          cellClassName: "max-w-44 truncate",
          cell: (person) => (person.place ? `${person.place}${person.morePlaces ? ` +${person.morePlaces}` : ""}` : <NoneCell />),
        },
        {
          key: "views",
          label: viewsHeading(viewDays),
          className: "hidden md:hidden @3xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (person) => person.views.toLocaleString(),
        },
        { key: "changed", label: "Updated", className: "hidden md:hidden @4xl:table-cell", cell: (person) => formatDate(person.updatedAt) },
      ]}
      actions={actionsOf}
      bulk={bulk}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Person",
      showLabel: "Show the person",
      content: openId ? (
        <PersonRecord
          key={openId}
          personId={openId}
          name={openName ?? "Person"}
          read={personCache.get.bind(personCache)}
          roles={data.roles}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            personCache.forget(openId)
            void onChanged()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Person"
          icon={<UsersIcon aria-hidden />}
          line={
            list.ids.length
              ? "Click a person to see them here."
              : narrowed
                ? NO_MATCH_LINE
                : "Add somebody with New person to see them here."
          }
          hideLabel="Hide the person"
        />
      ),
    },
  })
}

const NO_ROLES = "Make a role first, under Roles on the left."

const EMPTY_TAB: Record<PeopleListTab, string> = {
  published: "Nobody is on the site yet.",
  draft: "No drafts.",
  left: "Nobody is off the lists.",
}

/** The main role and how many more there are, so the column keeps one line. */
function RoleChips({ main, more }: { main: PeopleRole | undefined; more: PersonListRow["roles"] }) {
  if (!main) return <NoneCell />
  return (
    <span className="flex items-center gap-1.5">
      <ListingTypeChip small type={main} />
      {more.length ? (
        <span className="text-xs text-muted-foreground">
          +{more.length}
          <span className="sr-only"> more: {more.map((role) => role.name).join(", ")}</span>
        </span>
      ) : null}
    </span>
  )
}

/** Role, place, Needs work, who looks after the page, and the days Views are counted over. */
function PeopleFilter({
  search,
  roles,
  count,
  onPick,
}: {
  search: PeopleSearch
  roles: PeopleRole[]
  count: number
  onPick: (patch: Pick<PeopleSearch, "role" | "place" | "gap" | "claimed" | "days">) => void
}) {
  /** The listing's name, known once it is picked here. A pasted link knows only its id. */
  const [placeName, setPlaceName] = React.useState<{ id: string; name: string } | null>(null)
  return (
    <FilterPopover contentClassName="w-64" count={count} onClear={() => onPick(NO_FILTERS)} save={null}>
      <FilterChoice
        id="people-role"
        label="Role"
        value={search.role}
        all="All roles"
        options={roles.map((role) => ({ value: role.id, label: role.name }))}
        onPick={(role) => onPick({ role })}
      />
      <div className="grid gap-2">
        <span className="text-sm font-medium">Place</span>
        {search.place ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">
              {placeName?.id === search.place ? placeName.name : "One listing"}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => onPick({ place: undefined })}>
              All places
            </Button>
          </div>
        ) : (
          <ListingPicker
            label="Pick a listing"
            inputId="people-place"
            onPick={(listing) => {
              setPlaceName({ id: listing.id, name: listing.title })
              onPick({ place: listing.id })
            }}
          />
        )}
      </div>
      <FilterChoice
        id="people-gap"
        label="Needs work"
        value={search.gap}
        all="All people"
        options={[{ value: "any", label: "Anything missing" }, ...PERSON_GAPS.map((gap) => ({ value: gap, label: PERSON_GAP_LABELS[gap] }))]}
        onPick={(gap) => onPick({ gap: gap as PeopleGapFilter | undefined })}
      />
      <FilterChoice
        id="people-claimed"
        label="Looked after by"
        value={search.claimed}
        all="All people"
        options={[
          { value: "yes", label: "Themselves" },
          { value: "no", label: "Nobody yet" },
        ]}
        onPick={(claimed) => onPick({ claimed: claimed as PeopleSearch["claimed"] })}
      />
      <ViewsFilter id="people-views" days={search.days} onPick={(days) => onPick({ days })} />
    </FilterPopover>
  )
}
