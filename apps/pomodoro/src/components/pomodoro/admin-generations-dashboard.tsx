import { CircleAlertIcon, CircleDotIcon, CpuIcon, ShapesIcon, SparklesIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { deletesOf, FlowflyList, onlyPerson, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { MediaPreview, MediaThumb } from "@/components/pomodoro/flowfly/media-preview"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { deletePomodoroGenerationFiles, getMemberFilesErrorMessage, type AdminGenerationRow } from "@/lib/api/pomodoro/admin-uploads-tags"
import { plural } from "@/lib/format/plural"
import type { GenerationSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"

const RESULTS: Record<string, { label: string; tone: StatusTone }> = {
  ready: { label: "Worked", tone: "live" },
  failed: { label: "Failed", tone: "wrong" },
  running: { label: "Making", tone: "coming" },
  queued: { label: "In line", tone: "quiet" },
}
const resultOf = (row: AdminGenerationRow) => RESULTS[row.status] ?? { label: row.status, tone: "quiet" as const }
const PROVIDER_NAMES: Record<string, string> = { gemini: "Google", elevenlabs: "ElevenLabs" }
const kindOf = (row: AdminGenerationRow) => (row.kind === "background" ? "Background" : "Soundscape")
const madeWith = (row: AdminGenerationRow) => `${PROVIDER_NAMES[row.provider] ?? row.provider} ${row.model}`
const fileKind = (row: AdminGenerationRow) => (row.kind === "soundscape" ? "audio" : (row.fileType ?? "image"))
const lineOf = (row: AdminGenerationRow) =>
  [kindOf(row), madeWith(row), row.status === "ready" && !row.mediaId ? "File deleted" : null].filter(Boolean).join(" · ")

/**
 * Library → AI generations: every AI background and soundscape a member asked
 * for (admin task 06, part 12), the prompt, what came back and who asked.
 * Deleting removes the file and keeps the request on record. See
 * `workspace/docs/ai-generation.md`.
 */
export function AdminGenerationsDashboard({ data }: { data: FlowflyDataOf<"generations"> }) {
  const rows = data.list.rows
  const state = useFlowflyList<AdminGenerationRow>({
    noun: { one: "AI file", many: "AI files" },
    rows,
    nameOf: (row) => row.prompt,
    read: (id) => loadFlowflyRow("generations", id),
    // Only one that made a file has something to delete.
    tickable: rows.filter((row) => row.mediaId).map((row) => row.id),
    describeError: getMemberFilesErrorMessage,
  })
  const { search } = state
  const deletes = deletesOf(state, {
    run: deletePomodoroGenerationFiles,
    label: "Delete the file",
    ask: (names, count) => (count === 1 ? `Delete the file of "${names}"?` : `Delete ${names}?`),
    kept: "it has no file",
    describe: (_rows, count) =>
      `${plural(count, "The file is", "The files are")} removed from storage and from the member's picker. A room background using ${plural(count, "it", "one")} goes back to the default background, a room sound to silence. ${plural(count, "The request stays", "The requests stay")} on this list with the prompt and the result, marked File deleted. The credit is not given back, and the member is not told. This can't be undone.`,
  })
  const actionsOf = (row: AdminGenerationRow) => (row.mediaId ? [deletes.one(row)] : [])

  return (
    <FlowflyList<AdminGenerationRow, GenerationSortColumn>
      state={state}
      title="AI file"
      icon={SparklesIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search AI generations by prompt, name or email"
      filters={[
        {
          key: "kind",
          label: "Type",
          options: [
            { value: "background", label: "Background" },
            { value: "soundscape", label: "Sound" },
          ],
        },
        { key: "status", label: "Result", options: Object.entries(RESULTS).map(([value, { label }]) => ({ value, label })) },
      ]}
      narrowed={onlyPerson(search.user, rows[0]?.ownerName)}
      words={["prompt", "person", "status"]}
      main={{
        key: "prompt",
        label: "Prompt",
        cell: (row) => ({ lead: <MediaThumb kind={fileKind(row)} url={row.url || null} seed={row.id} />, name: row.prompt, line: lineOf(row) }),
      }}
      columns={[
        {
          key: "person",
          label: "Asked by",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => <MemberName id={row.userId} name={row.ownerName} email={row.ownerEmail} className="max-w-48" />,
        },
        { key: "status", label: "Result", cell: (row) => <StatusLabel tone={resultOf(row).tone}>{resultOf(row).label}</StatusLabel> },
        { key: "created", label: "Created", className: "hidden md:hidden @3xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
      ]}
      actions={actionsOf}
      bulk={{ actions: [deletes.ticked()] }}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind="generation"
          noun="AI file"
          avatar={<SparklesIcon aria-hidden />}
          title={row.prompt}
          line={lineOf(row)}
          status={{ label: resultOf(row).label, dot: STATUS_DOT[resultOf(row).tone] }}
          media={
            row.status === "ready" ? (
              <MediaPreview kind={fileKind(row)} url={(row.mediaId && row.url) || null} name={row.prompt} seed={row.id} />
            ) : undefined
          }
          defaults={["delete"]}
          actions={actionsOf(row)}
          cards={row.status === "failed" ? <RecordNotice>{row.failureReason || "It failed without a reason."}</RecordNotice> : null}
        >
          <Fact icon={<CircleDotIcon />} label="Result" value={<StatusLabel tone={resultOf(row).tone}>{resultOf(row).label}</StatusLabel>} />
          {row.status === "failed" ? <Fact icon={<CircleAlertIcon />} label="Why it failed" value={row.failureReason} /> : null}
          <PersonFact label="Asked by" id={row.userId} name={row.ownerName} email={row.ownerEmail} />
          <Fact icon={<ShapesIcon />} label="Type" value={kindOf(row)} />
          <Fact icon={<CpuIcon />} label="Made with" value={madeWith(row)} />
          <DateFact value={row.createdAt} />
        </FlowflyRecord>
      )}
      empty="No AI generations yet."
    />
  )
}
