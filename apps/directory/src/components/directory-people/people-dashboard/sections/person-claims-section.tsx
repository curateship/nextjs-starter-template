import * as React from "react"
import { BadgeCheckIcon } from "lucide-react"

import { CrmListHeader } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { PeopleLoaded, PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { PersonClaimRecord } from "@/components/directory-people/people-dashboard/need-records"
import { PeopleTabs } from "@/components/directory-people/people-dashboard/people-tabs"
import { QueueStatusFilter, useKeptNotes, WaitedChip } from "@/components/directory/listings-dashboard/queue-parts"
import { ListPager, NO_MATCH_LINE, NoMatches, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { TableCell } from "@/components/ui/table"
import { REVIEW_STATUS_LABELS, REVIEW_STATUSES } from "@/lib/directory/review-status"
import { formatDate } from "@/lib/format/format-time"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

type Data = Extract<PeopleLoaded, { section: "claims" }>["page"]

/**
 * Everybody who asked for a page of their own (task people/01, Part 49),
 * opening on the ones waiting. Those are on Needs you too; the answered ones
 * are only here. There is no Select: handing out pages unread is what the
 * queue exists to stop.
 */
export function PersonClaimsSection({ data, search, frame, onChanged }: PeopleSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const { status } = search
  const notes = useKeptNotes()
  const [pressedId, setPressedId] = React.useState<string>()
  const ids = data.claims.map((claim) => claim.id)
  const openId = search.open
  const listKey = `${q}|${status ?? ""}|${data.page}`
  useOpenFirstRow(ids, openId, listKey)
  const openRow = data.claims.find((claim) => claim.id === openId) ?? null

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle: (
      <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
        <CrmListHeader
          tabs={<PeopleTabs value="claims" />}
          end={<PanelReopenButton side="right" label="Show the claim" />}
          menuLabel="More for claims"
          search={{
            name: "person-claim-search",
            label: "Search claims by person or email",
            placeholder: "Search claims",
            value: q,
            onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
          }}
          massSelect={null}
          filter={
            <QueueStatusFilter
              id="person-claims-status"
              value={status}
              waiting="pending_review"
              options={REVIEW_STATUSES.filter((each) => each !== "pending_verification").map((each) => ({
                value: each,
                label: REVIEW_STATUS_LABELS[each],
              }))}
            />
          }
        />
        <CrmTable<"name">
          columns={[
            { key: "name", label: "Person", column: "main", className: "min-w-40", sortable: false },
            { key: "waited", label: "Waited", column: "meta", sortable: false },
            { key: "status", label: "Status", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
          ]}
          sort="name"
          direction="asc"
          onSort={() => undefined}
          select={null}
          empty={
            data.claims.length ? null : q.trim() || status ? (
              <NoMatches words={q} noun="claims" onClear={() => setListSearch({ q: undefined, status: undefined, page: undefined })} />
            ) : (
              "Nothing is waiting. People asking for their own page appear here."
            )
          }
        >
          {data.claims.map((claim) => (
            <CrmTableRow
              key={claim.id}
              open={claim.id === openId}
              label={claim.personName}
              onOpen={() => {
                setPressedId(claim.id)
                setOpen(claim.id)
              }}
            >
              <MainCell name={claim.personName} line={claim.provedBy ? `Through ${claim.provedBy.title}` : claim.contactEmail} />
              <TableCell column="meta">
                {claim.status === "pending_review" ? (
                  <WaitedChip since={claim.createdAt} />
                ) : (
                  <span className="text-muted-foreground">{formatDate(claim.reviewedAt ?? claim.createdAt)}</span>
                )}
              </TableCell>
              <TableCell column="meta" className="hidden md:hidden @xl:table-cell">
                <Chip muted>{REVIEW_STATUS_LABELS[claim.status]}</Chip>
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
        <ListPager page={data.page} pageSize={data.pageSize} total={data.total} />
      </div>
    ),
    right: {
      label: "Claim",
      showLabel: "Show the claim",
      content: openRow ? (
        <PersonClaimRecord
          key={openRow.id}
          claim={openRow}
          {...notes.noteFor(openRow.id)}
          onDecided={() => {
            notes.drop([openRow.id])
            void onChanged()
          }}
        />
      ) : (
        <EmptyRecord
          title="Claim"
          icon={<BadgeCheckIcon aria-hidden />}
          line={data.total ? "Click a claim to see it here." : q.trim() || status ? NO_MATCH_LINE : "Nothing to read yet."}
          hideLabel="Hide the claim"
        />
      ),
    },
    windows: null,
  })
}
