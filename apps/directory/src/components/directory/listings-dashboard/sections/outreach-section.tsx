import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { AtSignIcon, HomeIcon, MailIcon, SendIcon, StoreIcon } from "lucide-react"

import { WrappedTitle } from "@/components/directory/wrapped-title"
import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { DetailNote, DetailRow, DetailRows } from "@/components/directory/listings-dashboard/detail-rows"
import { ListPager, NO_MATCH_LINE, NoMatches, RecordMenu, useOpenFirstRow, type SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { PanelCard } from "@/components/shared/panel-card"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell } from "@/components/ui/table"
import { getListingsDashboardErrorMessage, loadListingSends } from "@/lib/api/directory/listings-dashboard"
import { getOutreachErrorMessage, sendOutreach, type loadOutreach, type OutreachKind } from "@/lib/api/directory/outreach"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

type Data = Awaited<ReturnType<typeof loadOutreach>>
type Row = Data["listings"][number]

/** One send carries this many, the most the server takes at once. */
const SEND_GROUP = 50

/**
 * Whether a row can still be sent an invitation of this kind. "Post your
 * properties" goes only to a listing whose Type is ticked in Settings, and
 * each kind goes once (`real-estate.md`).
 */
function readyFor(row: Row, kind: OutreachKind) {
  if (row.status === "opted_out") return false
  return kind === "claim" ? row.status === "ready" : row.property !== null && row.property.sendStatus === null
}

const KIND_WORDS: Record<OutreachKind, { one: string; title: (name: string) => string; ask: string }> = {
  claim: { one: "Send invitation", title: (name) => `Invite ${name}?`, ask: "asking them to claim their listing" },
  property: {
    one: "Invite to post properties",
    title: (name) => `Invite ${name} to post properties?`,
    ask: "asking them to claim their listing and post their properties",
  },
}

function stateOf(row: Row) {
  if (row.status === "opted_out") return "Opted out"
  if (row.sendStatus === "sent") return "Already contacted"
  if (row.status === "sent") return "Already tried"
  return "Ready"
}

/**
 * The Outreach row: published listings nobody owns yet that have a contact
 * email, to invite their owners to claim them. It was the Claim outreach
 * page, which no menu linked to; its Send history is an Overview widget now.
 *
 * - **Header:** "N selected" (Send invitations, Invite to post properties),
 *   search, Select. Ticks survive paging, and each count is the ticked rows
 *   that kind can still go to, so nothing goes to rows somebody has scrolled
 *   away from unaware.
 * - **Sending more than 50:** split into groups of 50 by itself (Tyler's
 *   polish pick, 18 Nov 2026: "Sending to more than 50 owners splits into
 *   groups of 50 by itself instead of greying out Send"). The window that
 *   asked stays up and shows how far it has got.
 * - **Right:** the listing's owner email, its last invitation and every
 *   one sent, and Send invitation in the footer (Tyler's polish pick: "An
 *   Outreach row opens the listing on the right").
 */
export function OutreachSection({ data, search, frame, onChanged }: SectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const rows = data.listings
  const ids = rows.map((row) => row.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openRow = rows.find((row) => row.id === openId) ?? null
  const [massSelect, setMassSelect] = React.useState(false)
  // Kept across pages on purpose, unlike the other rows' selections.
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [sending, setSending] = React.useState<{ ids: string[]; kind: OutreachKind } | null>(null)
  // Held through the window's closing fade, so its title never empties.
  const asked = useLastValue(sending)
  const [progress, setProgress] = React.useState("")
  const [run, busy] = useAsyncAction(getOutreachErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  const ready = rows.filter((row) => readyFor(row, "claim") || readyFor(row, "property")).map((row) => row.id)
  // Ticks survive paging, so every row that has been on screen is remembered:
  // which kind a ticked row can still be sent is read from here.
  const [seen, setSeen] = React.useState<Map<string, Row>>(() => new Map())
  if (rows.some((row) => seen.get(row.id) !== row)) {
    setSeen(new Map([...seen, ...rows.map((row) => [row.id, row] as const)]))
  }
  const ticked = [...selection.selected]
  const tickedFor = (kind: OutreachKind) =>
    ticked.filter((id) => {
      const row = seen.get(id)
      return row ? readyFor(row, kind) : false
    })

  /**
   * Sends in groups of 50, one after the other, and says how far it got if one
   * is refused. The ones not sent stay ticked, so sending again picks up where
   * it stopped (`changing-many-records.md`).
   */
  const send = (list: string[], kind: OutreachKind) =>
    void run(async () => {
      let sent = 0
      try {
        for (let start = 0; start < list.length; start += SEND_GROUP) {
          const group = list.slice(start, start + SEND_GROUP)
          setProgress(`Sending ${start + group.length} of ${list.length}`)
          await sendOutreach(group, kind)
          sent += group.length
        }
      } catch (error) {
        if (sent) {
          throw new Error(`${sent} of ${list.length} sent. ${getOutreachErrorMessage(error)}`, { cause: error })
        }
        throw error
      } finally {
        setProgress("")
        setSending(null)
        // The ones not sent stay ticked, with any ticked for the other kind only.
        const done = new Set(list.slice(0, sent))
        selection.setSelected(new Set(massSelect ? ticked.filter((id) => !done.has(id)) : []))
        await onChanged()
      }
    })

  /** Each invitation a row can still get, behind the same question as the footer's buttons. */
  const invitationsFor = (row: Row | undefined): RowMenuItem[] =>
    row
      ? (["claim", "property"] as const)
          .filter((kind) => readyFor(row, kind))
          .map((kind) => ({
            label: KIND_WORDS[kind].one,
            icon: kind === "claim" ? <MailIcon className="size-4" /> : <HomeIcon className="size-4" />,
            onSelect: () => setSending({ ids: [row.id], kind }),
          }))
      : []

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId && ready.includes(tickId)) selection.setSelected(new Set([tickId]))
  }

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={SendIcon} label="Outreach" />}
        end={<PanelReopenButton side="right" label="Show the listing" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <>
                  {tickedFor("claim").length ? (
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        setSending({ ids: tickedFor("claim"), kind: "claim" })
                      }}
                    >
                      <MailIcon className="size-4" />
                      Send invitations
                    </SelectedMenuRow>
                  ) : null}
                  {tickedFor("property").length ? (
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        setSending({ ids: tickedFor("property"), kind: "property" })
                      }}
                    >
                      <HomeIcon className="size-4" />
                      Invite to post properties
                    </SelectedMenuRow>
                  ) : null}
                </>
              )}
            />
          ) : null
        }
        menuLabel="More for outreach"
        search={{
          name: "outreach-search",
          label: "Search outreach by listing title or contact email",
          placeholder: "Search listings",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
      />
      <CrmTable<"name">
        columns={[
          { key: "name", label: "Listing", column: "main", className: "min-w-40", sortable: false },
          { key: "state", label: "Status", column: "meta", sortable: false },
          { key: "last", label: "Last invitation", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
        ]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? {
                noun: "listings ready for outreach on this page",
                disabled: ready.length === 0,
                checked: selection.selectAllState(ready),
                onToggle: () => selection.toggleVisible(ready),
              }
            : null
        }
        empty={
          rows.length > 0 ? null : q.trim() ? (
            <NoMatches words={q} noun="listings" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            "No unclaimed published listing has a contact email on this site."
          )
        }
      >
        {rows.map((row) => (
          <CrmTableRow
            key={row.id}
            open={row.id === openId}
            label={row.title}
            tick={{ shown: massSelect, ticked: selection.selected.has(row.id), none: !ready.includes(row.id), onToggle: () => selection.toggle(row.id) }}
            onOpen={() => {
              setPressedId(row.id)
              setOpen(row.id)
            }}
            onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
          >
            <MainCell name={row.title} line={row.email} />
            <TableCell column="meta">
              <Chip muted>{stateOf(row)}</Chip>
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
              {row.sentAt ? formatDate(row.sentAt) : "Never"}
              {row.sendStatus === "failed" ? <span className="ml-1 text-destructive">Failed</span> : null}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      <ListPager page={data.page} pageSize={data.pageSize} total={data.total} />
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={invitationsFor(rows.find((row) => row.id === rightClick.id))}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  const oneRow = asked?.ids.length === 1 ? seen.get(asked.ids[0]!) : undefined
  /** The listing the window asks about, when it asks about one. */
  const one = asked && oneRow ? { row: oneRow, kind: asked.kind } : null

  return frame({
    ids,
    showMiddleFor: `${q}|${data.page}`,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Listing",
      showLabel: "Show the listing",
      content: openRow ? (
        <OutreachRecord
          key={openRow.id}
          row={openRow}
          busy={busy}
          onSend={(kind) => setSending({ ids: [openRow.id], kind })}
        />
      ) : (
        <EmptyRecord
          title="Listing"
          icon={<SendIcon aria-hidden />}
          line={data.total ? "Click a listing to see it here." : q.trim() ? NO_MATCH_LINE : "Nothing to invite yet."}
          hideLabel="Hide the listing"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={sending !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setSending(null)
        }}
        title={
          one ? <WrappedTitle>{KIND_WORDS[one.kind].title(one.row.title)}</WrappedTitle> : `Send ${asked?.ids.length ?? 0} invitations?`
        }
        description={
          one ? (
            <span className="wrap-anywhere">
              {one.row.email} gets one email, {KIND_WORDS[one.kind].ask}. It can't be taken back.
            </span>
          ) : asked ? (
            asked.ids.length > SEND_GROUP ? (
              `Each owner gets one email ${KIND_WORDS[asked.kind].ask}. ${asked.ids.length} go out in groups of ${SEND_GROUP}, one after the other, and can't be taken back.`
            ) : (
              `Each owner gets one email ${KIND_WORDS[asked.kind].ask}, so ${asked.ids.length} emails go out. They can't be taken back.`
            )
          ) : null
        }
        confirmLabel={one ? "Send invitation" : `Send ${asked?.ids.length ?? 0}`}
        destructive={false}
        loading={busy}
        onConfirm={() => {
          if (sending) send(sending.ids, sending.kind)
        }}
      >
        {/* Its line is there before the send starts, so the window never grows under the buttons. */}
        {asked && asked.ids.length > SEND_GROUP ? (
          <p role="status" className="min-h-5 text-sm font-medium tabular-nums">
            {progress}
          </p>
        ) : null}
      </ConfirmDialog>
    ),
  })
}

/** One listing on the right: who would be written to, and every invitation sent so far. */
function OutreachRecord({ row, busy, onSend }: { row: Row; busy: boolean; onSend: (kind: OutreachKind) => void }) {
  const navigate = useNavigate()
  const sends = useLoad(() => loadListingSends(row.id), getListingsDashboardErrorMessage, {
    keys: [row.id, row.sentAt?.toString(), row.property?.sentAt?.toString()],
  })
  return (
    <RecordFrame
      avatar={<SendIcon aria-hidden />}
      title={row.title}
      line={stateOf(row)}
      hideLabel="Hide the listing"
      actions={
        <RecordMenu
          label="Outreach menu"
          actions={[{ label: "Open the listing", icon: <StoreIcon className="size-4" />, onSelect: () => void navigate({ to: "/admin/listings", search: { open: row.id } }) }]}
        />
      }
      body={
        <>
          <PanelCard storageId="outreach-owner" icon={<AtSignIcon />} title="Who it goes to">
            <DetailRows>
              <DetailRow label="Owner email" value={row.email} />
              <DetailRow label="Last invitation" value={row.sentAt ? formatDate(row.sentAt) : "Never"} />
              {row.property ? (
                <DetailRow
                  label="Invited to post properties"
                  value={row.property.sentAt ? formatDate(row.property.sentAt) : "Never"}
                />
              ) : null}
            </DetailRows>
            {row.sendStatus === "failed" && row.error ? <p className="mt-2 text-sm text-destructive">The last one failed: {row.error}</p> : null}
            {row.status === "opted_out" ? <DetailNote>They asked not to be written to again.</DetailNote> : null}
          </PanelCard>
          <PanelCard storageId="outreach-sends" icon={<MailIcon />} title="Sends" meta={sends.data?.length || undefined}>
            {sends.error ? (
              <ErrorRow message={sends.error} onRetry={sends.retry} />
            ) : !sends.data ? (
              <LoadingRow label="Reading…" />
            ) : sends.data.length ? (
              <DetailRows>
                {sends.data.map((send) => (
                  <DetailRow
                    key={send.id}
                    multiline={send.status === "failed"}
                    label={formatDate(send.at)}
                    value={`${send.kind === "property" ? "To post properties. " : ""}${send.status === "failed" ? `Failed: ${send.error || "no reason given"}` : send.status === "sent" ? `Sent to ${send.email}` : "Sending"}`}
                  />
                ))}
              </DetailRows>
            ) : (
              <DetailNote>No invitation has been sent about this listing yet.</DetailNote>
            )}
          </PanelCard>
        </>
      }
      state={
        <span className="text-muted-foreground">Not claimed</span>
      }
      footer={
        readyFor(row, "property") || readyFor(row, "claim") ? (
          <>
            {readyFor(row, "property") ? (
              <Button type="button" variant="outline" disabled={busy} onClick={() => onSend("property")}>
                <HomeIcon />
                {KIND_WORDS.property.one}
              </Button>
            ) : null}
            {readyFor(row, "claim") ? (
              <Button type="button" disabled={busy} onClick={() => onSend("claim")}>
                <MailIcon />
                {KIND_WORDS.claim.one}
              </Button>
            ) : null}
          </>
        ) : undefined
      }
    />
  )
}
