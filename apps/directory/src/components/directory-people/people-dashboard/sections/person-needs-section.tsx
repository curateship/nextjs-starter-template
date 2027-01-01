import * as React from "react"
import { UsersIcon } from "lucide-react"

import { useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { SettingLink } from "@/components/directory/setting-link"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { PeopleLoaded, PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { NeedRecord } from "@/components/directory-people/people-dashboard/need-records"
import { NewPersonDropdown } from "@/components/directory-people/people-dashboard/new-person-dropdown"
import { personCache, usePersonActions } from "@/components/directory-people/people-dashboard/person-actions"
import { PersonRecord } from "@/components/directory-people/people-dashboard/person-record"
import { PersonPhoto } from "@/components/directory-people/person-photo"
import { useNewsletterPicks } from "@/components/newsletters/newsletter-picks"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { needStanding, RequestsList, useRequests } from "@/components/shared/three-panel/requests-list"
import { getPersonErrorMessage } from "@/lib/api/directory-people/people"
import { requestSortOf } from "@/lib/directory/request-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const NOUN = { one: "request", many: "requests" }

/**
 * Needs you and Waiting (task people/01, Part 1): who, why, and since when. A
 * take-down opens the person, and the rest open what was sent.
 */
export function PersonNeedsSection({ data, tab, search, frame, onChanged }: PeopleSectionProps<Extract<PeopleLoaded, { section: "people" }>> & { tab: "needs" | "waiting" }) {
  const settings = useSiteSettings()
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const { needs, tabCounts, total } = data.page
  const requests = useRequests({
    noun: NOUN,
    rows: needs,
    nameOf: (need) => need.name,
    standingOf: needStanding,
    openId: search.open,
    filterKey: [tab, q].join("|"),
    page: data.page,
    ...requestSortOf(search),
    describeError: getPersonErrorMessage,
    refresh: () => {
      personCache.forget()
      return onChanged()
    },
  })
  const { list, work } = requests
  const actionsOf = usePersonActions({ work, list, newsletters: useNewsletterPicks("people") })
  React.useEffect(() => () => personCache.forget(), [])
  const openNeed = needs.find((need) => need.id === search.open)

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RequestsList
        name="people-needs"
        requests={requests}
        tabs={<ListTabs value={tab} counts={tabCounts} />}
        search={{ value: q, label: "Search by name" }}
        primary={<NewPersonDropdown />}
        main={{
          label: "Person",
          cell: (need) => ({
            lead: <PersonPhoto person={need.face} color={need.face.color ?? undefined} sizes="28px" className="size-7 rounded-full text-xs" />,
            name: need.name,
            line: need.why,
          }),
        }}
        total={total}
        empty={
          q.trim() ? (
            <NoMatches words={q} noun="requests" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : tab === "needs" ? (
            "Nothing needs you."
          ) : (
            settings.data?.people.suggestions === false ? (
              <>
                Suggestions are off, so visitors can&apos;t suggest a person. <SettingLink setting="suggestions">Turn them on</SettingLink>
              </>
            ) : (
              "Nothing is waiting."
            )
          )
        }
      />
    ),
    right: {
      label: "Request",
      showLabel: "Show the request",
      content: openNeed && openNeed.kind !== "takeDown" ? (
        <NeedRecord key={openNeed.id} kind={openNeed.kind} id={openNeed.id} name={openNeed.name} requests={requests} onGone={list.skip} />
      ) : openNeed ? (
        <PersonRecord
          key={openNeed.id}
          personId={openNeed.id}
          name={openNeed.name}
          read={personCache.get.bind(personCache)}
          roles={data.roles}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            personCache.forget(openNeed.id)
            void onChanged()
          }}
          onAnswered={list.skip}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Request"
          icon={<UsersIcon aria-hidden />}
          line={list.ids.length ? "Click a request to see it here." : q.trim() ? NO_MATCH_LINE : "What waits for your answer shows here."}
          hideLabel="Hide the request"
        />
      ),
    },
  })
}
