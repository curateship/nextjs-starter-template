import { CalendarXIcon, CircleDotIcon, Trash2Icon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { ProgramPicture } from "@/components/fitness/programs/program-record"
import { useProgramRecordActions } from "@/components/fitness/programs/program-record-actions"
import type { ProgramsSectionProps } from "@/components/fitness/programs/programs-section"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import type { BinRow } from "@/lib/api/fitness/bin"
import { BIN_DAYS, binGoesDay } from "@/lib/fitness/bin"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"

/**
 * The Programs list's Bin tab (Tyler, 1 Jan 2027, pick 22): deleted programs,
 * newest first, each saying the day it goes for good. Put back is one click,
 * and only Delete for good asks. A coach sees a client's.
 */
export function BinSection({ page, search, frame, tabs, onChanged, mine }: ProgramsSectionProps & { mine: boolean }) {
  const rows = page.bin
  const timeZone = page.preferences.timeZone ?? undefined
  const actions = useProgramRecordActions({ today: page.today, mine, isCoach: page.isCoach })
  const work = useRecordWork({ describeError: getFitnessErrorMessage, refresh: onChanged })
  const list = useRecordsList({
    noun: { one: "program", many: "programs" },
    rows,
    openId: search.open,
    filterKey: "bin",
    listKey: "bin",
    work: { ...work, busy: actions.busy },
    describeError: getFitnessErrorMessage,
  })
  const open = rows.find((row) => row.id === search.open)
  return frame({
    ids: rows.map((row) => row.id),
    showMiddleFor: "bin",
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<BinRow, "name" | "goes">
        name="fitness-programs-bin"
        list={list}
        rows={rows}
        tabs={tabs}
        search={null}
        main={{ label: "Program", key: "name", sortable: false, cell: (row) => ({ name: row.name, lead: <ProgramPicture url={null} /> }) }}
        columns={[{ key: "goes", label: "Goes for good", sortable: false, column: "preview", className: "table-cell", cell: (row) => binGoesDay(row.deletedAt, timeZone) }]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        actions={(row) => actions.binned([row])}
        rowButtons={false}
        bulk={{ actions: actions.binned(rows.filter((row) => list.ticked.includes(row.id))) }}
        empty={`The Bin is empty. A deleted program waits here for ${BIN_DAYS} days.`}
      />
    ),
    right: {
      label: "Program",
      showLabel: "Show the program",
      content: open ? (
        <RecordFrame
          key={open.id}
          avatar={<Trash2Icon aria-hidden />}
          title={open.name}
          hideLabel="Hide the program"
          body={
            <RecordDetails storageId="fitness-program-details">
              <PropertyRows>
                <PropertyFact icon={<CircleDotIcon />} label="Status" value="In the Bin" />
                <PropertyFact icon={<CalendarXIcon />} label="Goes for good" value={binGoesDay(open.deletedAt, timeZone)} />
              </PropertyRows>
            </RecordDetails>
          }
          footer={<RecordFooter kind="fitness-bin" defaults={["restore", "purge"]} label={`More for ${open.name}`} actions={actions.binned([open])} />}
        />
      ) : (
        <EmptyRecord title="Bin" icon={<Trash2Icon aria-hidden />} line="The Bin is empty." hideLabel="Hide the program" />
      ),
    },
  })
}
