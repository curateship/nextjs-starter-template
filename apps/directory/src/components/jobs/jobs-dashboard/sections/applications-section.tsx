import * as React from "react"
import {
  BriefcaseBusinessIcon,
  CalendarIcon,
  CheckIcon,
  CircleDotIcon,
  FileTextIcon,
  MailIcon,
  MessageCircleQuestionIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react"
import { toast } from "sonner"
import { useNavigate } from "@tanstack/react-router"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import {
  ListPager,
  NO_MATCH_LINE,
  NoMatches,
  RecordMenu,
  useOpenFirstRow,
} from "@/components/directory/listings-dashboard/section-parts"
import { PropertyButton, PropertyFact, PropertyMenuRow, PropertyRows, PropertyText } from "@/components/directory/property-rows"
import type { JobsLoaded, JobsSectionProps } from "@/components/jobs/jobs-dashboard/load-section"
import { NotAFitDialog } from "@/components/jobs/not-a-fit-dialog"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  getJobErrorMessage,
  removeApplications,
  saveApplicationsStage,
  saveNotAFit,
  type JobApplication,
} from "@/lib/api/jobs/jobs"
import { initialsFor } from "@/lib/crm/inbox-time"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { APPLICATION_KEEP_DAYS, applicationDeletedOn, STAGE_LABELS, STAGES, readStage, type Stage } from "@/lib/jobs/application-fields"
import { resumeHref } from "@/lib/jobs/resume-files"
import { SPARE_WIDTH_CELL } from "@/lib/layout/spare-width-cell"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

type Data = Extract<JobsLoaded, { section: "applications" }>

const ANY_STAGE = "any"
/** Not a fit is one person at a time, because it asks about the email. */
const BULK_STAGES = STAGES.filter((stage) => stage !== "not_a_fit")

/**
 * The Applications row (task jobs/01, Parts 12 and 13): everybody who applied
 * on the site, newest first, with the job they are for. Filter narrows it to
 * one stage, and an open job's Applications line narrows it to that job.
 *
 * - **Header:** "N selected" (a stage, Delete), search, Select and Filter.
 * - **Right:** the application, with its stage as a line that saves at once.
 */
export function ApplicationsSection({ data, search, frame, onChanged }: JobsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const { page } = data
  const q = search.q ?? ""
  const { stage } = search
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<string[] | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm)
  const [refusing, setRefusing] = React.useState<JobApplication | null>(null)
  const [run, busy] = useAsyncAction(getJobErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()

  const listKey = `${q}|${stage ?? ""}|${search.job ?? ""}|${page.page}|${page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const rows = page.applications
  // Read while the row is still there: the list may be read again before the window is gone.
  const lastName = useLastValue(confirm ? (rows.find((row) => row.id === confirm[0])?.name ?? "") : null)
  const ids = rows.map((row) => row.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openRow = rows.find((row) => row.id === openId) ?? null
  const ticked = [...selection.selected]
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

  const setStage = (list: string[], next: Stage) =>
    void run(async () => {
      await saveApplicationsStage(list, next)
      selection.clear()
      await onChanged()
    })

  const filterCount = (stage ? 1 : 0) + (search.job ? 1 : 0)
  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={UsersIcon} label="Applications" />}
        end={<PanelReopenButton side="right" label="Show the application" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <>
                  {BULK_STAGES.map((each) => (
                    <SelectedMenuRow
                      key={each}
                      onClick={() => {
                        menu.close()
                        setStage(ticked, each)
                      }}
                    >
                      Mark {STAGE_LABELS[each]}
                    </SelectedMenuRow>
                  ))}
                  <SelectedMenuSeparator />
                  <SelectedMenuRow
                    className="text-destructive"
                    onClick={() => {
                      menu.close()
                      setConfirm(ticked)
                    }}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        menuLabel="More for applications"
        search={{
          name: "application-search",
          label: "Search applications by name, email or job",
          placeholder: "Search applications",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            contentClassName="w-60"
            count={filterCount}
            onClear={() => setListSearch({ stage: undefined, job: undefined, page: undefined })}
            save={null}
          >
            <FilterRow id="applications-stage" label="Stage">
              <Select
                value={stage ?? ANY_STAGE}
                onValueChange={(value) => setListSearch({ stage: value === ANY_STAGE ? undefined : value, page: undefined })}
              >
                <SelectTrigger id="applications-stage" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY_STAGE}>Any stage</SelectItem>
                  {STAGES.map((each) => (
                    <SelectItem key={each} value={each}>
                      {STAGE_LABELS[each]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
            {search.job ? (
              <p className="text-sm text-muted-foreground">
                Only people who applied to {page.job?.title ?? "a job that is gone"}.
              </p>
            ) : null}
          </FilterPopover>
        }
        primary={null}
      />
      <CrmTable<"person">
        columns={[
          { key: "person", label: "Person", column: "main", className: "w-auto min-w-40", sortable: false },
          { key: "job", label: "Job", column: "meta", className: "hidden w-auto md:hidden @lg:table-cell", sortable: false },
          { key: "stage", label: "Stage", column: "meta", className: "hidden md:hidden @xl:table-cell", sortable: false },
          { key: "applied", label: "Applied", column: "meta", className: "hidden md:hidden @2xl:table-cell", sortable: false },
        ]}
        sort="person"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? {
                noun: "applications",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0 ? null : q.trim() || filterCount ? (
            <NoMatches
              words={q}
              noun="applications"
              onClear={() => setListSearch({ q: undefined, stage: undefined, job: undefined, page: undefined })}
            />
          ) : (
            "Nobody has applied yet. People apply on an open job's page."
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
            onDelete={() => setConfirm([row.id])}
            onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
          >
            <MainCell avatar={{ name: row.name, email: row.email }} name={row.name} line={row.email} />
            <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
              <span className={SPARE_WIDTH_CELL}>
                {row.jobTitle}, {row.placeName}
              </span>
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @xl:table-cell">
              <Chip muted={row.stage !== "new"}>{STAGE_LABELS[row.stage]}</Chip>
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @2xl:table-cell">
              {formatDate(row.createdAt)}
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
              label: "Delete",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: () => setConfirm([rightClicked.id]),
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
      label: "Application",
      showLabel: "Show the application",
      content: openRow ? (
        <ApplicationRecord
          key={openRow.id}
          application={openRow}
          busy={busy}
          onStage={(next) => {
            if (next === openRow.stage) return
            if (next === "not_a_fit") setRefusing(openRow)
            else setStage([openRow.id], next)
          }}
          onDelete={() => setConfirm([openRow.id])}
        />
      ) : (
        <EmptyRecord
          title="Application"
          icon={<UsersIcon aria-hidden />}
          line={q.trim() || filterCount ? NO_MATCH_LINE : "Applications show here once somebody applies."}
          hideLabel="Hide the application"
        />
      ),
    },
    windows: (
      <>
        <NotAFitDialog
          application={refusing}
          busy={busy}
          onCancel={() => setRefusing(null)}
          onConfirm={(emailThem) =>
            void run(async () => {
              if (!refusing) return
              const { emailed } = await saveNotAFit({ id: refusing.id, emailThem })
              setRefusing(null)
              await onChanged()
              // Amber, as on Approve: the stage held, only the email did not go.
              if (emailThem && !emailed) toast.warning("Marked as Not a fit, but the email could not be sent.")
            })
          }
        />
        <ConfirmDialog
          open={confirm !== null}
          onOpenChange={(open) => {
            if (!open) setConfirm(null)
          }}
          title={
            lastConfirm && lastConfirm.length > 1
              ? `Delete ${lastConfirm.length} applications?`
              : `Delete the application from ${lastName || "this person"}?`
          }
          description={
            lastConfirm && lastConfirm.length > 1
              ? "Their résumés are deleted too. This can't be undone."
              : "The résumé is deleted too. This can't be undone."
          }
          confirmLabel={lastConfirm && lastConfirm.length > 1 ? `Delete ${lastConfirm.length} applications` : "Delete application"}
          destructive
          loading={busy}
          onConfirm={() =>
            void run(async () => {
              if (!confirm) return
              await removeApplications(confirm)
              selection.clear()
              setConfirm(null)
              // The list is read again first: moving to another record at the same
              // moment would call that reading off and leave the deleted application there.
              await onChanged()
              // The open application gone, the first row opens in its place.
              if (openId && confirm.includes(openId)) setOpen(undefined)
            })
          }
        />
      </>
    ),
  })
}

/** One application on the right. Nothing here is typed, so only its stage saves. */
function ApplicationRecord({
  application,
  busy,
  onStage,
  onDelete,
}: {
  application: JobApplication
  busy: boolean
  onStage: (stage: Stage) => void
  onDelete: () => void
}) {
  const navigate = useNavigate()
  const { resume } = application
  return (
    <RecordFrame
      avatar={initialsFor(application.name, application.email)}
      title={application.name}
      line={application.email}
      hideLabel="Hide the application"
      actions={
        <RecordMenu
          label="Application menu"
          actions={[
            {
              label: "Delete application",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: onDelete,
              disabled: busy,
            },
          ]}
        />
      }
      bodyClassName="gap-4 pt-2"
      body={
        <>
          <PropertyRows>
            <PropertyMenuRow
              icon={<CircleDotIcon />}
              label="Stage"
              value={STAGE_LABELS[application.stage]}
              options={STAGES.map((each) => ({ value: each, label: STAGE_LABELS[each] }))}
              selected={application.stage}
              onPick={(next) => onStage(readStage(next))}
            />
            <PropertyButton
              icon={<BriefcaseBusinessIcon />}
              label="Job"
              value={<PropertyText>{`${application.jobTitle}, ${application.placeName}`}</PropertyText>}
              onClick={() =>
                void navigate({
                  to: "/admin/jobs",
                  search: { tab: application.jobStatus === "closed" ? "closed" : undefined, open: application.jobId },
                })
              }
            />
            <PropertyFact icon={<CalendarIcon />} label="Applied" value={formatDate(application.createdAt)} />
            <PropertyFact
              icon={<MailIcon />}
              label="Email"
              value={
                <a href={`mailto:${application.email}`} className="underline underline-offset-2">
                  {application.email}
                </a>
              }
            />
            <PropertyFact
              icon={<FileTextIcon />}
              label="Résumé"
              tone={resume ? "plain" : "empty"}
              value={
                resume ? (
                  <a href={resumeHref(application.id)} className="underline underline-offset-2">
                    {resume.name}
                  </a>
                ) : (
                  "None"
                )
              }
            />
            {application.question ? (
              <>
                <PropertyFact icon={<MessageCircleQuestionIcon />} label="Question" value={application.question} />
                <PropertyFact
                  icon={<CheckIcon />}
                  label="Answer"
                  value={application.answer || "Not answered"}
                  tone={application.answer ? "plain" : "empty"}
                />
              </>
            ) : null}
            {application.stage === "not_a_fit" ? (
              <PropertyFact
                icon={<MailIcon />}
                label="Told"
                value={application.refusalSentAt ? `Emailed ${formatDate(application.refusalSentAt)}` : "Not emailed"}
              />
            ) : null}
          </PropertyRows>
          {application.note ? (
            <section className="grid gap-1 text-sm">
              <h3 className="text-muted-foreground">Note</h3>
              <p className="whitespace-pre-line [overflow-wrap:anywhere]">{application.note}</p>
            </section>
          ) : null}
          {resume ? (
            <p className="text-xs text-muted-foreground">
              Nothing checks résumé files for viruses, so open them with care.
            </p>
          ) : null}
        </>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">
              {application.jobClosedAt
                ? `Deleted on ${formatDate(applicationDeletedOn(application.jobClosedAt))}, with the résumé.`
                : `Deleted ${APPLICATION_KEEP_DAYS} days after the job closes, with the résumé.`}
            </span>
          </FooterState>
          <Button asChild variant="outline">
            <a href={`mailto:${application.email}?subject=${encodeURIComponent(`${application.jobTitle} at ${application.placeName}`)}`}>
              Email them
            </a>
          </Button>
        </>
      }
    />
  )
}
