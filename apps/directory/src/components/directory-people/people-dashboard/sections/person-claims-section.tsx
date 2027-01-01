import { BadgeCheckIcon } from "lucide-react"

import { useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { SettingLink } from "@/components/directory/setting-link"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { PeopleLoaded, PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { PersonClaimRecord, personClaimStanding, useOpenPersonAction } from "@/components/directory-people/people-dashboard/need-records"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { RequestsList, requestStatusFilter, useRequests } from "@/components/shared/three-panel/requests-list"
import { getPersonClaimErrorMessage } from "@/lib/api/directory-people/claims"
import { requestSortOf } from "@/lib/directory/request-sort"
import { REVIEW_STATUS_LABELS, REVIEW_STATUSES } from "@/lib/directory/review-status"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const NOUN = { one: "claim", many: "claims" }

/**
 * Everybody who asked for a page of their own (task people/01, Part 49),
 * opening on the ones waiting. Those are on Needs you too; the answered ones
 * are only here. There is no Select: handing out pages unread is what the
 * list exists to stop.
 */
export function PersonClaimsSection({ data, search, frame, onChanged }: PeopleSectionProps<Extract<PeopleLoaded, { section: "claims" }>["page"]>) {
  const settings = useSiteSettings()
  const setListSearch = useListSearchNavigate()
  const openPerson = useOpenPersonAction()
  const q = search.q ?? ""
  const { status } = search
  const answeredToo = status !== undefined
  const requests = useRequests({
    noun: NOUN,
    rows: data.claims,
    nameOf: (row) => row.personName,
    standingOf: personClaimStanding,
    answeredToo,
    openId: search.open,
    filterKey: [q, status].join("|"),
    page: data,
    ...requestSortOf(search, answeredToo),
    describeError: getPersonClaimErrorMessage,
    refresh: onChanged,
  })
  const { list } = requests
  const openRow = data.claims.find((claim) => claim.id === search.open)
  const narrowed = Boolean(q.trim() || status)

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RequestsList
        name="person-claims"
        requests={requests}
        tabs={<ListTabs value="claims" />}
        search={{ value: q, label: "Search claims by person or email" }}
        filters={{
          filters: [
            requestStatusFilter({
              value: status,
              waiting: "pending_review",
              options: REVIEW_STATUSES.filter((each) => each !== "pending_verification").map((each) => ({ value: each, label: REVIEW_STATUS_LABELS[each] })),
              onPick: (next) => setListSearch({ status: next, page: undefined }),
            }),
          ],
          onClear: () => setListSearch({ status: undefined, page: undefined }),
        }}
        main={{
          label: "Person",
          cell: (row) => ({
            lead: <PersonPhoto person={row.face} sizes="28px" className="size-7 rounded-full text-xs" />,
            name: row.personName,
            line: row.provedBy ? `Through ${row.provedBy.title}` : row.contactEmail,
          }),
        }}
        actions={(row) => [openPerson(row.personId)]}
        total={data.total}
        empty={
          narrowed ? (
            <NoMatches words={q} noun="claims" onClear={() => setListSearch({ q: undefined, status: undefined, page: undefined })} />
          ) : (
            settings.data?.directory.claimsEnabled === false ? (
              <>
                Claims are off, so nobody can ask for their own page.{" "}
                <SettingLink on="listings" setting="claims">
                  Turn them on
                </SettingLink>
              </>
            ) : (
              "Nothing is waiting. People asking for their own page appear here."
            )
          )
        }
      />
    ),
    right: {
      label: "Claim",
      showLabel: "Show the claim",
      content: openRow ? (
        <PersonClaimRecord key={openRow.id} row={openRow} requests={requests} />
      ) : (
        <EmptyRecord title="Claim" icon={<BadgeCheckIcon aria-hidden />} line={narrowed ? NO_MATCH_LINE : "Nothing to read yet."} hideLabel="Hide the claim" />
      ),
    },
  })
}
