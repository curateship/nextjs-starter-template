import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CalendarClockIcon, DollarSignIcon, MapIcon, StarIcon, UserRoundIcon, XCircleIcon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import type { PeopleLoaded, PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { PeopleTabs } from "@/components/directory-people/people-dashboard/people-tabs"
import { ListPager, NoMatches, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { PropertyButton, PropertyFact, PropertyRows, PropertyText } from "@/components/directory/property-rows"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { FilterPopover } from "@/components/shared/filter-popover"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import { endFeaturedPersonSpot } from "@/lib/api/directory-people/featured"
import { getPersonErrorMessage } from "@/lib/api/directory-people/people"
import { featuredPersonPlanText, type FeaturedPersonRow } from "@/lib/directory-people/featured-people"
import { formatDate } from "@/lib/format/format-time"
import { formatMoney } from "@/lib/format/money"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

type Data = Extract<PeopleLoaded, { section: "featured" }>["page"]

/**
 * Everybody who comes first on the People page (task people/01, Part 55), by
 * an admin's free switch or a spot they paid for, copied from the Real estate
 * dashboard's Featured properties. "End the spot" switches an admin's off, or
 * revokes a paid one with no refund.
 */
export function FeaturedPeopleSection({ data, search, frame, onChanged }: PeopleSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const spots = search.spots ?? "running"
  const q = search.q ?? ""
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [ending, setEnding] = React.useState<FeaturedPersonRow | null>(null)
  // Kept while the window fades out, so its title never loses the name first.
  const lastEnding = useLastValue(ending)
  const [run, busy] = useAsyncAction(getPersonErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()

  const { rows } = data
  const ids = rows.map((row) => row.id)
  const openId = search.open
  const listKey = `${q}|${spots}|${data.page}|${data.pageSize}`
  useOpenFirstRow(ids, openId, listKey)
  const openRow = rows.find((row) => row.id === openId) ?? null
  const rightClicked = rightClick ? rows.find((row) => row.id === rightClick.id) : undefined

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle: (
      <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
        <CrmListHeader
          tabs={<PeopleTabs value="featured" />}
          end={<PanelReopenButton side="right" label="Show the spot" />}
          menuLabel="More for featured people"
          search={{
            name: "featured-people-search",
            label: "Search featured people by name",
            placeholder: "Search featured people",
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
              <FilterRow id="featured-people-spots" label="Show">
                <Select value={spots} onValueChange={(value) => setListSearch({ spots: value === "all" ? "all" : undefined, page: undefined })}>
                  <SelectTrigger id="featured-people-spots" className="h-8 w-full">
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
        <CrmTable<"person">
          columns={[
            { key: "person", label: "Person", column: "main", className: "min-w-40", sortable: false },
            { key: "plan", label: "Plan", column: "meta", className: "hidden md:hidden @lg:table-cell", sortable: false },
            { key: "ends", label: "Ends", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
          ]}
          sort="person"
          direction="asc"
          onSort={() => undefined}
          select={null}
          empty={
            rows.length ? null : q.trim() ? (
              <NoMatches words={q} noun="featured people" onClear={() => setListSearch({ q: undefined, spots: undefined, page: undefined })} />
            ) : spots === "running" ? (
              "Nobody is featured. Open a published person and switch Featured on, or they can pay for a spot on their own page."
            ) : (
              "Nobody has been featured yet."
            )
          }
        >
          {rows.map((row) => (
            <CrmTableRow
              key={row.id}
              open={row.id === openId}
              label={row.name}
              onOpen={() => {
                setPressedId(row.id)
                setOpen(row.id)
              }}
              onRightClick={row.running ? (x, y) => setRightClick({ id: row.id, x, y }) : undefined}
            >
              <MainCell name={row.name} line={row.role?.name ?? "No role"} />
              <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
                <span className="block max-w-48 truncate">{featuredPersonPlanText(row)}</span>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
                {row.running ? row.endsAt ? formatDate(row.endsAt) : "Until switched off" : <Badge variant="outline">Ended</Badge>}
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
        <ListPager page={data.page} pageSize={data.pageSize} total={data.total} />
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
    ),
    right: {
      label: "Featured spot",
      showLabel: "Show the spot",
      content: openRow ? (
        <SpotRecord key={openRow.id} spot={openRow} busy={busy} onEnd={() => setEnding(openRow)} />
      ) : (
        <EmptyRecord
          title="Featured spot"
          icon={<StarIcon aria-hidden />}
          line="Featured people show here once somebody is featured."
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
        title={<WrappedTitle>End the spot for {lastEnding?.name}?</WrappedTitle>}
        description={
          lastEnding?.kind === "paid"
            ? "They stop coming first now. They paid for this spot, and nothing is refunded."
            : "They stop coming first now. Switch Featured on in the person to put it back."
        }
        confirmLabel="End the spot"
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!ending) return
            await endFeaturedPersonSpot({ kind: ending.kind, id: ending.id })
            setEnding(null)
            await onChanged()
          })
        }
      />
    ),
  })
}

/** One spot on the right: what was bought or given, until when, and where it shows. */
function SpotRecord({ spot, busy, onEnd }: { spot: FeaturedPersonRow; busy: boolean; onEnd: () => void }) {
  const navigate = useNavigate()
  const paid =
    spot.kind === "admin"
      ? "Free, from an admin"
      : [spot.amount !== null && spot.currency ? formatMoney(spot.amount, spot.currency) : "", `by ${spot.buyerEmail ?? "a deleted account"}`]
          .filter(Boolean)
          .join(", ")
  return (
    <RecordFrame
      avatar={<StarIcon aria-hidden />}
      title={spot.name}
      line={featuredPersonPlanText(spot)}
      hideLabel="Hide the spot"
      bodyClassName="gap-4 pt-2"
      body={
        <PropertyRows>
          <PropertyButton
            icon={<UserRoundIcon />}
            label="Person"
            value={<PropertyText>{spot.name}</PropertyText>}
            onClick={() => void navigate({ to: "/admin/people", search: { open: spot.personId } })}
          />
          <PropertyFact icon={<StarIcon />} label="Plan" value={<PropertyText>{featuredPersonPlanText(spot)}</PropertyText>} />
          <PropertyFact icon={<DollarSignIcon />} label="Paid" value={<PropertyText>{paid}</PropertyText>} />
          <PropertyFact
            icon={<CalendarClockIcon />}
            label={spot.running ? "Ends" : "Ended"}
            value={
              <PropertyText>
                {spot.running
                  ? spot.endsAt
                    ? formatDate(spot.endsAt)
                    : "When an admin switches it off"
                  : [spot.endedAt ? formatDate(spot.endedAt) : "", spot.endedWords].filter(Boolean).join(". ")}
              </PropertyText>
            }
          />
          <PropertyFact
            icon={<MapIcon />}
            label={spot.running ? "Shows" : "Showed"}
            value={<PropertyText>First on the People page, in each group and on role pages, with a Featured tag</PropertyText>}
          />
        </PropertyRows>
      }
      state={
        spot.running ? (
          <span className="text-muted-foreground">
            {spot.kind === "paid" ? "Ending it refunds nothing." : "An admin's spot costs nothing."}
          </span>
        ) : undefined
      }
      footer={
        spot.running ? (
          <Button type="button" variant="outline" disabled={busy} onClick={onEnd}>
            End the spot
          </Button>
        ) : undefined
      }
    />
  )
}
