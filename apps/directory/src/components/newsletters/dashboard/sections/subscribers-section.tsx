import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { UploadIcon, UserMinusIcon, UsersIcon } from "lucide-react"

import { ContactImportDialog } from "@/components/broadcasts/contact-import"
import { ContactPanel, SubscriberTags } from "@/components/broadcasts/contact-panel"
import { NewContactDropdown } from "@/components/broadcasts/new-contact-dropdown"
import { putBackQuestion, SubscriberNameCell, SubscriberStatus } from "@/components/broadcasts/subscriber-values"
import { TagChips } from "@/components/crm/crm-people-list"
import { pageOf, subscriberSort, subscriberSortDirection, type NewsletterLoaded, type NewsletterSectionProps } from "@/components/newsletters/dashboard/load-section"
import type { PickQuestion } from "@/components/shared/picked-value"
import type { RecordAction } from "@/components/shared/record-footer"
import { BoxCell } from "@/components/shared/table-cells"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { addNewsletterSubscriber, takeOffNewsletterList, type SubscriberRow } from "@/lib/api/newsletters/subscribers"
import { getContactErrorMessage, loadContactsPage, saveContact, setContactsStatus } from "@/lib/api/people/contacts"
import { CONTACT_SEGMENT_STATUSES, type ContactSegmentStatus, segmentStatusLabels } from "@/lib/contacts/contact-segments"
import { formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import type { SubscriberSortColumn } from "@/lib/newsletters/dashboard-search"
import { NEWSLETTER_TAG } from "@/lib/newsletters/settings"

type Data = Extract<NewsletterLoaded, { section: "subscribers" }>

const OFF_WORDS = "They stay in the CRM, and other emails still reach them."
const NOUN = { one: "subscriber", many: "subscribers" }
const START_TAGS = [NEWSLETTER_TAG]

/** The tag is what puts somebody on this list, so taking it off is taking them off the newsletter. */
const askTagOff = (tag: string): PickQuestion | null =>
  tag.toLowerCase() === NEWSLETTER_TAG.toLowerCase()
    ? { title: "Take them off the newsletter?", description: OFF_WORDS, confirmLabel: "Take off" }
    : null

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
      description: OFF_WORDS,
      confirmLabel: "Take off",
      job: () => takeOff(ids),
    })

  const middle = (
    <>
      <RecordsList<SubscriberRow, SubscriberSortColumn | "tags">
        name="newsletter-subscribers"
        list={list}
        rows={rows}
        heading={{ icon: UsersIcon, label: "Subscribers" }}
        search={{ value: q, label: "Search subscribers by email or name" }}
        primary={
          <NewContactDropdown
            noun="subscriber"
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
            width: 160,
            cell: (row) => (
              <SubscriberNameCell
                email={row.email}
                name={{ firstName: row.firstName, lastName: row.lastName }}
                onSave={(name) => work.saves(row.id, () => saveContact({ email: row.email, ...name }))}
              />
            ),
          },
          {
            key: "status",
            label: "Status",
            width: 130,
            change: (row) => ({
              label: `Status of ${row.email}`,
              value: row.status,
              options: CONTACT_SEGMENT_STATUSES.map((status) => ({ value: status, label: segmentStatusLabels[status] })),
              ask: (next) => putBackQuestion(row.email, row.status, next as ContactSegmentStatus),
              onPick: (next) => work.saves(row.id, () => setContactsStatus([row.id], next as ContactSegmentStatus)),
              children: (shown) => <SubscriberStatus status={shown as ContactSegmentStatus} />,
            }),
          },
          {
            key: "tags",
            label: "Tags",
            sortable: false,
            width: 150,
            cell: (row) => (
              <BoxCell
                label={`Tags of ${row.email}: ${row.tags.join(", ") || "none"}`}
                box={
                  <SubscriberTags
                    key={row.tags.join("\n")}
                    contactId={row.id}
                    tags={row.tags}
                    knownTags={knownTags}
                    askOff={askTagOff}
                    onSaved={refresh}
                  />
                }
              >
                <TagChips tags={row.tags} />
              </BoxCell>
            ),
          },
          { key: "from", label: "Came from", width: 170, cell: (row) => row.joinedFrom },
          { key: "joined", label: "Joined", width: 120, cell: (row) => formatDate(row.joinedAt) },
        ]}
        sort={sort}
        direction={direction}
        onSort={(column) => {
          if (column !== "tags") toggleSort(column)
        }}
        usualSort={{ sort: "joined", direction: "desc" }}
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
          askTagOff={askTagOff}
          onChanged={refresh}
          onSegment={(segment) => void navigate({ to: "/admin/crm", search: { tab: "subscribers", segment } })}
          onDeleted={() => void list.answered()}
        />
      ),
    },
  })
}
