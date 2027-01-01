import * as React from "react"
import { ActivityIcon, CalendarRangeIcon, ClipboardListIcon, MoonIcon, SendIcon, StickyNoteIcon, WeightIcon, WindIcon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { checkInWeekWords } from "@/components/fitness/coaching/check-in"
import type { ProgramsSectionProps } from "@/components/fitness/programs/programs-section"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList, type ListColumn } from "@/components/shared/three-panel/records-list"
import { checkInsSeen, type CheckIn } from "@/lib/api/fitness/check-ins"
import { CHECK_IN_SCORES, type CheckInScoreKey } from "@/lib/fitness/check-in"
import { formatDay, formatShortDay } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { formatWeight } from "@/lib/fitness/weights"
import { NONE } from "@/lib/fitness/words"

type Column = "week" | "weight" | CheckInScoreKey | "sent"

const SCORE_ICONS: Record<CheckInScoreKey, React.ReactNode> = { sleep: <MoonIcon />, stress: <WindIcon />, training: <ActivityIcon /> }
const SHORT: Record<CheckInScoreKey, string> = { sleep: "Sleep", stress: "Stress", training: "Training" }
const AT = { weight: "table-cell", score: "hidden md:hidden @lg:table-cell", sent: "hidden md:hidden @3xl:table-cell" }

/**
 * Check-ins, a row a week with its figures side by side so a trend shows, and
 * the note on a click (Tyler, 1 Jan 2027, picks 85 and 86). A coach reads a
 * client's here, and somebody with a coach the ones they sent. A coach opening
 * it takes the New mark off Clients.
 */
export function CheckInsSection({ page, search, frame, tabs, onChanged, clientName }: ProgramsSectionProps & { clientName: string | null }) {
  const rows = page.checkIns
  const { unit } = page.preferences
  const newest = rows[0]?.id
  const clientId = clientName === null ? null : page.personId
  React.useEffect(() => {
    if (clientId && newest) void checkInsSeen(clientId).catch(() => undefined)
  }, [clientId, newest])

  const work = useRecordWork({ describeError: getFitnessErrorMessage, refresh: onChanged })
  const list = useRecordsList({
    noun: { one: "check-in", many: "check-ins" },
    rows: rows.map((row) => ({ id: row.id, name: checkInWeekWords(row.week) })),
    openId: search.open,
    filterKey: "checkins",
    listKey: "checkins",
    work,
    describeError: getFitnessErrorMessage,
  })
  const open = rows.find((row) => row.id === search.open)
  const columns: ListColumn<CheckIn, Column>[] = [
    {
      key: "weight",
      label: "Bodyweight",
      sortable: false,
      className: AT.weight,
      cellClassName: "tabular-nums",
      cell: (row) => (row.weightKg === null ? NONE : formatWeight(row.weightKg, unit)),
    },
    ...CHECK_IN_SCORES.map(({ key }) => ({
      key,
      label: SHORT[key],
      sortable: false as const,
      className: AT.score,
      cellClassName: "tabular-nums",
      cell: (row: CheckIn) => row[key] ?? NONE,
    })),
    { key: "sent", label: "Sent", sortable: false, className: AT.sent, cell: (row) => formatDay(row.sentAt.slice(0, 10)) },
  ]
  const empty = clientName ? `${clientName} hasn't sent a check-in yet. They're asked every Sunday.` : "No check-ins yet. You're asked every Sunday."
  return frame({
    ids: rows.map((row) => row.id),
    showMiddleFor: "checkins",
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<CheckIn, Column>
        name="fitness-check-ins"
        list={list}
        rows={rows}
        tabs={tabs}
        search={null}
        main={{
          label: "Week",
          key: "week",
          sortable: false,
          cell: (row) => ({
            name: `Week of ${formatShortDay(row.week)}`,
            children: row.note ? <StickyNoteIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Has a note" /> : null,
          }),
        }}
        columns={columns}
        sort="week"
        direction="desc"
        onSort={() => undefined}
        rowButtons={false}
        bulk={null}
        empty={empty}
      />
    ),
    right: {
      label: "Check-in",
      showLabel: "Show the check-in",
      content: open ? (
        <RecordFrame
          key={open.id}
          avatar={<ClipboardListIcon aria-hidden />}
          title={`Week of ${formatShortDay(open.week)}`}
          hideLabel="Hide the check-in"
          body={
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
              <RecordDetails storageId="fitness-check-in-details">
                <PropertyRows>
                  <PropertyFact icon={<CalendarRangeIcon />} label="Week" value={checkInWeekWords(open.week)} />
                  <PropertyFact
                    icon={<WeightIcon />}
                    label="Bodyweight"
                    value={open.weightKg === null ? NONE : formatWeight(open.weightKg, unit)}
                    tone={open.weightKg === null ? "empty" : undefined}
                  />
                  {CHECK_IN_SCORES.map((question) => (
                    <PropertyFact
                      key={question.key}
                      icon={SCORE_ICONS[question.key]}
                      label={SHORT[question.key]}
                      // Stress runs the other way from sleep and training, so each says what 5 means.
                      tip={`1 is ${question.low.toLowerCase()}, 5 is ${question.high.toLowerCase()}.`}
                      value={open[question.key] === null ? NONE : `${open[question.key]} of 5`}
                      tone={open[question.key] === null ? "empty" : undefined}
                    />
                  ))}
                  <PropertyFact icon={<SendIcon />} label="Sent" value={formatDay(open.sentAt.slice(0, 10))} />
                </PropertyRows>
              </RecordDetails>
              {open.note ? (
                <PanelCard icon={<StickyNoteIcon />} storageId="fitness-check-in-note" title="Note">
                  <p className="text-sm whitespace-pre-line [overflow-wrap:anywhere]">{open.note}</p>
                </PanelCard>
              ) : null}
            </div>
          }
        />
      ) : (
        <EmptyRecord title="Check-in" icon={<ClipboardListIcon aria-hidden />} line="No check-ins yet." hideLabel="Hide the check-in" />
      ),
    },
  })
}
