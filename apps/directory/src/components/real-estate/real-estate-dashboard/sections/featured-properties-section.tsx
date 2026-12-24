import * as React from "react"
import { CalendarClockIcon, DollarSignIcon, MapIcon, StarIcon, XCircleIcon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { ListPager, NoMatches, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { PropertyFact, PropertyRows, PropertyText } from "@/components/directory/property-rows"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import type { RealEstateLoaded, RealEstateSectionProps } from "@/components/real-estate/real-estate-dashboard/load-section"
import { PersonPropertyButton } from "@/components/real-estate/real-estate-dashboard/sections/people-section"
import { FilterPopover } from "@/components/shared/filter-popover"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import { endFeaturedPropertySpot } from "@/lib/api/real-estate/featured"
import { getRealEstateErrorMessage } from "@/lib/api/real-estate/real-estate"
import { formatDate } from "@/lib/format/format-time"
import { formatMoney } from "@/lib/format/money"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { featuredPlanText, featuredWhereText, type FeaturedPropertyRow } from "@/lib/real-estate/real-estate-featured"
import { DEAL_LABELS } from "@/lib/real-estate/real-estate-fields"

type Data = Extract<RealEstateLoaded, { section: "featured" }>

/** A spot's own end, or its property's for the admin's switch, which has none. */
const endOf = (row: FeaturedPropertyRow) => row.endsAt ?? row.propertyEndsAt

/**
 * The Featured properties row (task real-estate/01, Parts 42 and 43), copied
 * from the Events dashboard's Featured events row: every property featured
 * now, by an admin's free switch or by a spot its agent paid for. Filter
 * shows ended spots too. A row opens its spot on the right, with a line that
 * goes to the property. "End the spot" switches an admin's off, or revokes a
 * paid spot with no refund, the same as Revoke on the Listings dashboard's
 * Placements row, which lists property spots as well.
 */
export function FeaturedPropertiesSection({ data, search, frame, onChanged }: RealEstateSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const page = data.page
  const spots = search.spots ?? "running"
  const q = search.q ?? ""
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [ending, setEnding] = React.useState<FeaturedPropertyRow | null>(null)
  // Kept while the window fades out, so its title never loses the name first.
  const lastEnding = useLastValue(ending)
  const [run, busy] = useAsyncAction(getRealEstateErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()

  const rows = page.rows
  const ids = rows.map((row) => row.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openRow = rows.find((row) => row.id === openId) ?? null
  const rightClicked = rightClick ? rows.find((row) => row.id === rightClick.id) : undefined
  const listKey = `${q}|${spots}|${page.page}|${page.pageSize}`

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={StarIcon} label="Featured properties" />}
        end={<PanelReopenButton side="right" label="Show the spot" />}
        menuLabel="More for featured properties"
        search={{
          name: "featured-search",
          label: "Search featured properties by title",
          placeholder: "Search featured properties",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={null}
        filter={
          <FilterPopover
            contentClassName="w-60"
            count={spots === "running" ? 0 : 1}
            onClear={() => setListSearch({ spots: undefined, page: undefined })}
            save={null}
          >
            <FilterRow id="featured-spots" label="Show">
              <Select
                value={spots}
                onValueChange={(value) => setListSearch({ spots: value === "all" ? "all" : undefined, page: undefined })}
              >
                <SelectTrigger id="featured-spots" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="running">Running now</SelectItem>
                  <SelectItem value="all">Ended ones too</SelectItem>
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
      />
      <CrmTable<"property">
        columns={[
          { key: "property", label: "Property", column: "main", className: "min-w-40", sortable: false },
          { key: "plan", label: "Plan", column: "meta", className: "hidden md:hidden @lg:table-cell", sortable: false },
          { key: "ends", label: "Ends", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
        ]}
        sort="property"
        direction="asc"
        onSort={() => undefined}
        empty={
          rows.length > 0 ? null : q.trim() ? (
            <NoMatches
              words={q}
              noun="featured properties"
              onClear={() => setListSearch({ q: undefined, spots: undefined, page: undefined })}
            />
          ) : spots === "running" ? (
            "No property is featured. Open an active property and switch Featured on, or an agent can pay to feature theirs."
          ) : (
            "No property has been featured yet."
          )
        }
      >
        {rows.map((row) => {
          const ends = endOf(row)
          return (
            <CrmTableRow
              key={row.id}
              open={row.id === openId}
              label={row.title}
              onOpen={() => {
                setPressedId(row.id)
                setOpen(row.id)
              }}
              onRightClick={row.running ? (x, y) => setRightClick({ id: row.id, x, y }) : undefined}
            >
              <MainCell name={row.title} line={DEAL_LABELS[row.deal]} />
              <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
                <span className="block max-w-48 truncate">{featuredPlanText(row)}</span>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
                {row.running ? ends ? formatDate(ends) : "" : <Badge variant="outline">Ended</Badge>}
              </TableCell>
            </CrmTableRow>
          )
        })}
      </CrmTable>
      <ListPager page={page.page} pageSize={page.pageSize} total={page.total} />
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={null}
          items={[
            {
              label: "End the spot",
              icon: <XCircleIcon className="size-4" />,
              destructive: true,
              onSelect: () => setEnding(rightClicked),
            },
          ]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Featured spot",
      showLabel: "Show the spot",
      content: openRow ? (
        <SpotRecord key={openRow.id} spot={openRow} busy={busy} onEnd={() => setEnding(openRow)} />
      ) : (
        <EmptyRecord
          title="Featured spot"
          icon={<StarIcon aria-hidden />}
          line="Featured properties show here once one is featured."
          hideLabel="Hide the spot"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={ending !== null}
        onOpenChange={(open) => {
          if (!open) setEnding(null)
        }}
        title={<WrappedTitle>End the spot for {lastEnding?.title}?</WrappedTitle>}
        description={
          lastEnding?.kind === "paid"
            ? "It stops coming first now. Its agent paid for this spot, and nothing is refunded."
            : "It stops coming first now. Switch Featured on in the property to put it back."
        }
        confirmLabel="End the spot"
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!ending) return
            await endFeaturedPropertySpot({ kind: ending.kind, id: ending.id })
            setEnding(null)
            await onChanged()
          })
        }
      />
    ),
  })
}

/** One spot on the right: what was bought or given, until when, and where it shows. */
function SpotRecord({ spot, busy, onEnd }: { spot: FeaturedPropertyRow; busy: boolean; onEnd: () => void }) {
  const ends = endOf(spot)
  const paid =
    spot.kind === "admin"
      ? "Free, from an admin"
      : [
          spot.amount !== null && spot.currency ? formatMoney(spot.amount, spot.currency) : "",
          `by ${spot.buyerEmail ?? "its agent"}`,
        ]
          .filter(Boolean)
          .join(", ")
  return (
    <RecordFrame
      avatar={<StarIcon aria-hidden />}
      title={spot.title}
      line={featuredPlanText(spot)}
      hideLabel="Hide the spot"
      bodyClassName="gap-4 pt-2"
      body={
        <PropertyRows>
          <PersonPropertyButton id={spot.propertyId} title={spot.title} ended={!spot.propertyUp} />
          <PropertyFact icon={<StarIcon />} label="Plan" value={<PropertyText>{featuredPlanText(spot)}</PropertyText>} />
          <PropertyFact icon={<DollarSignIcon />} label="Paid" value={<PropertyText>{paid}</PropertyText>} />
          <PropertyFact
            icon={<CalendarClockIcon />}
            label={spot.running ? "Ends" : "Ended"}
            value={
              <PropertyText>
                {spot.running
                  ? spot.kind === "paid" && spot.endsAt
                    ? `${formatDate(spot.endsAt)}, or when the property ends`
                    : ends
                      ? `When the property ends, ${formatDate(ends)}`
                      : "When the property ends"
                  : [spot.endedAt ? formatDate(spot.endedAt) : "", spot.endedWords].filter(Boolean).join(". ")}
              </PropertyText>
            }
          />
          <PropertyFact
            icon={<MapIcon />}
            label={spot.running ? "Shows" : "Showed"}
            value={<PropertyText>{`${featuredWhereText(spot.neighbourhood)}, with a Featured tag`}</PropertyText>}
          />
        </PropertyRows>
      }
      footer={
        spot.running ? (
          <>
            <FooterState>
              <span className="text-muted-foreground">
                {spot.kind === "paid" ? "Ending it refunds nothing." : "An admin's spot costs nothing."}
              </span>
            </FooterState>
            <Button type="button" variant="outline" disabled={busy} onClick={onEnd}>
              End the spot
            </Button>
          </>
        ) : undefined
      }
    />
  )
}
