import * as React from "react"
import {
  HandshakeIcon,
  Trash2Icon,
  UserMinusIcon,
  UserPlusIcon,
} from "lucide-react"

import { ContactBulkMenu } from "@/components/broadcasts/contact-bulk-menu"
import { ContactFilterMenu } from "@/components/broadcasts/contact-filter-menu"
import { ContactImportDialog } from "@/components/broadcasts/contact-import"
import { NewContactDropdown } from "@/components/broadcasts/new-contact-dropdown"
import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { SubscriberTags } from "@/components/broadcasts/contact-panel"
import { BoxCell, ChoiceCell } from "@/components/shared/table-cells"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { TableCell, TableSortButton } from "@/components/ui/table"
import { DashboardTablePagination } from "@/components/shared/dashboard-table"
import { ViewMenu, type ViewChoice } from "@/components/shared/view-menu"
import { Button } from "@/components/ui/button"
import {
  contactFilterOptions,
  deleteContacts,
  getContactErrorMessage,
  setContactsStatus,
  type ContactItem,
  type ContactSortColumn,
  type ContactsPage,
} from "@/lib/api/people/contacts"
import { addSubscriberToLeads } from "@/lib/api/crm/leads"
import type { SegmentItem } from "@/lib/api/people/contact-segments"
import {
  CONTACT_SEGMENT_STATUSES,
  segmentStatusDotClassName,
  segmentStatusLabels,
  segmentStatusPillClassName,
  tagDotClassName,
  type SegmentRules,
} from "@/lib/contacts/contact-segments"
import { cn } from "@/lib/utils"
import type { CrmPeopleSearch } from "@/lib/crm/crm-search"
import { formatInboxTime } from "@/lib/crm/inbox-time"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

/** Tags a row shows before "+N"; the rest are on the person's panel. */
const TAGS_SHOWN = 1

/** Each tag a chip with its own coloured dot, then "+N" for the rest. */
function TagChips({ tags }: { tags: string[] }) {
  if (tags.length === 0) return <span className="text-muted-foreground">None</span>
  return (
    <span className="flex items-center gap-1 whitespace-nowrap">
      {tags.slice(0, TAGS_SHOWN).map((tag) => (
        <Chip key={tag}>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className={cn("size-1.5 shrink-0 rounded-[2px]", tagDotClassName(tag))} />
            {tag}
          </span>
        </Chip>
      ))}
      {tags.length > TAGS_SHOWN ? (
        <Chip muted className="bg-muted">
          +{tags.length - TAGS_SHOWN}
        </Chip>
      ) : null}
    </span>
  )
}

function fullName(contact: ContactItem) {
  return [contact.firstName, contact.lastName].filter(Boolean).join(" ")
}

/**
 * The person's two lines: their name over their address, or with no name the
 * address split at the @, "eva.jakljevic" over "@gmail.com".
 */
function personLines(contact: ContactItem) {
  const name = fullName(contact)
  if (name) return { name, line: contact.email }
  const at = contact.email.lastIndexOf("@")
  return at > 0 ? { name: contact.email.slice(0, at), line: contact.email.slice(at) } : { name: contact.email, line: "" }
}

/**
 * The People tab's middle panel: everybody as rows of the CRM's one shape
 * (`CrmTable`), laid out the way Project lays out its tasks (Tyler, 7 Nov 2026).
 *
 * - **Header:** the CRM's one header. "N selected" while contacts are ticked,
 *   then the search box, Select, Filter (the segment rules), and New contact,
 *   which offers Add a contact and Upload a CSV file. No ⋮: the sample file
 *   was taken off (Tyler, 9 Nov 2026: "Remove the download sample file
 *   feature").
 * - **Pills:** All, Leads, Subscribers, Opted out, then each segment.
 * - **Rows:** the person, their name over their address (or the address
 *   split at the @); their list status as a coloured pill; their first tag
 *   with "+N"; how many emails they opened; when they were added.
 * - **Right-click:** Mass select, then Take off or Put back on the list and
 *   Delete.
 *
 * Only contacts are ticked: every bulk change is a change to the mailing list,
 * and a lead is not on it.
 */
export function CrmPeopleList({
  data,
  listSearch,
  heading,
  headingEnd,
  pills,
  pill,
  onPill,
  rules,
  openSegment,
  segmentChanged,
  openId,
  onRules,
  onOpen,
  onSaveAsSegment,
  onRefresh,
}: {
  data: ContactsPage
  listSearch: CrmPeopleSearch
  /** The start of the header: the section's icon and name. */
  heading: React.ReactNode
  /** The end of the header: the button that reopens a shut right panel. */
  headingEnd: React.ReactNode
  pills: ViewChoice[]
  /** Which pill is lit, or "" when Filter's rules match none of them. */
  pill: string
  onPill: (value: string) => void
  rules: SegmentRules
  openSegment: SegmentItem | null
  segmentChanged: boolean
  /** The contact or lead open on the right. */
  openId: string | undefined
  onRules: (rules: SegmentRules) => void
  onOpen: (id: string | undefined) => void
  onSaveAsSegment: (rules: SegmentRules, searchExcluded: boolean) => void
  onRefresh: () => Promise<void>
}) {
  const setListSearch = useListSearchNavigate()
  const searchQuery = listSearch.q ?? ""
  const page = listSearch.page ?? 1
  const pageSize = data.pageSize
  const totalPages = Math.max(1, Math.ceil(data.total / pageSize))
  const conditions = rules.conditions

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const listKey = `${searchQuery}|${listSearch.sort}|${listSearch.direction}|${page}|${pageSize}|${JSON.stringify(rules)}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  // "Everybody who matches" was picked for this list, or null. It stops being
  // true the moment the list changes.
  const [matchingList, setMatchingList] = React.useState<string | null>(null)
  if (matchingList !== null && matchingList !== listKey) setMatchingList(null)
  const allMatching = matchingList === listKey
  const clearSelection = () => {
    setMatchingList(null)
    selection.clear()
  }
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      clearSelection()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const sort: ContactSortColumn = (listSearch.sort as ContactSortColumn | undefined) ?? "created"
  const direction = listSearch.direction ?? "desc"
  const toggleSort = useListSort<ContactSortColumn>(
    { sort, direction },
    (column) => (column === "created" ? "desc" : "asc")
  )
  // The columns, as Project's list has them: the person, then their facts as
  // chips. They drop out as the panel narrows, the address first back to last.
  const columns: TableHeaderColumn<ContactSortColumn | "kind" | "tags" | "opened">[] = [
    {
      key: "name",
      sortable: false,
      column: "main",
      className: "min-w-40",
      label: (
        <TableSortButton active={sort === "name"} direction={direction} onClick={() => toggleSort("name")}>
          Person
        </TableSortButton>
      ),
    },
    // The address is the person's second line, so it has no column of its
    // own, and Status, Tags and Opened fit a laptop's middle panel (Tyler,
    // 16 Nov 2026, pasting the table he wanted). Each column shows only once
    // the middle is wide enough for every one before it as well, so the
    // table never runs past the panel. `md:hidden` takes away a preview
    // column's own `md:table-cell`, which would show it on any laptop
    // otherwise, as on the Admin lists.
    { key: "status", label: "Status", column: "preview", className: "hidden md:hidden @xl:table-cell" },
    { key: "tags", label: "Tags", sortable: false, column: "preview", className: "hidden md:hidden @3xl:table-cell" },
    { key: "opened", label: "Opened", sortable: false, column: "meta", className: "hidden @4xl:table-cell" },
    { key: "created", label: "Added", column: "meta" },
  ]
  const contactById = new Map(data.contacts.map((contact) => [contact.id, contact]))
  const visibleIds = data.contacts.map((contact) => contact.id)
  const selectedIds = visibleIds.filter((id) => selection.selected.has(id))
  const pageFullyTicked = visibleIds.length > 0 && selectedIds.length === visibleIds.length

  const [importOpen, setImportOpen] = React.useState(false)
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<ContactItem | null>(null)
  const closingDeleteTarget = useLastValue(deleteTarget)
  const [runDelete, deleting] = useAsyncAction(getContactErrorMessage)
  const [runRow] = useAsyncAction(getContactErrorMessage)

  const flipContact = (contact: ContactItem) =>
    void runRow(async () => {
      const mailable = contact.status === "subscribed" || contact.status === "cold"
      await setContactsStatus([contact.id], mailable ? "unsubscribed" : "subscribed")
      await onRefresh()
    })

  const rowMenuItems = (id: string): RowMenuItem[] => {
    const contact = contactById.get(id)
    if (!contact) return []
    const mailable = contact.status === "subscribed" || contact.status === "cold"
    return [
      {
        label: mailable ? "Take off the list" : "Put back on the list",
        icon: mailable ? <UserMinusIcon className="size-4" /> : <UserPlusIcon className="size-4" />,
        onSelect: () => flipContact(contact),
      },
      // A subscriber can be a lead too (Tyler, 9 Nov 2026: "in subscribers, I
      // should be able to right click and add subscriber to lead as well").
      // They stay here, and the lead shows under Leads.
      {
        label: "Add to leads",
        icon: <HandshakeIcon className="size-4" />,
        onSelect: () =>
          void runRow(async () => {
            await addSubscriberToLeads(contact.id)
            await onRefresh()
          }),
      },
      { label: "Delete contact", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleteTarget(contact) },
    ]
  }

  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={
          <>
            {heading}
            {/* How many match, beside the title. */}
            <Chip muted className="shrink-0 bg-muted tabular-nums">
              {data.total.toLocaleString("en-US")}
            </Chip>
          </>
        }
        end={headingEnd}
        selected={
          massSelect && (selectedIds.length || allMatching) ? (
            <ContactBulkMenu
              selectedIds={selectedIds}
              allMatching={allMatching}
              total={data.total}
              offerAll={pageFullyTicked && data.total > visibleIds.length}
              filter={{
                search: searchQuery.trim() || undefined,
                rules: conditions.length ? rules : undefined,
              }}
              segments={data.segments}
              onSelectAllMatching={() => setMatchingList(listKey)}
              onDeleted={() => {
                if (allMatching || (openId && selectedIds.includes(openId))) onOpen(undefined)
              }}
              onDone={clearSelection}
              onRefresh={onRefresh}
            />
          ) : null
        }
        filter={
          <ContactFilterMenu
            rules={rules}
            options={contactFilterOptions(data)}
            total={data.total}
            searching={Boolean(searchQuery.trim())}
            openSegment={openSegment}
            segmentChanged={segmentChanged}
            onRules={onRules}
            onSaveAsSegment={(saved) => onSaveAsSegment(saved, Boolean(searchQuery.trim()))}
            onUpdated={onRefresh}
          />
        }
        view={
          <ViewMenu label="Which people" value={pill} onValueChange={onPill} choices={pills} />
        }
        primary={
          <NewContactDropdown
            knownTags={data.tags}
            onCreated={async (contactId) => {
              await onRefresh()
              onOpen(contactId)
            }}
            onImport={() => setImportOpen(true)}
          />
        }
        menuLabel="More for people"
        search={{
          name: "people-search",
          label: "Search people",
          placeholder: "Search people",
          value: searchQuery,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
      />

      <CrmTable<ContactSortColumn | "kind" | "tags" | "opened">
        name="contacts"
        listKey={listKey}
        usualSort={{ sort: "created", direction: "desc" }}
        onSortReset={() => setListSearch({ sort: undefined, direction: undefined, page: undefined })}
        columns={columns}
        sort={sort}
        direction={direction}
        // Only the real columns get a sort button; the others are drawn plain.
        onSort={(column) => toggleSort(column as ContactSortColumn)}
        select={
          massSelect
            ? {
                noun: "contacts",
                disabled: visibleIds.length === 0,
                checked: selection.selectAllState(visibleIds),
                onToggle: () => {
                  setMatchingList(null)
                  selection.toggleVisible(visibleIds)
                },
              }
            : null
        }
        empty={
          data.contacts.length > 0 ? null : searchQuery.trim() || conditions.length ? (
            <span className="grid justify-items-center gap-2">
              {searchQuery.trim() ? `Nobody matches "${searchQuery.trim()}".` : "Nobody matches."}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setListSearch({ q: undefined, filter: undefined, segment: undefined, page: undefined })}
              >
                Clear filters
              </Button>
            </span>
          ) : (
            "No subscribers yet. New contact adds one or imports a CSV file; accounts are not on this list."
          )
        }
      >
        {data.contacts.map((contact) => {
          const { name, line } = personLines(contact)
          return (
            <CrmTableRow
              key={contact.id}
              open={contact.id === openId}
              label={name}
              tick={{
                shown: massSelect,
                ticked: allMatching || selection.selected.has(contact.id),
                onToggle: (shift) => {
                  setMatchingList(null)
                  selection.toggle(contact.id, shift ? visibleIds : undefined)
                },
              }}
              onOpen={() => onOpen(contact.id)}
              // A press on the row opens the person, so the row has no cog
              // (Tyler, 16 Nov 2026: "remove the settings cog icon and link").
              cog={false}
              onDelete={() => setDeleteTarget(contact)}
              onRightClick={(x, y) => setRightClick({ id: contact.id, x, y })}
            >
              <MainCell name={name} line={line} avatar={{ name: fullName(contact), email: contact.email }} />
              <TableCell column="preview" className="hidden md:hidden @xl:table-cell">
                <ChoiceCell
                  label={`Status of ${name}: ${segmentStatusLabels[contact.status]}`}
                  value={contact.status}
                  options={CONTACT_SEGMENT_STATUSES.map((status) => ({ value: status, label: segmentStatusLabels[status] }))}
                  onPick={(status) =>
                    runRow(async () => {
                      await setContactsStatus([contact.id], status)
                      await onRefresh()
                    })
                  }
                >
                  {(status) => (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                        segmentStatusPillClassName[status]
                      )}
                    >
                      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", segmentStatusDotClassName[status])} />
                      {segmentStatusLabels[status]}
                    </span>
                  )}
                </ChoiceCell>
              </TableCell>
              <TableCell column="preview" className="hidden md:hidden @3xl:table-cell">
                <BoxCell
                  label={`Tags of ${name}: ${contact.tags.join(", ") || "none"}`}
                  box={
                    <SubscriberTags
                      key={contact.tags.join("\n")}
                      contactId={contact.id}
                      tags={contact.tags}
                      knownTags={data.tags}
                      onSaved={onRefresh}
                    />
                  }
                >
                  <TagChips tags={contact.tags} />
                </BoxCell>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden @4xl:table-cell">
                {contact.emailsSent ? `Opened ${contact.emailsOpened} of ${contact.emailsSent}` : "No sends yet"}
              </TableCell>
              <TableCell column="mutedMeta">{formatInboxTime(contact.created_at)}</TableCell>
            </CrmTableRow>
          )
        })}
      </CrmTable>

      {totalPages > 1 || page > 1 ? (
        <div className="border-t">
          <DashboardTablePagination
            page={page}
            pageSize={pageSize}
            total={data.total}
            totalPages={totalPages}
            onPageChange={(next) => {
              const clamped = Math.max(1, Math.min(next, totalPages))
              setListSearch({ page: clamped > 1 ? clamped : undefined })
            }}
            onPageSizeChange={(next) => setListSearch({ size: next, page: undefined })}
          />
        </div>
      ) : null}

      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{
            on: massSelect,
            onToggle: () =>
              toggleMassSelect(
                !massSelect ? rightClick.id : undefined
              ),
          }}
          items={rowMenuItems(rightClick.id)}
          onClose={() => setRightClick(null)}
        />
      ) : null}

      {importOpen ? (
        <ContactImportDialog knownTags={data.tags} onClose={() => setImportOpen(false)} onImported={onRefresh} />
      ) : null}

      <QuestionDropdown
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title={closingDeleteTarget ? `Delete ${quoteOneLine(closingDeleteTarget.email)}?` : "Delete this contact?"}
        description="They come off the list for good, along with the record of what was already sent to them. To simply stop emailing them, use Take off the list instead."
        confirmLabel="Delete contact"
        loading={deleting}
        onConfirm={() => {
          if (!deleteTarget) return
          const { id } = deleteTarget
          void runDelete(async () => {
            await deleteContacts([id])
            setDeleteTarget(null)
            if (id === openId) onOpen(undefined)
            await onRefresh()
          })
        }}
      />
    </div>
  )
}
