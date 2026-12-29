import * as React from "react"
import {
  CalendarDaysIcon,
  CheckIcon,
  CircleDotIcon,
  ClockIcon,
  MailIcon,
  MessageCircleQuestionIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import {
  ListPager,
  NO_MATCH_LINE,
  NoMatches,
  RecordMenu,
  useOpenFirstRow,
} from "@/components/directory/listings-dashboard/section-parts"
import { PropertyButton, PropertyFact, PropertyRows, PropertyText } from "@/components/directory/property-rows"
import type { EventsLoaded, EventsSectionProps } from "@/components/events/events-dashboard/load-section"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { batchOutcome } from "@/components/directory/listings-dashboard/batch-outcome"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import type { SignUpRow } from "@/lib/api/events/events-dashboard"
import { getSignUpErrorMessage, removeEventSignUp } from "@/lib/api/events/sign-ups"
import { SIGN_UP_FILTER_LABELS, SIGN_UP_FILTERS } from "@/lib/events/events-dashboard-search"
import { initialsFor } from "@/lib/crm/inbox-time"
import { wallClockWithYear } from "@/lib/events/event-time"
import { SPARE_WIDTH_CELL } from "@/lib/layout/spare-width-cell"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

type Data = Extract<EventsLoaded, { section: "signups" }>

const STATUS_WORDS: Record<SignUpRow["status"], string> = {
  confirmed: "Coming",
  waiting: "Waiting",
  offered: "Seat held",
}

/** "Coming" only while the event is still to come; after it, they "Signed up" (polish/16, Part 22). */
function statusWords(row: SignUpRow): string {
  return row.over && row.status === "confirmed" ? "Signed up" : STATUS_WORDS[row.status]
}

/**
 * The Sign-ups row (task events/37, Part 1): everyone signed up across the
 * site's events, newest first, with the event they are for. Filter shows who
 * is coming (the default), who is waiting for a seat, or both. A row opens
 * the person on the right (polish/16, Part 21), with a line that opens their
 * event, where its Sign-ups card is; that is where somebody is added by hand.
 * Removing somebody here is the same as the bin in that card: their seat is
 * freed, and the waiting list is offered it.
 */
export function SignUpsSection({ data, search, frame, onChanged }: EventsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const page = data.page
  const q = search.q ?? ""
  const who = search.who ?? "coming"
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<SignUpRow[] | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm)
  const [run, busy] = useAsyncAction(getSignUpErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()

  const listKey = `${q}|${who}|${page.page}|${page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const rows = page.rows
  const ids = rows.map((row) => row.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openRow = rows.find((row) => row.id === openId) ?? null
  const ticked = rows.filter((row) => selection.selected.has(row.id))
  const rightClicked = rightClick ? rows.find((row) => row.id === rightClick.id) : undefined

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={UsersIcon} label="Sign-ups" />}
        end={<PanelReopenButton side="right" label="Show the sign-up" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <SelectedMenuRow
                  className="text-destructive"
                  onClick={() => {
                    menu.close()
                    setConfirm(ticked)
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Remove from the list
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel="More for sign-ups"
        search={{
          name: "sign-up-search",
          label: "Search sign-ups by name, email or event",
          placeholder: "Search sign-ups",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            contentClassName="w-60"
            count={who === "coming" ? 0 : 1}
            onClear={() => setListSearch({ who: undefined, page: undefined })}
            save={null}
          >
            <FilterRow id="sign-ups-who" label="Show">
              <Select
                value={who}
                onValueChange={(value) => setListSearch({ who: value === "coming" ? undefined : value, page: undefined })}
              >
                <SelectTrigger id="sign-ups-who" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SIGN_UP_FILTERS.map((each) => (
                    <SelectItem key={each} value={each}>
                      {SIGN_UP_FILTER_LABELS[each]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
        primary={null}
      />
      <CrmTable<"person">
        columns={[
          { key: "person", label: "Person", column: "main", className: "w-auto min-w-40", sortable: false },
          { key: "event", label: "Event", column: "meta", className: "hidden w-auto md:hidden @lg:table-cell", sortable: false },
          { key: "when", label: "Signed up", column: "meta", className: "hidden md:hidden @2xl:table-cell", sortable: false },
          { key: "status", label: "Status", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
        ]}
        sort="person"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? {
                noun: "sign-ups",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          // "Waiting for a seat" narrows the list, so an empty one offers the
          // way back; Clear turns it off with the search, as Events' does.
          rows.length > 0 ? null : q.trim() || who === "waiting" ? (
            <NoMatches words={q} noun="sign-ups" onClear={() => setListSearch({ q: undefined, who: undefined, page: undefined })} />
          ) : (
            "Nobody has signed up yet. Switch on Take sign-ups in the Sign-ups tab of an event's ⋮."
          )
        }
      >
        {rows.map((row) => (
          <CrmTableRow
            key={row.id}
            open={row.id === openId}
            label={row.name}
            tick={{ shown: massSelect, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
            onOpen={() => {
              setPressedId(row.id)
              setOpen(row.id)
            }}
            onDelete={() => setConfirm([row])}
            onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
          >
            <MainCell avatar={{ name: row.name, email: row.email }} name={row.name} line={row.answer ? `${row.email} · ${row.answer}` : row.email} />
            <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
              <span className={SPARE_WIDTH_CELL}>
                {row.eventTitle}, {wallClockWithYear(row.eventStart, page.today)}
              </span>
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
              {formatDate(row.createdAt)}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
              <Badge variant={row.status === "confirmed" && !row.over ? "secondary" : "outline"}>{statusWords(row)}</Badge>
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      <ListPager page={page.page} pageSize={page.pageSize} total={page.total} />
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={[
            {
              label: "Remove from the list",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: () => setConfirm([rightClicked]),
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
      label: "Sign-up",
      showLabel: "Show the sign-up",
      content: openRow ? (
        <SignUpRecord
          signUp={openRow}
          today={page.today}
          busy={busy}
          onRemove={() => setConfirm([openRow])}
          onOpenEvent={() =>
            void setListSearch({
              section: undefined,
              // A past event is under Past, not in Upcoming's list.
              tab: openRow.over ? "past" : undefined,
              open: openRow.eventId,
              q: undefined,
              who: undefined,
              page: undefined,
            })
          }
        />
      ) : (
        <EmptyRecord
          title="Sign-up"
          icon={<UsersIcon aria-hidden />}
          line={
            rows.length
              ? "Click a sign-up to see the person here."
              : q.trim() || who === "waiting"
                ? NO_MATCH_LINE
                : "Nobody has signed up yet."
          }
          hideLabel="Hide the sign-up"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={lastConfirm && lastConfirm.length === 1 ? "Take them off the list?" : `Take ${lastConfirm?.length ?? 0} people off their lists?`}
        description={
          lastConfirm && lastConfirm.length === 1
            ? `${lastConfirm[0]!.name} (${lastConfirm[0]!.email}) comes off the list for ${lastConfirm[0]!.eventTitle}, and their seat is freed. They can sign up again while a seat is free.`
            : "Each comes off their event's list, and their seats are freed for the waiting lists."
        }
        confirmLabel="Remove"
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!confirm) return
            // Every one is tried, and the list is read again whatever
            // happened. It used to stop at the first failure and say nothing,
            // with the people already removed still on screen.
            const refused: { row: (typeof confirm)[number]; error: unknown }[] = []
            for (const row of confirm) {
              try {
                await removeEventSignUp({ eventId: row.eventId, signUpId: row.id })
              } catch (error) {
                refused.push({ row, error })
              }
            }
            const asked = confirm
            selection.setSelected(new Set(refused.map(({ row }) => row.id)))
            setConfirm(null)
            await onChanged()
            const problem = batchOutcome({ asked, refused, verb: "removed", nameOf: (row) => row.name })
            if (problem) throw problem
          })
        }
      />
    ),
  })
}

/**
 * One person on the right: who they are, what they answered, where they
 * stand, and their event, a line that opens it. Nothing here is typed.
 */
function SignUpRecord({
  signUp,
  today,
  busy,
  onRemove,
  onOpenEvent,
}: {
  signUp: SignUpRow
  /** The site's day, so a date in another year says so. */
  today: string
  busy: boolean
  onRemove: () => void
  onOpenEvent: () => void
}) {
  return (
    <RecordFrame
      avatar={initialsFor(signUp.name, signUp.email)}
      title={signUp.name}
      line={signUp.email}
      hideLabel="Hide the sign-up"
      actions={
        <RecordMenu
          label="Sign-up menu"
          actions={[
            {
              label: "Remove from the list",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: onRemove,
              disabled: busy,
            },
          ]}
        />
      }
      bodyClassName="gap-4 pt-2"
      body={
        <PropertyRows>
          <PropertyFact icon={<CircleDotIcon />} label="Status" value={statusWords(signUp)} />
          <PropertyButton
            icon={<CalendarDaysIcon />}
            label="Event"
            value={<PropertyText>{`${signUp.eventTitle}, ${wallClockWithYear(signUp.eventStart, today)}`}</PropertyText>}
            onClick={onOpenEvent}
          />
          <PropertyFact icon={<ClockIcon />} label="Signed up" value={formatDate(signUp.createdAt)} />
          <PropertyFact
            icon={<MailIcon />}
            label="Email"
            value={
              <a href={`mailto:${signUp.email}`} className="underline underline-offset-2">
                {signUp.email}
              </a>
            }
          />
          {signUp.question ? (
            <PropertyFact icon={<MessageCircleQuestionIcon />} label="Question" value={signUp.question} />
          ) : null}
          {signUp.question || signUp.answer ? (
            <PropertyFact
              icon={<CheckIcon />}
              label="Answer"
              value={signUp.answer || "Not answered"}
              tone={signUp.answer ? "plain" : "empty"}
            />
          ) : null}
        </PropertyRows>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">
              {signUp.over
                ? "The event is over."
                : signUp.status === "waiting"
                  ? "Waiting for a seat to come free."
                  : "Removing them frees their seat for the waiting list."}
            </span>
          </FooterState>
          <Button asChild variant="outline">
            <a href={`mailto:${signUp.email}?subject=${encodeURIComponent(signUp.eventTitle)}`}>Email them</a>
          </Button>
        </>
      }
    />
  )
}
