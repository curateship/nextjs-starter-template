import * as React from "react"
import { CopyIcon, ShapesIcon, Trash2Icon, UsersIcon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, OpenBar } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { PeopleLoaded, PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { NewPersonDropdown } from "@/components/directory-people/people-dashboard/new-person-dropdown"
import { NeedRecord } from "@/components/directory-people/people-dashboard/need-records"
import { PeopleTabs } from "@/components/directory-people/people-dashboard/people-tabs"
import { PersonRecord } from "@/components/directory-people/people-dashboard/person-record"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { ListingPicker } from "@/components/directory/listing-picker"
import { ListingTypeChip } from "@/components/directory/listing-type-chip"
import {
  ListPager,
  makeRecordCache,
  NO_MATCH_LINE,
  NoMatches,
  prefetchHandlers,
  PrefetchMark,
  useOpenFirstRow,
} from "@/components/directory/listings-dashboard/section-parts"
import { useKeptNotes } from "@/components/directory/listings-dashboard/queue-parts"
import { NewsletterMenuRow, useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { useBulkChangeAsk } from "@/components/shared/bulk-change-menu"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  changeManyPeople,
  copyPerson,
  getPersonErrorMessage,
  loadPerson,
  removePeople,
  type PeopleBulkChange,
  type PersonListRow,
} from "@/lib/api/directory-people/people"
import type { BulkRecordChange } from "@/lib/bulk-change"
import { LISTING_VIEW_RANGE_LABELS, LISTING_VIEW_RANGES, readListingViewRange } from "@/lib/directory/listing-sort"
import { waitedText, waitedTooLong } from "@/lib/directory/listings-dashboard-page"
import type { PeopleGapFilter, PeopleSearch } from "@/lib/directory-people/people-dashboard-search"
import { LEFT_REASON_LABELS, PERSON_GAP_LABELS, PERSON_GAPS } from "@/lib/directory-people/person-fields"
import type { PersonNeed } from "@/lib/directory-people/person-needs"
import type { PeopleRole } from "@/lib/directory-people/person-roles"
import {
  isPeopleListTab,
  peopleSortDirection,
  type PeopleSortColumn,
  type PeopleTab,
} from "@/lib/directory-people/person-sort"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useBulkChange } from "@/lib/hooks/use-bulk-change"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"

type Data = Extract<PeopleLoaded, { section: "people" }>

/** One read per person, shared by a hover and the open, and dropped when the row is left. */
const personCache = makeRecordCache((id: string) => loadPerson(id))

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = { role: undefined, place: undefined, gap: undefined, claimed: undefined, days: undefined, page: undefined } satisfies PeopleSearch

/** A change waiting for a yes. */
type Ask = { kind: "delete"; ids: string[]; name: string | null } | { kind: "role"; roleId: string; name: string }

/**
 * The People row (task people/01, Part 1): the site's people behind their
 * tabs, searched, sorted and paged on the server.
 *
 * - **Published, Draft and Left** list people. Select sets a role, publishes,
 *   unpublishes, features and deletes.
 * - **Needs you and Waiting** list what waits for an answer: who, why, and
 *   since when, amber from three days.
 * - **Right:** the open person, saving themselves (`person-record.tsx`).
 */
export function PeopleSection({ data, search, frame, onChanged }: PeopleSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const tab: PeopleTab = search.tab ?? "published"
  const listing = isPeopleListTab(tab)
  const viewDays = search.days ?? "all"
  const sort: PeopleSortColumn = search.sort ?? "changed"
  const direction = search.direction ?? peopleSortDirection(sort)
  const toggleSort = useListSort<PeopleSortColumn>({ sort, direction }, peopleSortDirection)

  const [selecting, setSelecting] = React.useState(false)
  const massSelect = selecting && listing
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const newsletters = useNewsletterPicks("people")
  const [ask, setAsk] = React.useState<Ask | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastAsk = useLastValue(ask)
  const [run, busy] = useAsyncAction(getPersonErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  /** Bumped when something outside the open person's lines changed them, so they are read again. */
  const [recordRead, setRecordRead] = React.useState(0)

  const { people: rows, needs, tabCounts } = data.page
  const filterKey = `${q}|${search.role ?? ""}|${search.place ?? ""}|${search.gap ?? ""}|${search.claimed ?? ""}`
  const listKey = `${filterKey}|${tab}|${sort}|${direction}|${viewDays}|${data.page.page}|${data.page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)

  const notes = useKeptNotes()
  const ids = listing ? rows.map((person) => person.id) : needs.map((need) => need.id)
  const openId = search.open
  useOpenFirstRow(ids, openId, listKey)
  const openNeed = needs.find((need) => need.id === openId)
  const openName = rows.find((person) => person.id === openId)?.name ?? openNeed?.name
  React.useEffect(() => () => personCache.forget(), [])

  const refresh = async () => {
    personCache.forget()
    await onChanged()
  }
  const readOpenAgain = async () => {
    await refresh()
    setRecordRead((count) => count + 1)
  }

  const bulk = useBulkChange<PeopleBulkChange | BulkRecordChange>({
    one: "person",
    rows: rows.map((person) => ({ ...person, title: person.name })),
    send: (list, change) => changeManyPeople(list, change as PeopleBulkChange),
    describeError: getPersonErrorMessage,
    onChanged: refresh,
    setSelected: selection.setSelected,
  })
  const ticked = [...selection.selected]
  const runBulk = async (next: PeopleBulkChange | BulkRecordChange) => {
    const went = await bulk.run(ticked, next)
    if (openId && ticked.includes(openId)) setRecordRead((count) => count + 1)
    return went
  }
  const change = useBulkChangeAsk({
    count: ticked.length,
    one: "person",
    many: "people",
    busy: bulk.busy,
    categories: null,
    featuredOn: "the People page",
    onRun: runBulk,
  })

  const duplicate = (id: string) =>
    void run(async () => {
      const made = await copyPerson(id)
      await refresh()
      setListSearch({ tab: "draft", open: made.id, page: undefined })
    })

  const remove = (list: string[]) =>
    void run(async () => {
      const { done, kept } = await removePeople(list)
      // The list is read again first: moving to another record at the same
      // moment would call that reading off and leave the row there.
      await refresh()
      // The open person gone, the first row opens in their place.
      if (openId && done.includes(openId)) setOpen(undefined)
      selection.setSelected(new Set(kept))
      if (done.length === 0) {
        throw new Error("Nobody was deleted. They may already be gone, and the list has been read again.")
      }
      setAsk(null)
    })

  const answer = () => {
    if (!ask) return
    if (ask.kind === "delete") remove(ask.ids)
    else {
      void runBulk({ kind: "role", roleId: ask.roleId }).then((went) => {
        if (went) setAsk(null)
      })
    }
  }

  const toggleMassSelect = (tickId?: string) => {
    if (selecting) {
      selection.clear()
      setSelecting(false)
      return
    }
    setSelecting(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const filterCount = [search.role, search.place, search.gap, search.claimed, search.days].filter(Boolean).length
  const narrowed = Boolean(q.trim() || (listing && filterCount))
  const clearAll = () => setListSearch({ q: undefined, ...NO_FILTERS })
  const rightClicked = rightClick ? rows.find((person) => person.id === rightClick.id) : undefined
  const anybody = tabCounts.published + tabCounts.draft + tabCounts.left > 0
  const open = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }
  const askToDelete = (list: string[], name: string | null) => setAsk({ kind: "delete", ids: list, name })
  const step = (then: () => void) => (menu: { close: () => void }) => () => {
    menu.close()
    then()
  }
  const empty =
    ids.length > 0 ? null : narrowed ? (
      <NoMatches words={q} noun="people" onClear={clearAll} />
    ) : anybody || !listing ? (
      EMPTY_TAB[tab]
    ) : (
      "Nobody here yet. Add the first one with New person."
    )

  const middle = (
    <div
      className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card"
      {...prefetchHandlers((id) => personCache.prefetch(id))}
    >
      <CrmListHeader
        tabs={<PeopleTabs value={tab} counts={tabCounts} />}
        end={<PanelReopenButton side="right" label="Show the person" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy || bulk.busy}
              onClear={selection.clear}
              pages={{
                newsletters: newsletters.page(ticked),
                role: {
                  title: "Set a role",
                  content: (menu) => (
                    <RoleRows
                      roles={data.roles}
                      onPick={(role) => {
                        menu.close()
                        setAsk({ kind: "role", roleId: role.id, name: role.name })
                      }}
                    />
                  ),
                },
              }}
              main={(menu) => (
                <>
                  <SelectedMenuRow page="role" onClick={() => menu.step("role")}>
                    <ShapesIcon className="size-4" />
                    Set a role
                  </SelectedMenuRow>
                  <SelectedMenuRow onClick={step(() => change.ask.status("published"))(menu)}>Publish</SelectedMenuRow>
                  <SelectedMenuRow onClick={step(() => change.ask.status("draft"))(menu)}>Unpublish</SelectedMenuRow>
                  <SelectedMenuRow onClick={step(() => change.ask.featured(true))(menu)}>Feature</SelectedMenuRow>
                  <SelectedMenuRow onClick={step(() => change.ask.featured(false))(menu)}>Stop featuring</SelectedMenuRow>
                  <NewsletterMenuRow menu={menu} />
                  <SelectedMenuSeparator />
                  <SelectedMenuRow className="text-destructive" onClick={step(() => askToDelete(ticked, null))(menu)}>
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        menuLabel="More for people"
        search={{
          name: "people-search",
          label: "Search people by name, other names included",
          placeholder: "Search people",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={listing ? { on: massSelect, onToggle: () => toggleMassSelect() } : null}
        filter={
          listing ? (
            <PeopleFilter search={search} roles={data.roles} count={filterCount} onPick={(patch) => setListSearch({ ...patch, page: undefined })} />
          ) : undefined
        }
        primary={<NewPersonDropdown />}
      />
      {listing ? (
        <CrmTable<PeopleSortColumn>
          columns={[
            { key: "name", label: "Name", column: "main", className: "min-w-40" },
            { key: "role", label: "Roles", column: "meta", className: "hidden md:hidden @md:table-cell" },
            { key: "place", label: "Places", column: "meta", className: "hidden md:hidden @xl:table-cell" },
            {
              key: "views",
              label: viewDays === "all" ? "Views" : viewDays === 365 ? "Views this year" : `${viewDays}-day views`,
              column: "meta",
              className: "hidden md:hidden @3xl:table-cell",
            },
            { key: "changed", label: "Changed", column: "meta", className: "hidden md:hidden @4xl:table-cell" },
          ]}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          select={
            massSelect
              ? {
                  noun: "people",
                  disabled: ids.length === 0,
                  checked: selection.selectAllState(ids),
                  onToggle: () => selection.toggleVisible(ids),
                }
              : null
          }
          empty={empty}
        >
          {rows.map((person) => (
            <CrmTableRow
              key={person.id}
              open={person.id === openId}
              label={person.name}
              tick={{ shown: massSelect, ticked: selection.selected.has(person.id), onToggle: () => selection.toggle(person.id) }}
              onOpen={() => open(person.id)}
              buttons={[
                { label: `Duplicate ${person.name}`, icon: <CopyIcon className="size-4" />, onPress: () => duplicate(person.id) },
              ]}
              onDelete={() => askToDelete([person.id], person.name)}
              onRightClick={(x, y) => setRightClick({ id: person.id, x, y })}
            >
              <PersonCell person={person} />
              <TableCell column="meta" className="hidden md:hidden @md:table-cell">
                <RoleChips roles={person.roles} />
              </TableCell>
              <TableCell column="mutedMeta" className="hidden max-w-44 truncate md:hidden @xl:table-cell">
                {placesText(person) || "-"}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @3xl:table-cell">
                {person.views.toLocaleString()}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden md:hidden @4xl:table-cell">
                {formatDate(person.updatedAt)}
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
      ) : (
        <NeedsTable needs={needs} openId={openId} empty={empty} onOpen={open} />
      )}
      <ListPager page={data.page.page} pageSize={data.page.pageSize} total={data.page.total} />
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={[
            { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(rightClicked.id) },
            ...newsletters.items(rightClicked.id),
            {
              label: "Delete",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: () => askToDelete([rightClicked.id], rightClicked.name),
            },
          ]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  const words = lastAsk ? askWords(lastAsk, ticked.length) : null
  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Person",
      showLabel: "Show the person",
      content: openNeed && openNeed.kind !== "takeDown" ? (
        <NeedRecord
          key={openNeed.id}
          kind={openNeed.kind}
          id={openNeed.id}
          name={openNeed.name}
          {...notes.noteFor(openNeed.id)}
          onDecided={(draftId) => {
            notes.drop([openNeed.id])
            void refresh().then(() => (draftId ? setListSearch({ tab: "draft", open: draftId, q: undefined, page: undefined }) : setOpen(undefined)))
          }}
        />
      ) : openId ? (
        <PersonRecord
          key={openId}
          personId={openId}
          version={recordRead}
          name={openName ?? "Person"}
          read={personCache.get.bind(personCache)}
          roles={data.roles}
          actions={{
            busy,
            duplicate: () => duplicate(openId),
            remove: () => askToDelete([openId], openName ?? null),
          }}
          onSaved={() => {
            personCache.forget(openId)
            void onChanged()
          }}
          onReadAgain={readOpenAgain}
          onAnswered={async () => {
            await readOpenAgain()
            if (!listing) setOpen(undefined)
          }}
        />
      ) : (
        <EmptyRecord
          title="Person"
          icon={<UsersIcon aria-hidden />}
          line={
            ids.length
              ? "Click a person to see them here."
              : narrowed
                ? NO_MATCH_LINE
                : listing
                  ? "Add somebody with New person to see them here."
                  : "What waits for your answer shows here."
          }
          hideLabel="Hide the person"
        />
      ),
    },
    windows: (
      <>
        {change.windows}
        <ConfirmDialog
          open={ask !== null}
          onOpenChange={(next) => {
            if (!next) setAsk(null)
          }}
          title={words?.title ?? ""}
          description={words?.description ?? null}
          confirmLabel={words?.label ?? ""}
          destructive={lastAsk?.kind === "delete"}
          loading={busy || bulk.busy}
          onConfirm={answer}
        />
      </>
    ),
  })
}

const EMPTY_TAB: Record<PeopleTab, string> = {
  published: "Nobody is on the site yet.",
  needs: "Nothing needs you.",
  waiting: "Nothing is waiting.",
  draft: "No drafts.",
  left: "Nobody is off the lists.",
}

function placesText(person: Pick<PersonListRow, "place" | "morePlaces">): string {
  return person.morePlaces ? `${person.place} +${person.morePlaces}` : person.place
}

/** The photo and the name, and under it what the columns beside it have no room for. */
function PersonCell({ person }: { person: PersonListRow }) {
  const roles = person.roles.map((role) => role.name).join(", ")
  const places = placesText(person)
  const reason = person.leftReason ? LEFT_REASON_LABELS[person.leftReason] : null
  return (
    <TableCell column="main" className="min-w-40">
      <span className="flex min-w-0 items-center gap-2">
        <OpenBar />
        <PersonPhoto person={person} color={person.roles[0]?.color} sizes="28px" className="size-7 rounded-full text-xs" />
        <span className="grid min-w-0 leading-tight">
          <span data-row-name="" className="line-clamp-1 min-w-0 font-medium break-all whitespace-normal">
            {person.name}
          </span>
          <span className="line-clamp-1 min-w-0 text-xs break-all whitespace-normal text-muted-foreground empty:hidden">
            {reason}
            <span className="@md:hidden">{[reason ? "" : null, roles || "No role"].filter((part) => part !== null).join(" · ")}</span>
            <span className="@xl:hidden">{places ? ` · ${places}` : null}</span>
          </span>
        </span>
        <PrefetchMark id={person.id} />
      </span>
    </TableCell>
  )
}

/** The main role and how many more there are, so the column keeps one line. */
function RoleChips({ roles }: { roles: PersonListRow["roles"] }) {
  const [main, ...more] = roles
  if (!main) return <span className="text-amber-700 dark:text-amber-300">No role</span>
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

/** Needs you and Waiting: who, why, and how long. Their order is by urgency, so the headings don't sort. */
function NeedsTable({
  needs,
  openId,
  empty,
  onOpen,
}: {
  needs: PersonNeed[]
  openId: string | undefined
  empty: React.ReactNode
  onOpen: (id: string) => void
}) {
  return (
    <CrmTable<"name">
      columns={[
        { key: "name", label: "Name", column: "main", className: "min-w-40", sortable: false },
        { key: "waited", label: "Waiting", column: "meta", sortable: false },
      ]}
      sort="name"
      direction="asc"
      onSort={() => undefined}
      select={null}
      empty={empty}
    >
      {needs.map((need) => {
        return (
          <CrmTableRow key={`${need.kind}-${need.id}`} open={need.id === openId} label={need.name} onOpen={() => onOpen(need.id)}>
            <TableCell column="main" className="min-w-40">
              <span className="flex min-w-0 items-center gap-2">
                <OpenBar />
                <PersonPhoto
                  person={need.face}
                  color={need.face.color ?? undefined}
                  sizes="28px"
                  className="size-7 rounded-full text-xs"
                />
                <span className="grid min-w-0 leading-tight">
                  <span data-row-name="" className="line-clamp-1 min-w-0 font-medium break-all whitespace-normal">
                    {need.name}
                  </span>
                  <span className="line-clamp-2 min-w-0 text-xs wrap-anywhere whitespace-normal text-muted-foreground">{need.why}</span>
                </span>
              </span>
            </TableCell>
            <TableCell column="mutedMeta">
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                {waitedTooLong(need.waitingSince) ? <span aria-hidden className="size-1.5 rounded-full bg-amber-500" /> : null}
                {waitedText(need.waitingSince)}
              </span>
            </TableCell>
          </CrmTableRow>
        )
      })}
    </CrmTable>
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
      <FilterRow id="people-role" label="Role">
        <Select value={search.role ?? "all"} onValueChange={(role) => onPick({ role: role === "all" ? undefined : role })}>
          <SelectTrigger id="people-role" className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Every role</SelectItem>
            {roles.map((role) => (
              <SelectItem key={role.id} value={role.id}>
                {role.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      <div className="grid gap-2">
        <span className="text-sm font-medium">Place</span>
        {search.place ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm">
              {placeName?.id === search.place ? placeName.name : "One listing"}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => onPick({ place: undefined })}>
              Any place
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
      <FilterRow id="people-gap" label="Needs work">
        <Select value={search.gap ?? "all"} onValueChange={(gap) => onPick({ gap: gap === "all" ? undefined : (gap as PeopleGapFilter) })}>
          <SelectTrigger id="people-gap" className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Everybody</SelectItem>
            <SelectItem value="any">Anything missing</SelectItem>
            {PERSON_GAPS.map((gap) => (
              <SelectItem key={gap} value={gap}>
                {PERSON_GAP_LABELS[gap]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      <FilterRow id="people-claimed" label="Looked after by">
        <Select
          value={search.claimed ?? "all"}
          onValueChange={(claimed) => onPick({ claimed: claimed === "yes" || claimed === "no" ? claimed : undefined })}
        >
          <SelectTrigger id="people-claimed" className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Anybody</SelectItem>
            <SelectItem value="yes">Themselves</SelectItem>
            <SelectItem value="no">Nobody yet</SelectItem>
          </SelectContent>
        </Select>
      </FilterRow>
      <FilterRow id="people-views" label="Views counted over">
        <Select
          value={String(search.days ?? "all")}
          onValueChange={(value) => {
            const days = readListingViewRange(value)
            onPick({ days: days === "all" ? undefined : days })
          }}
        >
          <SelectTrigger id="people-views" className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LISTING_VIEW_RANGES.map((days) => (
              <SelectItem key={days} value={String(days)}>
                {LISTING_VIEW_RANGE_LABELS[days]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
    </FilterPopover>
  )
}

function RoleRows({ roles, onPick }: { roles: PeopleRole[]; onPick: (role: PeopleRole) => void }) {
  if (!roles.length) {
    return <p className="px-1.5 py-1 text-sm text-muted-foreground">Make a role first, in the ⋮ beside People on the left.</p>
  }
  return (
    <ScrollArea viewportClassName="max-h-64">
      {roles.map((role) => (
        <SelectedMenuRow key={role.id} onClick={() => onPick(role)}>
          <ListingTypeChip type={role} />
        </SelectedMenuRow>
      ))}
    </ScrollArea>
  )
}

function askWords(ask: Ask, ticked: number): { title: string; description: string; label: string } {
  if (ask.kind === "role") {
    const these = `${ticked} ${plural(ticked, "person", "people")}`
    return {
      title: `Set ${these} to ${ask.name}?`,
      description: `${ask.name} becomes the main role of each. The roles they have now stay, after it. Visitors see it at once.`,
      label: `Set ${these} to ${ask.name}`,
    }
  }
  if (ask.ids.length > 1) {
    return {
      title: `Delete ${ask.ids.length} people?`,
      description: `${ask.ids.length} people go for good, and their pages stop existing. The places they are linked to stay.`,
      label: `Delete ${ask.ids.length} people`,
    }
  }
  return {
    title: "Delete this person?",
    description: `${ask.name ?? "The person"} goes for good, and their page stops existing. The places they are linked to stay.`,
    label: "Delete person",
  }
}
