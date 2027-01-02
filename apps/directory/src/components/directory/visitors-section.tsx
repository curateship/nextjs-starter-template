import * as React from "react"
import { CircleDotIcon, type LucideIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { RefusalQuestion } from "@/components/directory/refusal-question"
import type { ListFilter } from "@/components/shared/list-filters"
import { PropertyMenuRow } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { ChoiceCell } from "@/components/shared/table-cells"
import { emailAction } from "@/components/shared/three-panel/email-them"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { changeOne, deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type BulkPick, BulkPickRows, type ListColumn, type Noun, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { VisitorRecord } from "@/components/shared/three-panel/visitor-record"
import type { BulkChange } from "@/lib/bulk-change"
import { visitorSortDirection, type VisitorSortColumn, visitorSortOf } from "@/lib/directory/visitor-sort"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Visitor = { id: string; name: string; email: string }

/** The stages whoever answers moves a person through. */
type Stages<Row, Stage extends string> = {
  all: readonly Stage[]
  labels: Record<Stage, string>
  of: (row: Row) => Stage
  /** The one that ends well, in green. New is blue and the rest are grey. */
  good: Stage
  /** Filter's stage. */
  filter: Stage | undefined
  change: (ids: string[], stage: Stage) => Promise<BulkChange>
  /** The no, which asks about the email first, one person at a time. */
  refusal?: {
    stage: Stage
    /** The whole email, since its words are fixed. */
    words: (row: Row) => string
    emailedAt: (row: Row) => Date | string | null
    send: (input: { id: string; emailThem: boolean }) => Promise<{ emailed: boolean }>
  }
}

/**
 * The people who used one of the site's forms, as a list and its open record:
 * enquiries, viewings, rental applications and job applications. Each kind
 * hands over its columns, its lines in Details and what can be done; the list
 * and the record are the shell's.
 */
export function VisitorsSection<Row extends Visitor, Stage extends string = never>({
  name,
  kind,
  noun,
  title,
  icon: Icon,
  heading,
  tabs,
  search,
  searchLabel,
  soonestFirst,
  rows,
  page,
  columns,
  about,
  subject,
  stages,
  filter,
  narrowed,
  remove,
  details,
  empty,
  describeError,
  frame,
  onChanged,
}: {
  /** What its columns are saved under. Never renamed. */
  name: string
  /** What its record's footer and cards are saved under. Never renamed. */
  kind: string
  noun: Noun
  /** "Enquiry", for a phone's way back. */
  title: string
  icon: LucideIcon
  heading?: React.ComponentProps<typeof RecordsList>["heading"]
  tabs?: React.ReactNode
  search: { q?: string; open?: string; sort?: string; direction?: "asc" | "desc" }
  searchLabel: string
  /** For times still to come. */
  soonestFirst?: boolean
  rows: Row[]
  page: { page: number; pageSize: number; total: number }
  /** After the person. Stage goes before the last. */
  columns: ListColumn<Row, VisitorSortColumn>[]
  /** What they wrote about, after their stage in the record's header. */
  about: (row: Row) => string
  /** What an email to them is about. */
  subject: (row: Row) => string
  stages?: Stages<Row, Stage>
  /** The kind's own filter, beside Stage. */
  filter?: ListFilter & { clear: Record<string, undefined> }
  /** Only one property's or one job's, from its record. */
  narrowed: { label: string; title: string; clear: Record<string, undefined> } | null
  /** `withIt` is what goes too: "The résumé is deleted too." */
  remove?: { run: (ids: string[]) => Promise<{ done: string[]; kept: string[] }>; withIt: (many: boolean) => string }
  /** The record's own lines in Details, with its Stage line to put first. */
  details: (row: Row, stage: React.ReactNode) => React.ReactNode
  /** Said while there is nobody. */
  empty: string
  describeError: (error: unknown) => string
  frame: CrmFrame
  onChanged: () => Promise<unknown>
}) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const { sort, direction } = visitorSortOf(search, soonestFirst)
  const onSort = useListSort<VisitorSortColumn>({ sort, direction }, visitorSortDirection)
  const filtered = Boolean(stages?.filter || filter?.value || narrowed)
  const filterKey = [q, stages?.filter, filter?.value, narrowed?.title].join("|")
  const work = useRecordWork({ describeError, refresh: onChanged })
  const list = useRecordsList({
    noun,
    rows,
    openId: search.open,
    filterKey,
    listKey: [filterKey, sort, direction, page.page, page.pageSize].join("|"),
    work,
    describeError,
  })
  const [refusing, setRefusing] = React.useState<Row | null>(null)
  const openRow = rows.find((row) => row.id === search.open)

  /** One moved out of the stage Filter shows leaves the list, and the next opens. */
  const leaves = (stage: Stage) => stages?.filter !== undefined && stages.filter !== stage
  const move = (row: Row, stage: Stage, job: () => Promise<BulkChange>) =>
    leaves(stage) ? list.changeMany([row.id], job, { leave: true }) : work.work(row.id, () => changeOne(job()))
  const pickStage = (row: Row, stage: Stage) => {
    if (!stages) return
    if (stage === stages.refusal?.stage) return setRefusing(row)
    return work.run(() => move(row, stage, () => stages.change([row.id], stage)))
  }
  const tone = (stage: Stage): StatusTone => (stage === stages?.all[0] ? "coming" : stage === stages?.good ? "live" : "quiet")
  const stageOptions = stages?.all.map((each) => ({ value: each, label: stages.labels[each] })) ?? []

  const actionsOf = (row: Row): RecordAction[] => [
    emailAction({ name: row.name, email: row.email, subject: subject(row) }),
    ...(remove
      ? [
          deleteAction({
            title: `Delete the ${noun.one} from ${row.name}?`,
            description: `${remove.withIt(false)} They are not told. This can't be undone.`.trim(),
            describeError,
            work: () => list.deleteMany(() => remove.run([row.id])),
          }),
        ]
      : []),
  ]

  const noFilters = { ...(stages ? { stage: undefined } : {}), ...filter?.clear, ...narrowed?.clear, page: undefined }
  const stageColumn: ListColumn<Row, VisitorSortColumn>[] = stages
    ? [
        {
          key: "stage",
          label: "Stage",
          width: 145,
          cell: (row) => (
            <ChoiceCell<Stage>
              label={`Stage of ${row.name}`}
              value={stages.of(row)}
              options={stageOptions}
              onPick={async (next) => void (await pickStage(row, next))}
            >
              {(stage) => <StatusLabel tone={tone(stage)}>{stages.labels[stage]}</StatusLabel>}
            </ChoiceCell>
          ),
        },
      ]
    : []

  const middle = (
    <RecordsList<Row, VisitorSortColumn>
      name={name}
      list={list}
      rows={rows}
      tabs={tabs}
      heading={heading}
      search={{ value: q, label: searchLabel }}
      filters={{
        filters: [
          ...(stages
            ? [
                {
                  id: "stage",
                  label: "Stage",
                  all: "All stages",
                  value: stages.filter,
                  options: stageOptions,
                  onPick: (stage: string | undefined) => setListSearch({ stage, page: undefined }),
                },
              ]
            : []),
          ...(filter ? [filter] : []),
          ...(narrowed
            ? [
                {
                  id: "about",
                  label: narrowed.label,
                  all: "",
                  value: narrowed.title,
                  options: [],
                  onPick: () => setListSearch({ ...narrowed.clear, page: undefined }),
                  own: { box: <p className="text-sm text-muted-foreground">{narrowed.title}</p>, words: narrowed.title },
                },
              ]
            : []),
        ],
        onClear: () => setListSearch(noFilters),
      }}
      main={{
        key: "person",
        label: "Person",
        cell: (row) => ({ avatar: { name: row.name, email: row.email }, name: row.name, narrow: about(row), line: row.email }),
      }}
      columns={[...columns.slice(0, -1), ...stageColumn, ...columns.slice(-1)]}
      sort={sort}
      direction={direction}
      onSort={onSort}
      usualSort={visitorSortOf({}, soonestFirst)}
      actions={actionsOf}
      bulk={
        stages && remove
          ? {
              picks: [
                {
                  key: "stage",
                  label: "Set the stage",
                  icon: CircleDotIcon,
                  content: (menu) => (
                    <BulkPickRows
                      menu={menu}
                      rows={stageOptions
                        .filter((option) => option.value !== stages.refusal?.stage)
                        .map((option) => ({ key: option.value, label: option.label, value: option.value }))}
                      onPick={(stage) =>
                        void work.run(() => list.changeMany(list.ticked, (ids) => stages.change(ids, stage), { leave: leaves(stage) }))
                      }
                    />
                  ),
                } satisfies BulkPick,
              ],
              actions: [
                list.ask({
                  tick: "delete",
                  label: "Delete",
                  icon: Trash2Icon,
                  destructive: true,
                  title: `Delete ${list.these}?`,
                  description: `${remove.withIt(list.ticked.length > 1)} Nobody is told. This can't be undone.`.trim(),
                  confirmLabel: "Delete",
                  job: () => list.deleteMany(() => remove.run(list.ticked)),
                }),
              ],
            }
          : null
      }
      empty={
        q.trim() || filtered ? (
          <NoMatches words={q} noun={noun.many} onClear={() => setListSearch({ q: undefined, ...noFilters })} />
        ) : (
          empty
        )
      }
      pager={page}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: title,
      showLabel: `Show the ${noun.one}`,
      content: openRow ? (
        <VisitorRecord
          key={openRow.id}
          kind={kind}
          noun={noun.one}
          name={openRow.name}
          email={openRow.email}
          status={stages ? { label: stages.labels[stages.of(openRow)], dot: STATUS_DOT[tone(stages.of(openRow))] } : undefined}
          line={[stages?.labels[stages.of(openRow)], about(openRow)].filter(Boolean).join(" · ")}
          actions={actionsOf(openRow)}
        >
          {details(
            openRow,
            stages ? (
              <PropertyMenuRow
                icon={<CircleDotIcon />}
                label="Stage"
                value={<StatusLabel tone={tone(stages.of(openRow))}>{stages.labels[stages.of(openRow)]}</StatusLabel>}
                options={stageOptions}
                selected={stages.of(openRow)}
                busy={work.busy}
                onPick={(next) => void pickStage(openRow, next as Stage)}
              />
            ) : null
          )}
        </VisitorRecord>
      ) : (
        <EmptyRecord
          title={title}
          icon={<Icon aria-hidden />}
          line={q.trim() || filtered ? NO_MATCH_LINE : empty}
          hideLabel={`Hide the ${noun.one}`}
        />
      ),
    },
    windows:
      refusing && stages?.refusal ? (
        <RefusalQuestion
          key={refusing.id}
          name={refusing.name}
          label={stages.labels[stages.refusal.stage]}
          words={stages.refusal.words(refusing)}
          emailedAt={stages.refusal.emailedAt(refusing)}
          busy={work.busy}
          onClose={() => setRefusing(null)}
          onConfirm={(emailThem) =>
            void work.run(async () => {
              const { stage, send } = stages.refusal!
              await move(refusing, stage, async () => {
                const { emailed } = await send({ id: refusing.id, emailThem })
                // Amber, not red: the stage held, only the email did not go.
                if (emailThem && !emailed) toast.warning(`Marked as ${stages.labels[stage]}, but the email could not be sent.`)
                return { done: [refusing.id], same: [], kept: [] }
              })
              setRefusing(null)
            })
          }
        />
      ) : null,
  })
}
