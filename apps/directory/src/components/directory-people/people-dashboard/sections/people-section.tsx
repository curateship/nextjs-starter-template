import * as React from "react"
import { ShapesIcon, UsersIcon, XIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import type { PeopleLoaded, PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { NewPersonDropdown } from "@/components/directory-people/people-dashboard/new-person-dropdown"
import { PersonRecord } from "@/components/directory-people/people-dashboard/person-record"
import { personCache, usePersonActions } from "@/components/directory-people/people-dashboard/person-actions"
import { PersonRolesFields } from "@/components/directory-people/people-dashboard/person-roles-fields"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { PersonPlacesEditor } from "@/components/directory-people/person-places-editor"
import { filledFilter } from "@/components/directory/filled-filter"
import { ListingPicker } from "@/components/directory/listing-picker"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import { viewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { choiceBulk, deleteBulk, featureBulk, publishBulk } from "@/components/directory/record-bulk"
import { typeChoices } from "@/components/directory/type-choices"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { FormCell, MissingCell, NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { Button } from "@/components/ui/button"
import {
  changeManyPeople,
  getPersonErrorMessage,
  loadMatchingPeople,
  loadPeopleFilterCounts,
  type PersonListRow,
  type PersonPlace,
  removePeople,
  savePerson,
} from "@/lib/api/directory-people/people"
import type { PeopleGapFilter, PeopleSearch } from "@/lib/directory-people/people-dashboard-search"
import { LEFT_REASON_LABELS, PERSON_GAP_LABELS, PERSON_GAPS, PERSON_NAME_MAX, PERSON_STATUS_LABELS } from "@/lib/directory-people/person-fields"
import type { PeopleRole } from "@/lib/directory-people/person-roles"
import { PEOPLE_SORT_COLUMNS, type PeopleListTab, type PeopleSortColumn, peopleSortDirection } from "@/lib/directory-people/person-sort"
import { ALL_TAB, type OrAll } from "@/lib/directory/all-tab"
import { formatDate } from "@/lib/format/format-time"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Extract<PeopleLoaded, { section: "people" }>

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = { role: undefined, place: undefined, gap: undefined, claimed: undefined, filled: undefined, days: undefined, page: undefined } satisfies PeopleSearch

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
  const tab = (search.tab ?? "published") as OrAll<PeopleListTab>
  const viewDays = search.days ?? "all"
  const sort = PEOPLE_SORT_COLUMNS.find((each) => each === search.sort) ?? "changed"
  const direction = search.direction ?? peopleSortDirection(sort)
  const toggleSort = useListSort<PeopleSortColumn>({ sort, direction }, peopleSortDirection)

  const { people, tabCounts } = data.page
  const openId = search.open
  const filterKey = [tab, q, search.role, search.place, search.gap, search.claimed, search.filled].join("|")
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
  const { ticked } = list
  const newsletters = useNewsletterPicks("people")
  React.useEffect(() => () => personCache.forget(), [])

  /** The listing's name, known once it is picked here. A pasted link knows only its id. */
  const [placeName, setPlaceName] = React.useState<{ id: string; name: string } | null>(null)
  const pickFilter = (patch: PeopleSearch) => setListSearch({ ...patch, page: undefined })

  const openName = people.find((person) => person.id === openId)?.name

  const actionsOf = usePersonActions({ work, list, newsletters })

  const found = {
    tab,
    q: search.q,
    roleId: search.role,
    listingId: search.place,
    gap: search.gap,
    filled: search.filled,
    claimed: search.claimed === undefined ? undefined : search.claimed === "yes",
  }
  const bulk = {
    picks: [
      choiceBulk(list, {
        key: "role",
        label: "Set a role",
        icon: ShapesIcon,
        options: typeChoices(data.roles),
        none: NO_ROLES,
        description: "It becomes the main role of each. The roles they have now stay, after it. Visitors see it at once.",
        send: (ids, roleId) => changeManyPeople(ids, { kind: "role", roleId }),
      }),
      newsletters.pick(ticked),
    ],
    actions: [
      ...publishBulk(
        list,
        (ids, status) => changeManyPeople(ids, { kind: "status", status }),
        "Visitors can see each of them at once. One with no name or no role stays a draft, and is named."
      ),
      ...featureBulk(list, "the People page", (ids, featured) => changeManyPeople(ids, { kind: "featured", featured })),
      deleteBulk(list, "They go for good, and their pages stop existing. The places they are linked to stay.", () => removePeople(ticked)),
    ],
    matching: () => loadMatchingPeople(found),
  }

  const filterCount = [search.role, search.place, search.gap, search.claimed, search.filled, search.days].filter(Boolean).length
  const narrowed = Boolean(q.trim() || filterCount)
  const anybody = tabCounts.published + tabCounts.draft + tabCounts.left > 0
  const empty = narrowed ? (
    <NoMatches words={q} noun="people" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
  ) : anybody ? (
    tab === ALL_TAB ? "No people." : EMPTY_TAB[tab]
  ) : (
    "Nobody here yet. Add the first one with New person."
  )
  const frameProps = {
    list,
    tabs: <ListTabs value={tab} counts={{ ...tabCounts, [ALL_TAB]: data.page.total }} />,
    search: { value: q, label: "Search people by name, other names included" },
    primary: <NewPersonDropdown filtered={search.role} />,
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
      usualSort={{ sort: "changed", direction: peopleSortDirection("changed") }}
      filters={{
        filters: [
          { id: "role", label: "Role", all: "All roles", value: search.role, options: typeChoices(data.roles), onPick: (role) => pickFilter({ role }) },
          {
            id: "place",
            label: "Place",
            all: "All places",
            value: search.place,
            options: [],
            onPick: (place) => pickFilter({ place }),
            own: {
              words: placeName?.id === search.place ? (placeName?.name ?? "One listing") : "One listing",
              box: search.place ? (
                <Button type="button" variant="outline" size="sm" className="w-fit max-w-full" onClick={() => pickFilter({ place: undefined })}>
                  <span className="truncate">{placeName?.id === search.place ? placeName.name : "One listing"}</span>
                  <XIcon aria-label="Take it off" className="size-4" />
                </Button>
              ) : (
                <ListingPicker
                  label="Pick a listing"
                  inputId="people-place"
                  onPick={(listing) => {
                    setPlaceName({ id: listing.id, name: listing.title })
                    pickFilter({ place: listing.id })
                  }}
                />
              ),
            },
          },
          {
            id: "gap",
            label: "Needs work",
            all: "All people",
            value: search.gap,
            options: [{ value: "any", label: "Anything missing" }, ...PERSON_GAPS.map((gap) => ({ value: gap, label: PERSON_GAP_LABELS[gap] }))],
            onPick: (gap) => pickFilter({ gap: gap as PeopleGapFilter | undefined }),
          },
          {
            id: "claimed",
            label: "Looked after by",
            all: "All people",
            value: search.claimed,
            options: [
              { value: "yes", label: "Themselves" },
              { value: "no", label: "Nobody yet" },
            ],
            onPick: (claimed) => pickFilter({ claimed: claimed as PeopleSearch["claimed"] }),
          },
          ...filledFilter(data.sections, search.filled, (filled) => pickFilter({ filled })),
          viewsFilter("days", search.days, (days) => pickFilter({ days })),
        ],
        onClear: () => setListSearch(NO_FILTERS),
        counts: () => loadPeopleFilterCounts(found),
      }}
      rename={(person) => ({
        value: person.name || "Unnamed person",
        fields: [
          { label: "First name", value: person.firstName, max: PERSON_NAME_MAX },
          { label: "Last name", value: person.lastName, max: PERSON_NAME_MAX },
        ],
        onRename: ([firstName = "", lastName = ""]) => work.saves(person.id, () => savePerson(person.id, { firstName, lastName })),
      })}
      main={{
        key: "name",
        label: "Person",
        cell: (person) => ({
          lead: <PersonPhoto person={person} color={person.roles[0]?.color} sizes="28px" className="size-7 rounded-full text-xs" />,
          name: person.name,
          line: [tab === ALL_TAB ? PERSON_STATUS_LABELS[person.status] : "", person.leftReason ? LEFT_REASON_LABELS[person.leftReason] : ""].filter(Boolean).join(" · ") || undefined,
        }),
      }}
      columns={[
        {
          key: "role",
          label: "Roles",
          width: 170,
          narrow: true,
          cell: (person) => (
            <FormCell
              label={`Roles of ${person.name}`}
              value={{ roleIds: person.roles.map((role) => role.id) }}
              problem={({ roleIds }) => (person.status !== "draft" && !roleIds.length ? "Somebody on the site needs at least one role." : null)}
              onSave={({ roleIds }) => work.saves(person.id, () => savePerson(person.id, { roleIds }))}
              box={({ roleIds }, update) => <PersonRolesFields roles={data.roles} picked={roleIds} onChange={(next) => update({ roleIds: next })} />}
            >
              {({ roleIds }) => <RoleChips roles={roleIds.flatMap((id) => data.roles.find((role) => role.id === id) ?? [])} missing={person.status === "published"} />}
            </FormCell>
          ),
        },
        {
          key: "place",
          label: "Places",
          width: 180,
          cell: (person) => (
            <FormCell
              label={`Places of ${person.name}`}
              wide
              value={{ places: person.places }}
              onSave={({ places }) => work.saves(person.id, () => savePerson(person.id, { places: places.map(placeToSave) }))}
              box={({ places }, update) => (
                <PersonPlacesEditor
                  id={`person-${person.id}`}
                  places={places}
                  none="No place. That is fine for somebody who works on their own."
                  onChange={(next) => update({ places: next })}
                />
              )}
            >
              {({ places: [first, ...more] }) =>
                first ? (
                  <span className="truncate">
                    {first.name}
                    {more.length ? ` +${more.length}` : ""}
                  </span>
                ) : (
                  <NoneCell />
                )
              }
            </FormCell>
          ),
        },
        {
          key: "views",
          label: viewsHeading(viewDays),
          width: 120,
          cellClassName: "tabular-nums",
          cell: (person) => person.views.toLocaleString(),
        },
        { key: "changed", label: "Updated", width: 120, cell: (person) => formatDate(person.updatedAt) },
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

const NO_ROLES = "There are no roles yet. Make one under Roles on the left."

const EMPTY_TAB: Record<PeopleListTab, string> = {
  published: "Nobody is on the site yet.",
  draft: "No drafts.",
  left: "Nobody is off the lists.",
}

/** A listing is saved by its id, and a typed place by what was typed. */
const placeToSave = (place: PersonPlace) =>
  place.listingId ? { listingId: place.listingId } : { listingId: null, name: place.name, address: place.address }

/** The main role and how many more there are, so the column keeps one line. */
function RoleChips({ roles: [main, ...more], missing }: { roles: PeopleRole[]; missing: boolean }) {
  if (!main) return missing ? <MissingCell /> : <NoneCell />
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
