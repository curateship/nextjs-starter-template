import * as React from "react"
import { AtSignIcon, MailIcon, SendIcon, UserRoundIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import type { PeopleLoaded, PeopleSectionProps } from "@/components/directory-people/people-dashboard/load-section"
import { PeopleTabs } from "@/components/directory-people/people-dashboard/people-tabs"
import { DetailNote, DetailRow, DetailRows } from "@/components/directory/listings-dashboard/detail-rows"
import { ListPager, NO_MATCH_LINE, NoMatches, RecordMenu, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { PanelCard } from "@/components/shared/panel-card"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { TableCell } from "@/components/ui/table"
import { getOutreachErrorMessage } from "@/lib/api/directory/outreach"
import { inviteToClaim, type PersonInvitation } from "@/lib/api/directory-people/invitations"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

type Data = Extract<PeopleLoaded, { section: "invitations" }>["page"]

/** One send carries this many, the most the server takes at once. */
const SEND_GROUP = 50
/** The question lists this many by name, then counts the rest. */
const NAMES_SHOWN = 5

const STATE_WORDS: Record<PersonInvitation["status"], string> = {
  ready: "Ready",
  sent: "Invited",
  opted_out: "Opted out",
}

/**
 * People to ask to look after their own page (task people/01, Part 53), as
 * the Listings dashboard's Outreach list does for owners. Ticks survive
 * paging, more than 50 go in groups of 50, and the question says who gets one.
 * Nothing is ever sent without it.
 */
export function InvitationsSection({ data, search, frame, onChanged }: PeopleSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const rows = data.people
  const ids = rows.map((row) => row.id)
  const openId = search.open
  const listKey = `${q}|${data.page}|${data.pageSize}`
  useOpenFirstRow(ids, openId, listKey)
  const openRow = rows.find((row) => row.id === openId) ?? null
  const [massSelect, setMassSelect] = React.useState(false)
  // Kept across pages on purpose, as Outreach's are.
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [sending, setSending] = React.useState<PersonInvitation[] | null>(null)
  const asked = useLastValue(sending) ?? []
  const [progress, setProgress] = React.useState("")
  const [run, busy] = useAsyncAction(getOutreachErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  const canSend = (row: PersonInvitation) => !data.problem && row.status === "ready"
  const ready = rows.filter(canSend).map((row) => row.id)
  // Ticks survive paging, so every row that has been on screen is remembered.
  const [seen, setSeen] = React.useState<Map<string, PersonInvitation>>(() => new Map())
  if (rows.some((row) => seen.get(row.id) !== row)) {
    setSeen(new Map([...seen, ...rows.map((row) => [row.id, row] as const)]))
  }
  const ticked = [...selection.selected].flatMap((id) => seen.get(id) ?? [])

  /** In groups, one after the other. The ones not sent stay ticked, so sending again picks up where it stopped. */
  const send = (list: PersonInvitation[]) =>
    void run(async () => {
      const done = new Set<string>()
      let failed = 0
      try {
        for (let start = 0; start < list.length; start += SEND_GROUP) {
          const group = list.slice(start, start + SEND_GROUP)
          setProgress(`Sending ${start + group.length} of ${list.length}`)
          const went = await inviteToClaim(group.map((row) => row.id))
          failed += went.failed.length
          for (const id of [...went.sent, ...went.skipped]) done.add(id)
        }
        if (failed) throw new Error(`${failed} ${plural(failed, "email", "emails")} could not be sent. Try again in a few minutes.`)
      } catch (error) {
        if (done.size && !failed) {
          throw new Error(`${done.size} of ${list.length} sent. ${getOutreachErrorMessage(error)}`, { cause: error })
        }
        throw error
      } finally {
        setProgress("")
        setSending(null)
        selection.setSelected(new Set([...selection.selected].filter((id) => !done.has(id))))
        await onChanged()
      }
    })

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId && ready.includes(tickId)) selection.setSelected(new Set([tickId]))
  }
  const rightClicked = rightClick ? rows.find((row) => row.id === rightClick.id) : undefined
  const one = asked.length === 1 ? asked[0]! : null

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle: (
      <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
        <CrmListHeader
          tabs={<PeopleTabs value="invitations" />}
          end={<PanelReopenButton side="right" label="Show the invitation" />}
          selected={
            massSelect && ticked.length ? (
              <SelectedMenu
                count={ticked.length}
                busy={busy}
                onClear={selection.clear}
                pages={{}}
                main={(menu) => (
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      setSending(ticked)
                    }}
                  >
                    <MailIcon className="size-4" />
                    Send invitations
                  </SelectedMenuRow>
                )}
              />
            ) : null
          }
          menuLabel="More for invitations"
          search={{
            name: "invitation-search",
            label: "Search invitations by name or email",
            placeholder: "Search people",
            value: q,
            onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
          }}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        />
        {data.problem ? (
          <p role="note" className="border-b px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
            {data.problem}
          </p>
        ) : null}
        <CrmTable<"name">
          columns={[
            { key: "name", label: "Person", column: "main", className: "min-w-40", sortable: false },
            { key: "state", label: "Status", column: "meta", sortable: false },
            { key: "sent", label: "Invited on", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
          ]}
          sort="name"
          direction="asc"
          onSort={() => undefined}
          select={
            massSelect
              ? {
                  noun: "people who can be invited on this page",
                  disabled: ready.length === 0,
                  checked: selection.selectAllState(ready),
                  onToggle: () => selection.toggleVisible(ready),
                }
              : null
          }
          empty={
            rows.length ? null : q.trim() ? (
              <NoMatches words={q} noun="people" onClear={() => setListSearch({ q: undefined, page: undefined })} />
            ) : (
              "Nobody to invite. Type a private email on a published person and they show here until they claim their page."
            )
          }
        >
          {rows.map((row) => (
            <CrmTableRow
              key={row.id}
              open={row.id === openId}
              label={row.name}
              tick={{ shown: massSelect, ticked: selection.selected.has(row.id), none: !ready.includes(row.id), onToggle: () => selection.toggle(row.id) }}
              onOpen={() => {
                setPressedId(row.id)
                setOpen(row.id)
              }}
              onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
            >
              <MainCell name={row.name} line={row.email} />
              <TableCell column="meta">
                <Chip muted>{STATE_WORDS[row.status]}</Chip>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
                {row.sentAt ? formatDate(row.sentAt) : "Never"}
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
        <ListPager page={data.page} pageSize={data.pageSize} total={data.total} />
        {rightClick && rightClicked ? (
          <CrmRowMenu
            key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
            at={rightClick}
            massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
            items={
              canSend(rightClicked)
                ? [{ label: "Send invitation", icon: <MailIcon className="size-4" />, onSelect: () => setSending([rightClicked]) }]
                : []
            }
            onClose={() => setRightClick(null)}
          />
        ) : null}
      </div>
    ),
    right: {
      label: "Invitation",
      showLabel: "Show the invitation",
      content: openRow ? (
        <InvitationRecord key={openRow.id} row={openRow} busy={busy} onSend={canSend(openRow) ? () => setSending([openRow]) : undefined} />
      ) : (
        <EmptyRecord
          title="Invitation"
          icon={<SendIcon aria-hidden />}
          line={data.total ? "Click a person to see them here." : q.trim() ? NO_MATCH_LINE : "Nobody to invite yet."}
          hideLabel="Hide the invitation"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={sending !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setSending(null)
        }}
        title={one ? <WrappedTitle>Invite {one.name}?</WrappedTitle> : `Send ${asked.length} invitations?`}
        description={
          <span className="wrap-anywhere">
            {one
              ? `${one.email} gets one email. It says the page is up, with a link to claim it and a link to ask for it to come down.`
              : `Each gets one email that says their page is up, with a link to claim it and a link to ask for it to come down. They go to ${asked
                  .slice(0, NAMES_SHOWN)
                  .map((row) => row.name)
                  .join(", ")}${asked.length > NAMES_SHOWN ? ` and ${asked.length - NAMES_SHOWN} more` : ""}.`}{" "}
            It can't be taken back.
          </span>
        }
        confirmLabel={one ? "Send invitation" : `Send ${asked.length}`}
        destructive={false}
        loading={busy}
        onConfirm={() => {
          if (sending) send(sending)
        }}
      >
        {/* Its line is there before the send starts, so the window never grows under the buttons. */}
        {asked.length > SEND_GROUP ? (
          <p role="status" className="min-h-5 text-sm font-medium tabular-nums">
            {progress}
          </p>
        ) : null}
      </ConfirmDialog>
    ),
  })
}

/** Who one invitation goes to, and whether it went. */
function InvitationRecord({ row, busy, onSend }: { row: PersonInvitation; busy: boolean; onSend?: () => void }) {
  const navigate = useNavigate()
  return (
    <RecordFrame
      avatar={<SendIcon aria-hidden />}
      title={row.name}
      line={STATE_WORDS[row.status]}
      hideLabel="Hide the invitation"
      actions={
        <RecordMenu
          label="Invitation menu"
          actions={[
            {
              label: "Open the person",
              icon: <UserRoundIcon className="size-4" />,
              onSelect: () => void navigate({ to: "/admin/people", search: { open: row.id } }),
            },
          ]}
        />
      }
      body={
        <PanelCard storageId="person-invitation" icon={<AtSignIcon />} title="Who it goes to">
          <div className="grid gap-2">
            <DetailRows>
              <DetailRow label="Private email" value={row.email} />
              <DetailRow label="Invited" value={row.sentAt ? formatDate(row.sentAt) : "Never"} />
            </DetailRows>
            {row.status === "opted_out" ? <DetailNote>They asked not to be written to again.</DetailNote> : null}
            {row.status === "sent" ? <DetailNote>One address is invited once for each page.</DetailNote> : null}
          </div>
        </PanelCard>
      }
      state={<span className="text-muted-foreground">Not claimed</span>}
      footer={
        onSend ? (
          <Button type="button" disabled={busy} onClick={onSend}>
            <MailIcon />
            Send invitation
          </Button>
        ) : undefined
      }
    />
  )
}
