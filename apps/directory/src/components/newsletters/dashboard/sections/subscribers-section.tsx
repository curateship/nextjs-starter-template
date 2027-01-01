import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { UploadIcon, UserMinusIcon, UsersIcon } from "lucide-react"

import { ContactImportDialog } from "@/components/broadcasts/contact-import"
import { ContactPanel } from "@/components/broadcasts/contact-panel"
import { NewContactDropdown } from "@/components/broadcasts/new-contact-dropdown"
import { Dot } from "@/components/crm/crm-table"
import { pageOf, subscriberSort, subscriberSortDirection, type NewsletterLoaded, type NewsletterSectionProps } from "@/components/newsletters/dashboard/load-section"
import type { RecordAction } from "@/components/shared/record-footer"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { addNewsletterSubscriber, takeOffNewsletterList, type SubscriberRow } from "@/lib/api/newsletters/subscribers"
import { getContactErrorMessage, loadContactsPage } from "@/lib/api/people/contacts"
import { segmentStatusDotClassName, segmentStatusLabels, segmentStatusPillClassName } from "@/lib/contacts/contact-segments"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import type { SubscriberSortColumn } from "@/lib/newsletters/dashboard-search"
import { NEWSLETTER_TAG } from "@/lib/newsletters/settings"
import { cn } from "@/lib/utils"

type Data = Extract<NewsletterLoaded, { section: "subscribers" }>

const NOUN = { one: "subscriber", many: "subscribers" }
const START_TAGS = [NEWSLETTER_TAG]

/**
 * The Subscribers row (task newsletters/01, Parts 7 and 8): the CRM's people with
 * the tag "Newsletter". Adding, importing and the person on the right are the
 * CRM's own, so somebody here and in CRM → Subscribers is one person.
 */
export function SubscribersSection({ data, search, frame, onChanged }: NewsletterSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const navigate = useNavigate()
  const { rows, total } = data.page
  const q = search.q ?? ""
  const openId = search.open
  const { sort, direction } = subscriberSort(search)
  const toggleSort = useListSort<SubscriberSortColumn>({ sort, direction }, subscriberSortDirection)
  const { page, size } = pageOf(search)

  /** The tags and segments the CRM's own forms and panel offer. */
  const crm = useLoad(() => loadContactsPage({ limit: 1 }), getContactErrorMessage, { remember: "newsletter-subscribers-crm" })
  const knownTags = crm.data?.tags ?? START_TAGS

  const [refreshes, setRefreshes] = React.useState(0)
  const refresh = async () => {
    await onChanged()
    crm.retry()
    setRefreshes((count) => count + 1)
  }

  const [importing, setImporting] = React.useState(false)
  const work = useRecordWork({ describeError: getNewsletterErrorMessage, refresh })
  const list = useRecordsList({
    noun: NOUN,
    rows: rows.map((row) => ({ id: row.id, name: row.email })),
    openId,
    filterKey: q,
    listKey: [q, sort, direction, page, size].join("|"),
    work,
    describeError: getNewsletterErrorMessage,
  })
  const { ticked } = list

  /** Off the newsletter is off this list, so the next one opens, as after a delete. */
  const takeOff = (ids: string[]) =>
    list.deleteMany(async () => {
      await takeOffNewsletterList(ids)
      return { done: ids, kept: [] }
    })
  const takeOffAction = (title: string, ids: string[]): RecordAction =>
    list.ask({
      tick: "take-off",
      label: "Take off the newsletter",
      icon: UserMinusIcon,
      title,
      description: "They stay in the CRM, and other emails still reach them.",
      confirmLabel: "Take off",
      job: () => takeOff(ids),
    })

  const middle = (
    <>
      <RecordsList<SubscriberRow, SubscriberSortColumn | "name" | "from" | "status">
        name="newsletter-subscribers"
        list={list}
        rows={rows}
        heading={{ icon: UsersIcon, label: "Subscribers" }}
        search={{ value: q, label: "Search subscribers by email or name" }}
        primary={
          <NewContactDropdown
            knownTags={knownTags}
            startTags={START_TAGS}
            save={addNewsletterSubscriber}
            onCreated={async (id) => {
              await refresh()
              setListSearch({ open: id })
            }}
            onImport={() => setImporting(true)}
          />
        }
        menuItems={[{ label: "Import a CSV file", icon: <UploadIcon className="size-4" />, onClick: () => setImporting(true) }]}
        main={{ key: "email", label: "Email", cell: (row) => ({ name: row.email }) }}
        columns={[
          {
            key: "name",
            label: "Name",
            sortable: false,
            className: "hidden md:hidden @[50rem]:table-cell",
            cellClassName: "max-w-44 truncate",
            cell: (row) => row.name || "-",
          },
          {
            key: "from",
            label: "Where they joined",
            sortable: false,
            className: "hidden md:hidden @lg:table-cell",
            cellClassName: "max-w-56 truncate",
            cell: (row) => row.joinedFrom,
          },
          { key: "joined", label: "Joined", className: "hidden md:hidden @2xl:table-cell", cell: (row) => formatDate(row.joinedAt) },
          {
            key: "status",
            label: "Status",
            sortable: false,
            cell: (row) => (
              <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap", segmentStatusPillClassName[row.status])}>
                <Dot className={cn("size-1.5", segmentStatusDotClassName[row.status])} />
                {segmentStatusLabels[row.status]}
              </span>
            ),
          },
        ]}
        sort={sort}
        direction={direction}
        onSort={(column) => {
          if (column === "email" || column === "joined") toggleSort(column)
        }}
        actions={(row) => [takeOffAction(`Take ${row.email} off the newsletter?`, [row.id])]}
        bulk={{ actions: [takeOffAction(`Take ${list.these} off the newsletter?`, ticked)] }}
        empty={
          q.trim() ? (
            <NoMatches words={q} noun="subscribers" onClear={() => setListSearch({ q: undefined })} />
          ) : (
            "No subscribers yet. Somebody who joins through a sign-up box shows here."
          )
        }
        pager={{ page, pageSize: size, total }}
      />
      {importing ? <ContactImportDialog knownTags={knownTags} startTags={START_TAGS} onClose={() => setImporting(false)} onImported={refresh} /> : null}
    </>
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Subscriber",
      showLabel: "Show the subscriber",
      content: (
        <ContactPanel
          key={openId ?? "none"}
          contactId={openId}
          knownTags={knownTags}
          segments={crm.data?.segments ?? []}
          refreshes={refreshes}
          onChanged={refresh}
          onSegment={(segment) => void navigate({ to: "/admin/crm", search: { tab: "subscribers", segment } })}
          onDeleted={() => void list.answered()}
        />
      ),
    },
  })
}
