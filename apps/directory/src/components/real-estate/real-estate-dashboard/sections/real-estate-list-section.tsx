import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { BadgeCheckIcon, CircleXIcon, EyeOffIcon, FlagIcon, HouseIcon, LinkIcon, RefreshCwIcon } from "lucide-react"

import { useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { filledFilter } from "@/components/directory/filled-filter"
import { SettingLink } from "@/components/directory/setting-link"
import { EmptyRecord } from "@/components/crm/record-frame"
import { LastDayCell } from "@/components/directory/last-day-cell"
import { viewsFilter, viewsHeading } from "@/components/directory/listings-dashboard/views-filter"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { deleteBulk, typeBulk } from "@/components/directory/record-bulk"
import { typeChange, typeFilter, TypeValue } from "@/components/directory/type-choices"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import {
  forgetRealEstateLists,
  type RealEstateLoaded,
  type RealEstateSectionProps,
} from "@/components/real-estate/real-estate-dashboard/load-section"
import { NewRealEstateDropdown } from "@/components/real-estate/real-estate-dashboard/new-real-estate-dropdown"
import {
  type ActionProperty,
  daysArePaid,
  lastDayNote,
  RealEstateRecord,
} from "@/components/real-estate/real-estate-dashboard/real-estate-record"
import { RealEstatePriceField } from "@/components/real-estate/real-estate-form-fields"
import { ActionQuestion } from "@/components/shared/action-question"
import { QuestionView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { oneName } from "@/components/shared/rename-box"
import { FormCell, NoneCell } from "@/components/shared/table-cells"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import {
  changeOne,
  deleteAction,
  duplicateAction,
  pageAction,
  publishAction,
  readWords,
  useRecordWork,
} from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { useKeptNotes } from "@/components/shared/three-panel/request-answer"
import { WaitingLabel } from "@/components/shared/three-panel/requests-list"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { saveNewRealEstateKind } from "@/lib/api/real-estate/kinds"
import {
  duplicateRealEstate,
  endRealEstateNow,
  getRealEstateErrorMessage,
  loadChangesDroppedByEnding,
  loadMatchingRealEstate,
  loadRealEstate,
  loadRealEstateDeleteImpact,
  loadRealEstateFilterCounts,
  markRealEstateDone,
  postRealEstateAgain,
  publishDraftRealEstate,
  type ReportedProperty,
  removeRealEstate,
  saveRealEstate,
  saveRealEstateKind,
  sendNewPrivateLink,
  type SiteRealEstate,
  stopShowingRealEstateAsEnded,
  takeRealEstateDown,
} from "@/lib/api/real-estate/real-estate"
import { ALL_TAB, oneTab, type OrAll } from "@/lib/directory/all-tab"
import { PROPERTY_REPORT_REASON_LABELS } from "@/lib/directory/report-reasons"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import type { RealEstateSearch } from "@/lib/real-estate/real-estate-dashboard-search"
import { realEstateDraft } from "@/lib/real-estate/real-estate-draft"
import {
  copyOfDetails,
  DEAL_LABELS,
  DEALS,
  END_REASON_LABELS,
  fullAddressText,
  priceAmountText,
  priceText,
  readPriceAmount,
  REAL_ESTATE_TITLE_MAX,
  REAL_ESTATE_STATUS_LABELS,
} from "@/lib/real-estate/real-estate-fields"
import {
  REAL_ESTATE_SORT_COLUMNS,
  REAL_ESTATE_TAB_DATE_LABELS,
  REAL_ESTATE_TAB_LABELS,
  REAL_ESTATE_TABS,
  type RealEstateSortColumn,
  realEstateSortDirection,
  type RealEstateTab,
} from "@/lib/real-estate/real-estate-sort"

type Data = Extract<RealEstateLoaded, { section: "properties" }>

const NOUN = { one: "property", many: "properties" }

/** One read per property, shared by a hover and the open, and dropped when the row is left. */
const propertyCache = makeRecordCache((id: string) => loadRealEstate(id))

/** What Clear empties: the filters, and never the tab or the sort. */
const NO_FILTERS = { kind: undefined, deal: undefined, filled: undefined, days: undefined, page: undefined } satisfies RealEstateSearch

/** A property, or a report about one that cannot wait, under the report's own id. */
type Row = SiteRealEstate & Partial<Pick<ReportedProperty, "report">>

/** What waits is for the admin to answer, or for its owner to pay. Only the first is counted. */
const NEEDS_GROUPS = [
  { key: "you", label: "Waiting for you", has: (row: Row) => row.report !== undefined || row.status === "waiting" },
  { key: "owner", label: "Waiting for the owner", has: () => true },
]

/**
 * The Properties row (task real-estate/01, Part 1): the site's properties
 * behind Active, Needs you, Ended and Draft tabs, each with its count,
 * searched, sorted and paged on the server. Needs you also lists the changes
 * posters sent to active properties, first of all the reports that cannot
 * wait, and under them the ones an owner has still to pay for. A report opens
 * on Listings' Reports, where every report is answered.
 *
 * - **Select** sets a type, takes down and deletes. What waits can only be
 *   deleted together: approving stays one at a time.
 * - **Right:** the open property, which saves itself (`real-estate-record.tsx`).
 */
export function RealEstateListSection({ data, search, frame, onChanged }: RealEstateSectionProps<Data>) {
  const site = useSiteSettings().data
  const ownersCantAdd = Boolean(site) && !site!.realEstate.posterTypeIds.length && site!.realEstate.saleFeeCents === null && site!.realEstate.rentFeeCents === null
  const router = useRouter()
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const { page, kinds } = data
  const { properties, tabCounts } = page
  const q = search.q ?? ""
  const tab: OrAll<RealEstateTab> = search.tab ?? "active"
  const sort = readOneOf(search.sort, REAL_ESTATE_SORT_COLUMNS) ?? "date"
  const startsWith = (column: RealEstateSortColumn) => realEstateSortDirection(column, oneTab(tab) ?? "draft")
  const direction = search.direction ?? startsWith(sort)
  const toggleSort = useListSort<RealEstateSortColumn>({ sort, direction }, startsWith)

  const openId = search.open
  const filterKey = [tab, q, search.kind, search.deal, search.filled].join("|")
  const work = useRecordWork({
    describeError: getRealEstateErrorMessage,
    refresh: () => {
      propertyCache.forget()
      return onChanged()
    },
  })
  const list = useRecordsList({
    noun: NOUN,
    rows: properties.map(({ id, title }) => ({ id, name: title })),
    openId,
    filterKey,
    listKey: [filterKey, sort, direction, page.page, page.pageSize].join("|"),
    work,
    describeError: getRealEstateErrorMessage,
  })
  const { ticked, these } = list
  const openReport = (id: string) => void navigate({ to: "/admin/listings", search: { section: "reports", open: id } })
  const newsletters = useNewsletterPicks("real-estate")
  const notes = useKeptNotes()
  React.useEffect(() => () => propertyCache.forget(), [])

  /** A copy, or an ended one put up again: a draft, open on its own tab. */
  const copy = (id: string, make: (id: string) => Promise<{ id: string }>) =>
    void work.run(async () => {
      const made = await work.many([id], () => make(id))
      await work.refresh()
      forgetRealEstateLists(router)
      setListSearch({ tab: "draft", open: made.id, sort: undefined, direction: undefined, page: undefined })
    })

  const actionsOf = (property: ActionProperty): RecordAction[] => {
    const { id, title, slug, status, changesPropertyId, deal, source, showAsEnded } = property
    const editable = status === "draft" || status === "active" || status === "ended"
    const takeDown = readWords(
      async () => TAKEN_DOWN_WORDS + droppedChangesWords(await loadChangesDroppedByEnding([id]), true),
      getRealEstateErrorMessage
    )
    const doneWord = DONE_WORDS[deal]
    return [
      // A change has no page of its own; its record opens the live property's.
      ...(changesPropertyId ? [] : [pageAction({ word: "property", path: `/real-estate/${slug}`, published: status === "active" || status === "ended" })]),
      ...(status === "draft" ? [publishAction(false, () => work.act(id, () => publishDraftRealEstate(id)))] : []),
      ...(status === "active"
        ? [
            {
              tick: "done",
              label: `Mark as ${doneWord.toLowerCase()}`,
              short: doneWord,
              icon: BadgeCheckIcon,
              primary: true,
              view: (dropdown: ActionView) => (
                <DoneQuestion
                  {...dropdown}
                  title={title}
                  deal={deal}
                  work={(shown) => work.work(id, () => markRealEstateDone(id, shown))}
                />
              ),
            },
            {
              tick: "down",
              label: "Take it down",
              short: "Take down",
              icon: CircleXIcon,
              before: takeDown.before,
              view: (dropdown: ActionView) => (
                <ActionQuestion
                  {...dropdown}
                  title={`Take ${title} down?`}
                  description={takeDown.words()}
                  confirmLabel="Take it down"
                  destructive={false}
                  describeError={getRealEstateErrorMessage}
                  work={() => work.work(id, () => takeRealEstateDown(id))}
                />
              ),
            },
          ]
        : []),
      ...(status === "ended"
        ? [{ tick: "again", label: "Post again", icon: RefreshCwIcon, primary: true, act: () => copy(id, postRealEstateAgain) }]
        : []),
      ...(status === "ended" && showAsEnded
        ? [
            {
              tick: "hide",
              label: `Stop showing as ${doneWord}`,
              icon: EyeOffIcon,
              act: () => work.act(id, () => stopShowingRealEstateAsEnded(id)),
            },
          ]
        : []),
      ...(source === "form" && status !== "refused" && !changesPropertyId
        ? [
            {
              tick: "link",
              label: "Email a new private link",
              icon: LinkIcon,
              view: (dropdown: ActionView) => (
                <ActionQuestion
                  {...dropdown}
                  title="Email a new private link?"
                  description="The old link stops working at once, and whoever posted it is emailed the new one."
                  confirmLabel="Email the link"
                  destructive={false}
                  describeError={getRealEstateErrorMessage}
                  work={async () => {
                    const { emailed } = await sendNewPrivateLink(id)
                    if (!emailed) throw new Error("The old link no longer works, but the email with the new one did not go. Try again.")
                  }}
                />
              ),
            },
          ]
        : []),
      ...(editable ? [duplicateAction(() => copy(id, duplicateRealEstate)), ...newsletters.actions(id)] : []),
      deleteAction({
        title: changesPropertyId ? `Delete the change to ${title}?` : `Delete ${title}?`,
        description: () => goesWith([id]),
        describeError: getRealEstateErrorMessage,
        work: () => list.deleteMany(() => removeRealEstate([id])),
      }),
    ]
  }

  const bulk = {
    picks: tab === "waiting" || tab === ALL_TAB ? [] : [
      typeBulk(list, kinds, saveRealEstateKind),
      newsletters.pick(ticked),
    ],
    actions: [
      ...(tab === "active"
        ? [
            list.ask({
              tick: "down",
              label: "Take it down",
              icon: CircleXIcon,
              title: `Take ${these} down?`,
              description: async () =>
                (ticked.length === 1 ? TAKEN_DOWN_WORDS : MANY_TAKEN_DOWN_WORDS) +
                droppedChangesWords(await loadChangesDroppedByEnding(ticked), ticked.length === 1),
              confirmLabel: `Take ${these} down`,
              job: () => list.changeMany(ticked, endRealEstateNow),
            }),
          ]
        : []),
      deleteBulk(list, () => goesWith(ticked), () => removeRealEstate(ticked)),
    ],
    matching: () => loadMatchingRealEstate({ tab, kindId: search.kind, deal: search.deal, filled: search.filled, q: search.q }),
  }

  const narrowed = Boolean(q.trim() || search.kind || search.deal || search.filled)
  const anyRealEstate = page.total > 0 || REAL_ESTATE_TABS.some((each) => tabCounts[each] > 0)
  const openRow = properties.find((property) => property.id === openId)

  const middle = (
    <RecordsList<Row, RealEstateSortColumn>
      name="properties"
      list={{ ...list, open: (id) => (page.reports.some((report) => report.id === id) ? openReport(id) : list.open(id)) }}
      rows={[...page.reports, ...properties]}
      tabs={<ListTabs value={tab} counts={{ ...tabCounts, [ALL_TAB]: page.total }} />}
      search={{ value: q, label: "Search properties by title, address or who listed them" }}
      filters={{
        filters: [
          {
            id: "deal",
            label: "For",
            all: "Sale or rent",
            value: search.deal,
            options: DEALS.map((deal) => ({ value: deal, label: DEAL_LABELS[deal] })),
            onPick: (deal) => setListSearch({ deal, page: undefined }),
          },
          typeFilter("kind", kinds, search.kind, (kind) => setListSearch({ kind, page: undefined })),
          ...filledFilter(data.sections, search.filled, (filled) => setListSearch({ filled, page: undefined })),
          viewsFilter("days", search.days, (days) => setListSearch({ days, page: undefined })),
        ],
        onClear: () => setListSearch(NO_FILTERS),
        counts: () => loadRealEstateFilterCounts({ tab, kindId: search.kind, deal: search.deal, filled: search.filled, q: search.q }),
      }}
      primary={<NewRealEstateDropdown kinds={kinds} filtered={search} />}
      main={{
        key: "title",
        label: "Property",
        cell: (property) => ({
          lead: <RowThumbnail url={property.featuredImage} icon={HouseIcon} />,
          name: property.title,
          line: [
            tab === ALL_TAB ? REAL_ESTATE_STATUS_LABELS[property.status] : "",
            property.report ? `Reported: ${PROPERTY_REPORT_REASON_LABELS[property.report.reason]}` : "",
            property.changesPropertyId ? "Change to an active property" : "",
            DEAL_LABELS[property.deal],
            fullAddressText(property) || property.lister.name || "No address yet",
          ]
            .filter(Boolean)
            .join(" · "),
        }),
      }}
      columns={[
        {
          key: "price",
          label: "Price",
          width: 160,
          narrow: true,
          cellClassName: "tabular-nums",
          why: (property) => (property.units.length ? "The lowest rent of its units" : undefined),
          // A building's price comes from its units, so it is changed there.
          cell: (property) =>
            canChange(property) && !property.units.length ? (
              <PriceCell property={property} onSave={(priceCents) => work.saves(property.id, () => saveRealEstate(property.id, { priceCents }))} />
            ) : (
              priceText(property) || <NoneCell />
            ),
        },
        {
          key: "kind",
          label: "Type",
          width: 150,
          cell: (property) => <TypeValue type={property.kind} />,
          change: (property) =>
            canChange(property)
              ? typeChange({
                  of: property.title,
                  kindId: property.kindId,
                  kinds,
                  onPick: (kindId) => work.saves(property.id, () => changeOne(saveRealEstateKind([property.id], kindId))),
                  onMake: (name) =>
                    work.saves(property.id, async () => {
                      const kind = await saveNewRealEstateKind({ name, color: "slate" })
                      await changeOne(saveRealEstateKind([property.id], kind.id))
                    }),
                })
              : null,
        },
        ...(tab === "ended"
          ? [
              {
                key: "why" as const,
                label: "Why",
                width: 130,
                sortable: false as const,
                cell: (property: Row) => (property.endReason ? END_REASON_LABELS[property.endReason] : <NoneCell />),
              },
            ]
          : []),
        // Only a property that has, or had, a page on the site has views.
        ...(tab === "active" || tab === "ended"
          ? [
              {
                key: "views" as const,
                label: viewsHeading(search.days ?? "all"),
                width: 120,
                cellClassName: "tabular-nums",
                cell: (property: Row) => (page.counts[property.id]?.views ?? 0).toLocaleString(),
              },
            ]
          : []),
        {
          key: "date",
          label: tab === ALL_TAB ? "Updated" : REAL_ESTATE_TAB_DATE_LABELS[tab],
          width: 135,
          cell: (property) =>
            tab === "active" && property.endsAt ? (
              <LastDayCell
                label={`Last day of ${property.title}`}
                at={property.endsAt}
                atLeast={daysArePaid(property)}
                note={lastDayNote(property)}
                onPick={(endsOn) => work.saves(property.id, () => saveRealEstate(property.id, { endsOn }))}
              />
            ) : (
              <RealEstateDate property={property} tab={tab} />
            ),
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={{ sort: "date", direction: startsWith("date") }}
      rename={(property) =>
        canChange(property)
          ? oneName(property.title, REAL_ESTATE_TITLE_MAX, (title) => work.saves(property.id, () => saveRealEstate(property.id, { title })))
          : null
      }
      groups={tab === "waiting" ? NEEDS_GROUPS : undefined}
      actions={(row) =>
        row.report ? [{ tick: "report", label: "Open the report", icon: FlagIcon, act: () => openReport(row.id) }] : actionsOf(row)
      }
      bulk={bulk}
      empty={
        narrowed ? (
          <NoMatches words={q} noun="properties" onClear={() => setListSearch({ q: undefined, ...NO_FILTERS })} />
        ) : tab === "waiting" ? (
          ownersCantAdd ? (
            <>
              Owners can&apos;t add properties. <SettingLink setting="who-can-add">Choose who can</SettingLink>
            </>
          ) : (
            "Nothing needs you. Properties and changes that people send land here."
          )
        ) : anyRealEstate ? (
          tab === ALL_TAB ? "No properties." : `No ${REAL_ESTATE_TAB_LABELS[tab].toLowerCase()} properties.`
        ) : (
          "No properties yet. Make the first one with New property."
        )
      }
      pager={page}
      prefetch={(id) => (list.ids.includes(id) ? propertyCache.prefetch(id) : undefined)}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Property",
      showLabel: "Show the property",
      content: openId ? (
        <RealEstateRecord
          key={openId}
          propertyId={openId}
          title={openRow?.title ?? "Property"}
          read={propertyCache.get.bind(propertyCache)}
          kinds={kinds}
          work={work}
          actionsOf={actionsOf}
          note={notes.noteFor(openId)}
          onSaved={() => {
            propertyCache.forget(openId)
            void onChanged()
          }}
          onAnswered={() => {
            notes.drop([openId])
            return list.answered()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Property"
          icon={<HouseIcon aria-hidden />}
          line={narrowed ? NO_MATCH_LINE : tab === "waiting" ? "What waits for your answer shows here." : "Make a property with New property to see it here."}
          hideLabel="Hide the property"
        />
      ),
    },
  })
}


/** What a property is once it is over. */
const DONE_WORDS = { sale: "Sold", rent: "Rented" } satisfies Record<SiteRealEstate["deal"], string>

/**
 * The last column: when it ends, how long it has waited, when it ended, or
 * when it was last saved. One waiting for its poster to pay asks nothing of
 * the admin, so it gives the day it was approved and never turns orange.
 */
/** A report's row is about a property, and one that waits was sent by somebody, and is answered in its record. */
const canChange = (property: Row) => !property.report && (property.status === "draft" || property.status === "active" || property.status === "ended")

/** The price, or the month's rent, in the box the open property has. */
function PriceCell({ property, onSave }: { property: Row; onSave: (priceCents: number | null) => Promise<unknown> }) {
  const draftOf = (price: string) => ({ ...realEstateDraft(copyOfDetails(property)), price })
  const read = (price: string) => {
    try {
      return { cents: readPriceAmount(price), problem: null }
    } catch (error) {
      return { cents: null, problem: (error as Error).message }
    }
  }
  return (
    <FormCell
      label={`${property.deal === "rent" ? "Rent" : "Price"} of ${property.title}`}
      value={{ price: priceAmountText(property.priceCents) }}
      problem={({ price }) => read(price).problem ?? (property.status === "active" && !price.trim() ? "An active property needs a price." : null)}
      onSave={({ price }) => onSave(read(price).cents)}
      box={({ price }, update) => <RealEstatePriceField idPrefix={`price-${property.id}`} draft={draftOf(price)} update={({ price: next }) => next !== undefined && update({ price: next })} />}
    >
      {({ price }) => priceText({ deal: property.deal, priceCents: read(price).cents }) || <NoneCell />}
    </FormCell>
  )
}

function RealEstateDate({ property, tab }: { property: Row; tab: OrAll<RealEstateTab> }) {
  if (property.report) return <WaitingLabel since={property.report.at} />
  if (property.status === "unpaid" && property.reviewedAt) return `Approved ${formatDate(property.reviewedAt)}`
  if (tab === "waiting") return <WaitingLabel since={property.submittedAt ?? property.createdAt} />
  const at = tab === "active" ? property.endsAt : tab === "ended" ? property.endedAt : property.updatedAt
  return at ? formatDate(at) : <NoneCell />
}

/** Marking it sold or rented, with the tick that keeps its page up. */
function DoneQuestion({
  back,
  onLeave,
  onClose,
  title,
  deal,
  work,
}: ActionView & { title: string; deal: SiteRealEstate["deal"]; work: (shown: boolean) => Promise<unknown> }) {
  const [shown, setShown] = React.useState(false)
  const [run, busy] = useAsyncAction(getRealEstateErrorMessage)
  const id = React.useId()
  const word = DONE_WORDS[deal]
  return (
    <QuestionView
      back={back}
      title={`Mark ${title} as ${word.toLowerCase()}?`}
      description="It leaves the Real estate page at once, with no review. Any change waiting to it is dropped."
      confirmLabel={`Mark as ${word.toLowerCase()}`}
      destructive={false}
      busy={busy}
      onLeave={onLeave}
      onConfirm={() =>
        void run(async () => {
          await work(shown)
          onClose()
        })
      }
    >
      <div className="grid gap-2 text-sm text-muted-foreground">
        <div className="flex items-center gap-2 text-foreground">
          <Checkbox id={id} checked={shown} disabled={busy} onCheckedChange={(next) => setShown(next === true)} />
          <Label htmlFor={id} className="font-normal">
            Show it as {word} on the site
          </Label>
        </div>
        <p>
          {shown
            ? `Its page stays up saying ${word} and keeps its photos. No price shows there.`
            : 'Its page says "No longer available" and drops its photos, floor plans, video and street number.'}
        </p>
        {deal === "sale" && shown ? <p>Ontario asks agents for written consent to advertise a sale.</p> : null}
      </div>
    </QuestionView>
  )
}

/** What taking a property down does, said before it happens. */
const TAKEN_DOWN_WORDS =
  'It leaves the site at once, with no review. Its page then says "No longer available" and drops its photos, floor plans, video and street number.'
const MANY_TAKEN_DOWN_WORDS =
  'They leave the site at once, with no review. Their pages then say "No longer available" and drop their photos, floor plans, videos and street numbers.'

/** The sentence after it when changes wait to what is ending. `one` is a single property, whose change needs no count. */
function droppedChangesWords(changes: number, one: boolean): string {
  if (!changes) return ""
  if (one) return " The change that is waiting is dropped."
  return changes === 1 ? " 1 change that is waiting is dropped." : ` ${changes} changes that are waiting are dropped.`
}

/** What goes with these properties, read before the question is asked. */
async function goesWith(ids: string[]) {
  const { properties, changes, enquiries, viewings, applications, paidSpots } = await loadRealEstateDeleteImpact(ids)
  if (!properties) return `The active ${changes === 1 ? "property stays as it was" : "properties stay as they were"}. Nobody is told.`
  const counted = (count: number, one: string, many?: string) => (count ? [`${count.toLocaleString()} ${plural(count, one, many)}`] : [])
  const people = [
    ...counted(enquiries, "enquiry", "enquiries"),
    ...counted(viewings, "viewing booking"),
    ...counted(applications, "rental application"),
    ...counted(changes, "waiting change"),
  ]
  const total = enquiries + viewings + applications + changes
  const goes = people.length
    ? `${new Intl.ListFormat("en-GB").format(people)} ${total === 1 ? "goes" : "go"} with ${properties === 1 ? "it" : "them"}${applications ? ", the applicants' files included" : ""}. `
    : ""
  const booked = viewings ? "The people who booked are not told. " : ""
  const spots = paidSpots ? `${paidSpots === 1 ? "A featured spot somebody paid for ends" : `${paidSpots} featured spots people paid for end`} too. ` : ""
  return `${goes}${booked}${spots}This can't be undone.`
}
