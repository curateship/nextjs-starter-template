import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import {
  BookmarkIcon,
  BriefcaseBusinessIcon,
  CalendarIcon,
  CalendarPlusIcon,
  CircleDotIcon,
  GlobeIcon,
  HouseIcon,
  MapPinIcon,
  MergeIcon,
  PhoneIcon,
  StoreIcon,
  TagIcon,
  UserRoundIcon,
  XIcon,
} from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { ProofLink, type SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/directory/row-thumbnail"
import { ActionQuestion } from "@/components/shared/action-question"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { Button } from "@/components/ui/button"
import {
  type DuplicatePair,
  type DuplicateSide,
  type DuplicatesPage,
  getDuplicatesErrorMessage,
  markPairNotDuplicate,
  mergeDuplicateListings,
} from "@/lib/api/directory/duplicates"
import { describeListingPairMatch } from "@/lib/directory/listing-duplicates"
import { DIRECTORY_LISTING_STATUS_LABELS, type ListingStatus } from "@/lib/directory/listing-status"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

const NOUN = { one: "pair", many: "pairs" }
const pairName = ({ first, second }: DuplicatePair) => `${first.title} and ${second.title}`

/**
 * Pairs of listings that look like the same place, by the rule in
 * `lib/directory/listing-duplicates.ts` (Tyler's pick, 24 Nov 2026: "Merge
 * duplicate listings"). No Select: somebody has to pick which one stays, a
 * pair at a time. Keep asks first, because a merge can't be undone.
 */
export function DuplicatesSection({ data, search, frame, onChanged }: SectionProps<DuplicatesPage>) {
  const setListSearch = useListSearchNavigate()
  const navigate = useNavigate()
  const q = search.q ?? ""
  const direction = search.direction ?? "asc"
  const onSort = useListSort<"name">({ sort: "name", direction })
  const work = useRecordWork({ describeError: getDuplicatesErrorMessage, refresh: onChanged })
  const list = useRecordsList({
    noun: NOUN,
    rows: data.pairs.map((pair) => ({ id: pair.id, name: pairName(pair) })),
    openId: search.open,
    filterKey: q,
    listKey: [q, direction, data.page, data.pageSize].join("|"),
    work,
    describeError: getDuplicatesErrorMessage,
  })
  const openPair = data.pairs.find((pair) => pair.id === search.open)

  const actionsOf = ({ first, second, id }: DuplicatePair): RecordAction[] => {
    const open = (tick: string, which: string, listing: string): RecordAction => ({
      tick,
      label: `Open the ${which} one`,
      short: which === "older" ? "Older" : "Newer",
      icon: StoreIcon,
      act: () => void navigate({ to: "/admin/listings", search: { open: listing } }),
    })
    return [
      {
        tick: "not-duplicate",
        label: "Not a duplicate",
        icon: XIcon,
        view: (dropdown) => (
          <ActionQuestion
            {...dropdown}
            title="Are these two different places?"
            description={`${placeWords(first)} and ${placeWords(second)} both stay as they are. They won't show here as a pair again.`}
            confirmLabel="Not a duplicate"
            describeError={getDuplicatesErrorMessage}
            work={async () => {
              await markPairNotDuplicate(first.id, second.id)
              // From a right-click it may not be the open one, which stays open.
              await (id === search.open ? list.answered() : work.refresh())
            }}
          />
        ),
      },
      open("open-older", "older", first.id),
      open("open-newer", "newer", second.id),
    ]
  }

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<DuplicatePair, string>
        name="duplicates"
        list={list}
        rows={data.pairs}
        tabs={<ListTabs value="duplicates" />}
        search={{ value: q, label: "Search possible duplicates by either name" }}
        main={{
          key: "name",
          label: "Listings",
          cell: (pair) => ({
            lead: <RowThumbnail url={pair.first.featuredImage || pair.second.featuredImage} icon={StoreIcon} />,
            name: pairName(pair),
            line: describeListingPairMatch(pair.matched),
          }),
        }}
        columns={[
          {
            key: "address",
            label: "Address",
            sortable: false,
            width: 200,
            cellClassName: "max-w-60 truncate",
            cell: (pair) => pair.first.address || pair.second.address || <NoneCell />,
          },
        ]}
        sort="name"
        direction={direction}
        onSort={() => onSort("name")}
        usualSort={{ sort: "name", direction: "asc" }}
        actions={actionsOf}
        bulk={null}
        pager={data}
        empty={
          q.trim() ? (
            <NoMatches words={q} noun="possible duplicates" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            "No two listings look like the same place. Two listings at one street address with very close names show here."
          )
        }
      />
    ),
    right: {
      label: "Pair",
      showLabel: "Show the pair",
      content: openPair ? (
        <PairRecord
          key={openPair.id}
          pair={openPair}
          busy={work.busy}
          actions={actionsOf(openPair)}
          onMerge={(keep, gone) =>
            work.run(async () => {
              await mergeDuplicateListings(keep.id, gone.id)
              await list.answered()
            })
          }
        />
      ) : (
        <EmptyRecord
          title="Pair"
          icon={<MergeIcon aria-hidden />}
          line={data.total ? "Click a pair to compare the two here." : q.trim() ? NO_MATCH_LINE : "Nothing to compare."}
          hideLabel="Hide the pair"
        />
      ),
    },
  })
}

/** A place by its name and address, so two of one name can be told apart. */
const placeWords = (side: DuplicateSide) => (side.address ? `${side.title}, ${side.address},` : side.title)

/** What a merge does, said before it happens. */
function mergeWords(keep: DuplicateSide, gone: DuplicateSide) {
  return [
    `The copy at /${gone.slug} is deleted, and everything that pointed at it moves to ${keep.title}: saves, follows, events, deals, its cards in posts, reports and its owner, if this one has none.`,
    `${keep.title} keeps its own name, photo, hours, description and categories.`,
    `The old address /${gone.slug} forwards to /${keep.slug}. Its past views stay counted under the old address.`,
    // Keeping a draft over a published listing takes the place off the public site until the draft is published.
    keep.status === "draft" && gone.status === "published"
      ? `${keep.title} is a draft, so the place has no public page until it is published.`
      : null,
    "This cannot be undone.",
  ]
    .filter(Boolean)
    .join(" ")
}

function PairRecord({
  pair: { first, second, matched },
  busy,
  actions,
  onMerge,
}: {
  pair: DuplicatePair
  busy: boolean
  actions: RecordAction[]
  onMerge: (keep: DuplicateSide, gone: DuplicateSide) => Promise<unknown>
}) {
  const [merging, setMerging] = React.useState<{ keep: DuplicateSide; gone: DuplicateSide } | null>(null)
  // Held while the question closes, so its words stay.
  const asked = useLastValue(merging)
  return (
    <RecordFrame
      avatar={<MergeIcon aria-hidden />}
      title={first.title}
      line={`Possible duplicate · ${describeListingPairMatch(matched)}`}
      hideLabel="Hide the pair"
      body={
        <>
          <SideCard side={first} which="older" busy={busy} onKeep={() => setMerging({ keep: first, gone: second })} />
          <SideCard side={second} which="newer" busy={busy} onKeep={() => setMerging({ keep: second, gone: first })} />
          <QuestionDropdown
            open={merging !== null}
            onOpenChange={(open) => (open ? undefined : setMerging(null))}
            title={asked ? `Keep ${asked.keep.title} and merge the other into it?` : ""}
            description={asked ? mergeWords(asked.keep, asked.gone) : null}
            confirmLabel="Merge"
            destructive
            loading={busy}
            onConfirm={() => {
              if (merging) void onMerge(merging.keep, merging.gone)
            }}
          />
        </>
      }
      footer={<RecordFooter kind="duplicate" defaults={["not-duplicate"]} label="More for this pair" actions={actions} />}
    />
  )
}

function SideCard({ side, which, busy, onKeep }: { side: DuplicateSide; which: "older" | "newer"; busy: boolean; onKeep: () => void }) {
  const words = (value: React.ReactNode) => ({ value: value || "None", tone: value ? ("plain" as const) : ("empty" as const) })
  const count = (value: number) => ({ value: value.toLocaleString(), tone: value ? ("plain" as const) : ("empty" as const) })
  return (
    <PanelCard storageId={`duplicate-${which}`} icon={<StoreIcon />} title={side.title} meta={which === "older" ? "Older" : "Newer"}>
      <div className="grid gap-3">
        <PropertyRows>
          <PropertyFact icon={<CircleDotIcon />} label="Status" value={DIRECTORY_LISTING_STATUS_LABELS[side.status as ListingStatus] ?? side.status} />
          <PropertyFact icon={<MapPinIcon />} label="Address" {...words(side.address)} />
          <PropertyFact icon={<PhoneIcon />} label="Phone" {...words(side.phone)} />
          <PropertyFact icon={<GlobeIcon />} label="Website" {...words(side.website && <ProofLink url={side.website} />)} />
          <PropertyFact icon={<UserRoundIcon />} label="Owner" {...words(side.owner)} />
          <PropertyFact icon={<BookmarkIcon />} label="Saves" {...count(side.saves)} />
          <PropertyFact icon={<CalendarIcon />} label="Events" {...count(side.events)} />
          <PropertyFact icon={<TagIcon />} label="Deals" {...count(side.deals)} />
          <PropertyFact icon={<BriefcaseBusinessIcon />} label="Jobs" {...count(side.jobs)} />
          <PropertyFact icon={<HouseIcon />} label="Properties" {...count(side.properties)} />
          <PropertyFact icon={<CalendarPlusIcon />} label="Added" value={<PropertyDate value={side.createdAt} />} />
        </PropertyRows>
        {/* The two buttons read the same on screen, each under its own name. Read aloud, they have only their words. */}
        <Button type="button" size="sm" className="w-fit" disabled={busy} aria-label={`Keep ${side.title}, the ${which} one`} onClick={onKeep}>
          Keep this one
        </Button>
      </div>
    </PanelCard>
  )
}
