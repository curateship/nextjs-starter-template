import * as React from "react"
import { CheckIcon, InboxIcon, MessageSquareTextIcon, ReplyIcon, StoreIcon, TriangleAlertIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { ListingsTabs } from "@/components/directory/listings-dashboard/listings-tabs"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { ContactLink } from "@/components/directory/contact-link"
import { DetailNote, DetailRow, DetailRows } from "@/components/directory/listings-dashboard/detail-rows"
import { ListPager, NO_MATCH_LINE, NoMatches, ProofLink, RecordMenu, useOpenFirstRow, type MenuAction, type SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { QueueStatusFilter, useAskFirst, useKeptNotes, WaitedChip, type AnswerProps } from "@/components/directory/listings-dashboard/queue-parts"
import { DuplicateWarning } from "@/components/directory/submission-parts"
import { CharacterCount } from "@/components/shared/character-count"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { PanelCard } from "@/components/shared/panel-card"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { batchOutcome } from "@/components/directory/listings-dashboard/batch-outcome"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { TableCell } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useNavigate } from "@tanstack/react-router"
import { decideSubmission, getAdminSubmissionErrorMessage, type SubmissionsPage } from "@/lib/api/directory/submissions"
import { waitedText } from "@/lib/directory/listings-dashboard-page"
import { statusIn } from "@/lib/directory/listings-dashboard-search"
import { REVIEW_STATUS_LABELS, REVIEW_STATUSES } from "@/lib/directory/review-status"
import { submissionDecisionMessage } from "@/lib/directory/submission-decision-message"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

type Submission = SubmissionsPage["submissions"][number]

/**
 * The Submissions row: listings the public asked for, opening on the ones
 * waiting for an answer (Tyler's polish pick, 18 Nov 2026: "each opens on
 * Waiting"). It was the Listing submissions page, whose "N need review" link
 * is now the pill on the left.
 *
 * - **Header:** "N selected" (Reject), search, Select, Filter (Status).
 * - **Rows:** how long each has waited, amber from three days; right-click
 *   holds Mass select. A submission is not the admin's to copy or delete,
 *   so neither is offered.
 * - **Right:** what was sent, the "possibly already listed" warning, a note
 *   back, and Reject or Approve and publish in the footer.
 * - **Reject many** (Tyler's polish pick: "Select on Submissions, so ticked
 *   ones are rejected together. Each one still emails its sender").
 */
export function SubmissionsSection({ data, search, frame, onChanged }: SectionProps<SubmissionsPage>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const status = search.status === "all" ? "all" : statusIn(search.status, REVIEW_STATUSES)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [rejecting, setRejecting] = React.useState<Submission[] | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastRejecting = useLastValue(rejecting)
  const notes = useKeptNotes()
  const [run, busy] = useAsyncAction(getAdminSubmissionErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()

  const listKey = `${q}|${status ?? ""}|${data.page}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const ids = data.submissions.map((submission) => submission.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openRow = data.submissions.find((submission) => submission.id === openId) ?? null
  // Only a waiting one can be answered, so only those tick.
  const tickable = data.submissions.filter((submission) => submission.status === "pending_review").map((submission) => submission.id)

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId && tickable.includes(tickId)) selection.setSelected(new Set([tickId]))
  }
  const ticked = data.submissions.filter((submission) => selection.selected.has(submission.id))

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<ListingsTabs value="submissions" />}
        end={<PanelReopenButton side="right" label="Show the submission" />}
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
                    setRejecting(ticked)
                  }}
                >
                  <XIcon className="size-4" />
                  Reject
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel="More for submissions"
        search={{
          name: "submission-search",
          label: "Search submissions by name or email",
          placeholder: "Search submissions",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <QueueStatusFilter
            id="submissions-status"
            value={search.status === "all" ? "all" : status}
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
          { key: "name", label: "Business", column: "main", className: "min-w-40", sortable: false },
          { key: "waited", label: "Waited", column: "meta", sortable: false },
          { key: "status", label: "Status", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
          { key: "categories", label: "Categories", column: "meta", className: "hidden md:hidden @3xl:table-cell", sortable: false },
        ]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? {
                noun: "submissions",
                disabled: tickable.length === 0,
                checked: selection.selectAllState(tickable),
                onToggle: () => selection.toggleVisible(tickable),
              }
            : null
        }
        empty={
          data.submissions.length > 0 ? null : q.trim() || (status && status !== "pending_review") ? (
            <NoMatches words={q} noun="submissions" onClear={() => setListSearch({ q: undefined, status: undefined, page: undefined })} />
          ) : (
            "Nothing is waiting. Listings the public asks for appear here."
          )
        }
      >
        {data.submissions.map((submission) => (
          <CrmTableRow
            key={submission.id}
            open={submission.id === openId}
            label={submission.businessName}
            tick={{
              shown: massSelect,
              ticked: selection.selected.has(submission.id),
              none: submission.status !== "pending_review",
              onToggle: () => selection.toggle(submission.id),
            }}
            onOpen={() => {
              setPressedId(submission.id)
              setOpen(submission.id)
            }}
            onRightClick={(x, y) => setRightClick({ id: submission.id, x, y })}
          >
            <MainCell name={submission.businessName} line={submission.contactEmail}>
              {data.duplicates[submission.id] ? <Chip muted>Possible duplicate</Chip> : null}
            </MainCell>
            <TableCell column="meta">
              {submission.status === "pending_review" ? (
                <WaitedChip since={submission.verifiedAt ?? submission.createdAt} />
              ) : (
                <span className="text-muted-foreground">{formatDate(submission.reviewedAt ?? submission.createdAt)}</span>
              )}
            </TableCell>
            <TableCell column="meta" className="hidden md:hidden @xl:table-cell">
              <Chip muted>{REVIEW_STATUS_LABELS[submission.status]}</Chip>
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @3xl:table-cell">
              <span className="block max-w-48 truncate">{submission.categoryNames.join(", ") || "None"}</span>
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
          items={[]}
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
      label: "Submission",
      showLabel: "Show the submission",
      content: openRow ? (
        <SubmissionRecord
          key={openRow.id}
          submission={openRow}
          listing={openRow.listingId ? (data.listings[openRow.listingId] ?? null) : null}
          duplicates={data.duplicates[openRow.id] ?? []}
          {...notes.noteFor(openRow.id)}
          onDecided={() => {
            notes.drop([openRow.id])
            void onChanged()
          }}
        />
      ) : (
        <EmptyRecord
          title="Submission"
          icon={<InboxIcon aria-hidden />}
          line={
            data.total
              ? "Click a submission to see it here."
              : q.trim() || (status && status !== "pending_review")
                ? NO_MATCH_LINE
                : "Nothing to read yet."
          }
          hideLabel="Hide the submission"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={rejecting !== null}
        onOpenChange={(open) => {
          if (!open) setRejecting(null)
        }}
        title={lastRejecting && lastRejecting.length > 1 ? `Reject ${lastRejecting.length} submissions?` : "Reject this submission?"}
        description={
          lastRejecting
            ? `Each sender gets the rejection email, so ${lastRejecting.length} ${plural(lastRejecting.length, "email goes", "emails go")} out. Nothing becomes a listing.`
            : null
        }
        confirmLabel={lastRejecting && lastRejecting.length > 1 ? `Reject ${lastRejecting.length}` : "Reject"}
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!rejecting) return
            const refused: { row: (typeof rejecting)[number]; error: unknown }[] = []
            let notEmailed = 0
            for (const submission of rejecting) {
              try {
                const { emailed } = await decideSubmission({ id: submission.id, decision: "reject" })
                if (!emailed) notEmailed += 1
              } catch (error) {
                refused.push({ row: submission, error })
              }
            }
            setRejecting(null)
            selection.setSelected(new Set(refused.map(({ row }) => row.id)))
            // The kept ones keep their note too.
            notes.drop(rejecting.filter((asked) => !refused.some(({ row }) => row.id === asked.id)).map((asked) => asked.id))
            await onChanged()
            const problem = batchOutcome({ asked: rejecting, refused, verb: "rejected", nameOf: (row) => row.businessName })
            if (problem) throw problem
            if (notEmailed) toast.warning(`${notEmailed} ${plural(notEmailed, "sender was", "senders were")} not reached by email. The rejections still hold.`)
          })
        }
      />
    ),
  })
}

/**
 * One submission on the right: what was sent, the warning when it looks like
 * a listing already on the site, and a note back. Reject and Approve and
 * publish are in the footer. A decided one reads only.
 */
function SubmissionRecord({
  submission,
  listing,
  duplicates,
  note,
  setNote,
  onDecided,
}: {
  submission: Submission
  listing: { title: string; slug: string } | null
  duplicates: SubmissionsPage["duplicates"][string]
} & AnswerProps) {
  const navigate = useNavigate()
  const [run, busy] = useAsyncAction(getAdminSubmissionErrorMessage)
  const decided = submission.status !== "pending_review"

  const decide = (decision: "approve" | "reject", alreadyListedId?: string) =>
    void run(async () => {
      const { emailed } = await decideSubmission({ id: submission.id, decision, note, alreadyListedId })
      // Amber, not green, when the sender was not reached: the decision held, but it is not finished.
      if (!emailed) toast.warning(submissionDecisionMessage(decision, emailed))
      onDecided()
    })
  const askFirst = useAskFirst({
    title: "Reject this submission?",
    description: `${submission.contactEmail || "The sender"} gets the rejection email${note.trim() ? " with your note" : ""}. Nothing becomes a listing.`,
    confirmLabel: "Reject",
    busy,
  })

  const menuActions: MenuAction[] =
    listing && submission.listingId
      ? [
          {
            label: "Open the listing it became",
            icon: <StoreIcon className="size-4" />,
            onSelect: () => void navigate({ to: "/admin/listings", search: { open: submission.listingId ?? undefined } }),
          },
        ]
      : decided
        ? // Hidden once decided, as the other queues do, rather than
          // greyed out with no word on why.
          []
        : [
            { label: "Approve and publish", icon: <CheckIcon className="size-4" />, onSelect: () => decide("approve"), disabled: busy },
            { label: "Reject", icon: <XIcon className="size-4" />, destructive: true, onSelect: () => askFirst.ask(() => decide("reject")), disabled: busy },
          ]

  return (
    <RecordFrame
      avatar={<InboxIcon aria-hidden />}
      title={submission.businessName}
      line={decided ? REVIEW_STATUS_LABELS[submission.status] : `Waiting ${waitedText(submission.verifiedAt ?? submission.createdAt)}`}
      hideLabel="Hide the submission"
      actions={
        menuActions.length ? <RecordMenu label="Submission menu" actions={menuActions} /> : undefined
      }
      body={
        <>
          {askFirst.dialog}
          {!decided && duplicates.length ? (
            <PanelCard storageId="submission-duplicates" icon={<TriangleAlertIcon />} title="Possibly already listed" openWhen>
              <DuplicateWarning duplicates={duplicates} busy={busy} onReject={(listingId) => askFirst.ask(() => decide("reject", listingId))} />
            </PanelCard>
          ) : null}
          <PanelCard storageId="submission-sent" icon={<InboxIcon />} title="What was sent">
            <DetailRows>
              <DetailRow label="Contact email" value={<ContactLink value={submission.contactEmail} />} />
              <DetailRow label="Address" value={submission.address || "Not given"} />
              <DetailRow label="Phone" value={<ContactLink value={submission.phone} />} />
              <DetailRow label="Website" value={<ProofLink url={submission.website} />} />
              <DetailRow label="Categories" value={submission.categoryNames.join(", ") || "None"} />
              <DetailRow label="Confirmed by email" value={submission.verifiedAt ? formatDate(submission.verifiedAt) : "Not yet"} />
            </DetailRows>
            {submission.description ? <p className="mt-3 text-sm whitespace-pre-wrap">{submission.description}</p> : null}
          </PanelCard>
          {decided ? (
            submission.reviewNote || listing ? (
              <PanelCard storageId="submission-decided" icon={<MessageSquareTextIcon />} title="The answer">
                {submission.reviewNote ? <p className="text-sm whitespace-pre-wrap">{submission.reviewNote}</p> : null}
                {listing ? <DetailNote>It became {listing.title}.</DetailNote> : null}
              </PanelCard>
            ) : null
          ) : (
            <PanelCard storageId="submission-note" icon={<ReplyIcon />} title="A note back">
              <div className="grid gap-2">
                <p className="text-sm text-muted-foreground">Emailed to the sender either way. Optional when approving, worth writing when not.</p>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="submission-note">Note</FieldLabel>
                  <CharacterCount value={note} max={500} />
                </div>
                <Textarea id="submission-note" rows={3} maxLength={500} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
              </div>
            </PanelCard>
          )}
        </>
      }
      footer={
        decided ? (
          <FooterState>
            <span className="text-muted-foreground">
              {REVIEW_STATUS_LABELS[submission.status]}
              {submission.reviewedAt ? ` on ${formatDate(submission.reviewedAt)}` : ""}
            </span>
          </FooterState>
        ) : (
          <>
            <FooterState>
              <span className="text-muted-foreground">Approving publishes it straight away.</span>
            </FooterState>
            <Button type="button" variant="outline" disabled={busy} onClick={() => askFirst.ask(() => decide("reject"))}>
              Reject
            </Button>
            <Button type="button" disabled={busy} onClick={() => decide("approve")}>
              {/* "Approve" alone: the line beside it says what approving
                  does, and the side panel opens 172px wide, where "Approve and
                  publish" ran 4px past its edge. The ⋮ keeps the long words. */}
              Approve
            </Button>
          </>
        )
      }
    />
  )
}
