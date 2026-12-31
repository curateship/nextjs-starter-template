import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { UploadIcon, UserMinusIcon } from "lucide-react"

import { ContactImportDialog } from "@/components/broadcasts/contact-import"
import { ContactPanel } from "@/components/broadcasts/contact-panel"
import { NewContactDropdown } from "@/components/broadcasts/new-contact-dropdown"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, Dot, MainCell } from "@/components/crm/crm-table"
import { ListPager, NoMatches, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { pageOf, subscriberSort, subscriberSortDirection, type NewsletterLoaded, type NewsletterSectionProps } from "@/components/newsletters/dashboard/load-section"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { TableCell } from "@/components/ui/table"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { addNewsletterSubscriber, takeOffNewsletterList, type SubscriberRow } from "@/lib/api/newsletters/subscribers"
import { getContactErrorMessage, loadContactsPage } from "@/lib/api/people/contacts"
import { segmentStatusDotClassName, segmentStatusLabels, segmentStatusPillClassName } from "@/lib/contacts/contact-segments"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"
import type { SubscriberSortColumn } from "@/lib/newsletters/dashboard-search"
import { NEWSLETTER_TAG } from "@/lib/newsletters/settings"
import { cn } from "@/lib/utils"

type Data = Extract<NewsletterLoaded, { section: "subscribers" }>

const START_TAGS = [NEWSLETTER_TAG]

/**
 * The Subscribers row (task newsletters/01, Parts 7 and 8): the CRM's people with
 * the tag "Newsletter". Adding, importing and the person on the right are the
 * CRM's own, so somebody here and in CRM → Subscribers is one person.
 */
export function SubscribersSection({ data, search, frame, onChanged }: NewsletterSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const openRecord = useOpenRecord()
  const navigate = useNavigate()
  const { rows, total } = data.page
  const q = search.q ?? ""
  const openId = search.open
  const { sort, direction } = subscriberSort(search)
  const toggleSort = useListSort<SubscriberSortColumn>({ sort, direction }, subscriberSortDirection)
  const { page, size } = pageOf(search)
  const ids = rows.map((row) => row.id)
  const listKey = `${q}|${sort}|${direction}|${page}|${size}`
  useOpenFirstRow(ids, openId, listKey)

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
  const [selecting, setSelecting] = React.useState(false)
  const selection = useSelection()
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [asking, setAsking] = React.useState<SubscriberRow[] | null>(null)
  const asked = useLastValue(asking)
  const [run, busy] = useAsyncAction(getNewsletterErrorMessage)

  const takeOff = async (list: SubscriberRow[]) => {
    const gone = list.map((row) => row.id)
    await takeOffNewsletterList(gone)
    selection.clear()
    setAsking(null)
    await refresh()
    if (openId && gone.includes(openId)) openRecord(undefined)
  }
  const toggleSelect = (tickId?: string) => {
    selection.setSelected(new Set(selecting || !tickId ? [] : [tickId]))
    setSelecting(!selecting)
  }
  const ticked = rows.filter((row) => selection.selected.has(row.id))
  const clicked = rightClick ? rows.find((row) => row.id === rightClick.id) : undefined

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: openId,
    middle: (
      <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
        <CrmListHeader
          tabs={
            <>
              <PanelReopenButton side="left" label="Show the page" />
              <h2 className="truncate text-sm font-medium">Subscribers</h2>
            </>
          }
          end={<PanelReopenButton side="right" label="Show the subscriber" />}
          selected={
            selecting && ticked.length ? (
              <SelectedMenu
                count={ticked.length}
                busy={busy}
                onClear={selection.clear}
                pages={{}}
                main={(menu) => (
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      setAsking(ticked)
                    }}
                  >
                    <UserMinusIcon className="size-4" />
                    Take off the newsletter
                  </SelectedMenuRow>
                )}
              />
            ) : null
          }
          menuLabel="More for subscribers"
          search={{
            name: "newsletter-subscribers-search",
            label: "Search subscribers by email or name",
            placeholder: "Search subscribers",
            value: q,
            onChange: (words) => setListSearch({ q: words.trim() ? words : undefined, page: undefined }),
          }}
          massSelect={{ on: selecting, onToggle: () => toggleSelect() }}
          primary={
            <NewContactDropdown
              knownTags={knownTags}
              startTags={START_TAGS}
              save={addNewsletterSubscriber}
              onCreated={async (id) => {
                await refresh()
                openRecord(id)
              }}
              onImport={() => setImporting(true)}
            />
          }
          menuItems={[{ label: "Import a CSV file", icon: <UploadIcon className="size-4" />, onClick: () => setImporting(true) }]}
        />
        <CrmTable<SubscriberSortColumn | "name" | "from" | "status">
          columns={[
            { key: "email", label: "Email", column: "main", className: "min-w-40" },
            { key: "name", label: "Name", column: "meta", sortable: false, className: "hidden md:hidden @3xl:table-cell" },
            { key: "from", label: "Where they joined", column: "meta", sortable: false, className: "hidden md:hidden @lg:table-cell" },
            { key: "joined", label: "Joined", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
            { key: "status", label: "Status", column: "preview", sortable: false },
          ]}
          sort={sort}
          direction={direction}
          onSort={(column) => {
            if (column === "email" || column === "joined") toggleSort(column)
          }}
          select={selecting ? { noun: "subscribers", disabled: !ids.length, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) } : null}
          empty={
            rows.length ? null : q.trim() ? (
              <NoMatches words={q} noun="subscribers" onClear={() => setListSearch({ q: undefined })} />
            ) : (
              "No subscribers yet. Somebody who joins through a sign-up box shows here."
            )
          }
        >
          {rows.map((row) => (
            <CrmTableRow
              key={row.id}
              open={row.id === openId}
              label={row.email}
              tick={{ shown: selecting, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
              onOpen={() => openRecord(row.id)}
              onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
              cog={false}
            >
              <MainCell name={row.email} />
              <TableCell column="mutedMeta" className="hidden max-w-44 truncate md:hidden @3xl:table-cell">
                {row.name || "-"}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden max-w-56 truncate md:hidden @lg:table-cell">
                {row.joinedFrom}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
                {formatDate(row.joinedAt)}
              </TableCell>
              <TableCell column="preview">
                <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap", segmentStatusPillClassName[row.status])}>
                  <Dot className={cn("size-1.5", segmentStatusDotClassName[row.status])} />
                  {segmentStatusLabels[row.status]}
                </span>
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
        <ListPager page={page} pageSize={size} total={total} />
        {rightClick && clicked ? (
          <CrmRowMenu
            key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
            at={rightClick}
            massSelect={{ on: selecting, onToggle: () => toggleSelect(clicked.id) }}
            items={[{ label: "Take off the newsletter", icon: <UserMinusIcon className="size-4" />, onSelect: () => setAsking([clicked]) }]}
            onClose={() => setRightClick(null)}
          />
        ) : null}
        {importing ? <ContactImportDialog knownTags={knownTags} startTags={START_TAGS} onClose={() => setImporting(false)} onImported={refresh} /> : null}
      </div>
    ),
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
          onDeleted={() => openRecord(undefined)}
        />
      ),
    },
    windows: (
      <QuestionDropdown
        open={asking !== null}
        onOpenChange={(next) => {
          if (!next) setAsking(null)
        }}
        title={asked?.length === 1 ? `Take ${asked[0].email} off the newsletter?` : `Take ${asked?.length ?? 0} people off the newsletter?`}
        description="They stay in the CRM, and other emails still reach them."
        confirmLabel="Take off"
        loading={busy}
        onConfirm={() => {
          if (asking) void run(() => takeOff(asking))
        }}
      />
    ),
  })
}
