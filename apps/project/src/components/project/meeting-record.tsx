import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import {
  CalendarIcon,
  CalendarPlusIcon,
  CheckIcon,
  ClockIcon,
  ExternalLinkIcon,
  GlobeIcon,
  ListTodoIcon,
  Loader2Icon,
  NotebookPenIcon,
  RepeatIcon,
  SettingsIcon,
  Trash2Icon,
  VideoIcon,
  XIcon,
} from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { WrittenPageBody } from "@/components/pages/written-page-body"
import { MeetingForm, type MeetingFormTeam } from "@/components/project/meeting-form"
import { NewTaskWithProjectPicker } from "@/components/project/new-task-header"
import { PersonAvatar } from "@/components/project/task-bits"
import { TaskNotesField } from "@/components/project/task-notes"
import { WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  answerTheMeeting,
  linkNoteLineToTask,
  loadNotesOfMeeting,
  removeMeeting,
  saveNotesOfMeeting,
  type Meeting,
  type MeetingNotes,
  type MeetingOccurrence,
} from "@/lib/api/project/meetings"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { localNow, shortDayLabel } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { calendarFileName, meetingCalendarFile } from "@/lib/project/meeting-calendar-file"
import { lineKey, noteLines, type NoteLine } from "@/lib/project/meeting-notes"
import { repeatWords, timeRangeLabel } from "@/lib/project/meetings"
import type { NoteNode } from "@/lib/project/note-blocks"
import { readPlainNotes } from "@/lib/project/notes"
import { PROJECT_COLOR_DOT, type MeetingAnswer } from "@/lib/project/rules"
import { useTeamId } from "@/lib/project/team-scope"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/**
 * One date of a meeting, in the Team dashboard's right panel (Shell look,
 * part 51): when it is in Details, then who's coming and that date's notes,
 * whose lines can become tasks. Join, Going and Not going are in the footer.
 * Everyone on the team opens it. Only the people who may change the meeting
 * write its notes. See `workspace/docs/meetings.md`.
 */
export function MeetingSidePanel({
  meeting,
  occurrence,
  viewerZone,
  team,
  onDeleted,
}: {
  meeting: Meeting
  occurrence: MeetingOccurrence
  viewerZone: string
  team: MeetingFormTeam
  /** The meeting is gone, so the panel goes back to the task. */
  onDeleted: () => void
}) {
  const teamId = useTeamId()
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const [deleting, setDeleting] = React.useState(false)
  // The notes belong to the date in the meeting's own calendar, which can be
  // a day away from the viewer's.
  const ownDay = localNow(new Date(occurrence.startsAt), meeting.timeZone).day
  const otherZone = viewerZone !== meeting.timeZone
  const time = timeRangeLabel(occurrence.startsAt, occurrence.endsAt, viewerZone)
  const me = meeting.people.find((person) => person.id === team.myUserId)

  const answer = (next: MeetingAnswer) => async () => {
    if (me?.answer === next) return
    if (await run(() => answerTheMeeting({ meetingId: meeting.id, answer: next }, teamId))) await router.invalidate()
  }

  const actions: RecordAction[] = [
    ...(meeting.videoUrl
      ? [
          {
            tick: "join",
            label: "Join",
            icon: ExternalLinkIcon,
            primary: true,
            href: meeting.videoUrl,
          },
        ]
      : []),
    ...(me
      ? [
          { tick: "going", label: "Going", icon: CheckIcon, busy, act: () => void answer("going")() },
          { tick: "not_going", label: "Not going", icon: XIcon, busy, act: () => void answer("not_going")() },
        ]
      : []),
    { tick: "calendar", label: "Add to my calendar", short: "Calendar", icon: CalendarPlusIcon, act: () => downloadCalendarFile(meeting) },
    ...(meeting.canEdit
      ? [
          {
            tick: "change",
            label: "Change meeting",
            short: "Change",
            icon: SettingsIcon,
            width: WIDE_DROPDOWN,
            view: (view) => <MeetingForm meeting={meeting} {...team} {...view} />,
          } satisfies RecordAction,
          { tick: "delete", label: "Delete", icon: Trash2Icon, destructive: true, act: () => setDeleting(true) },
        ]
      : []),
  ]

  return (
    <>
      <RecordFrame
        avatar={<span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", PROJECT_COLOR_DOT[meeting.color])} />}
        title={meeting.title}
        hideLabel="Hide the meeting"
        body={
          <>
            <RecordDetails
              storageId="project-meeting-details"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  lines: (
                    <PropertyRows>
                      <PropertyFact icon={<CalendarIcon />} label="Day" value={shortDayLabel(occurrence.day)} />
                      <PropertyFact icon={<ClockIcon />} label="Time" value={otherZone ? `${time}, your time` : time} />
                      <PropertyFact
                        icon={<RepeatIcon />}
                        label="Repeats"
                        value={repeatWords(meeting.day, meeting.repeatEvery) ?? "Never"}
                        tone={meeting.repeatEvery ? undefined : "empty"}
                        tip={meeting.repeatEvery ? "An answer counts for every time the meeting repeats." : undefined}
                      />
                      <PropertyFact icon={<GlobeIcon />} label="Time zone" value={meeting.timeZone.replaceAll("_", " ")} />
                      <PropertyFact
                        icon={<VideoIcon />}
                        label="Video"
                        value={meeting.videoUrl ? (meeting.service ?? "Video link") : "None"}
                        tone={meeting.videoUrl ? undefined : "empty"}
                      />
                    </PropertyRows>
                  ),
                },
                { key: "people", name: "Who's coming", count: meeting.people.filter((person) => person.answer === "going").length || undefined, lines: <WhosComing meeting={meeting} myUserId={team.myUserId} /> },
              ]}
            />
            <NotesCard key={ownDay} meeting={meeting} day={ownDay} dayLabel={shortDayLabel(occurrence.day)} />
          </>
        }
        footer={<RecordFooter kind="project-meeting" defaults={["join", "going", "not_going"]} label="More for this meeting" actions={actions} />}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete "${meeting.title}"?`}
        description={meeting.repeatEvery ? "Every repeat goes with it, past and future. This can't be undone." : "This can't be undone."}
        confirmLabel="Delete meeting"
        destructive
        loading={busy}
        onConfirm={async () => {
          if (!(await run(() => removeMeeting(meeting.id, teamId)))) return
          setDeleting(false)
          onDeleted()
          await router.invalidate()
        }}
      />
    </>
  )
}

/** Downloads the meeting as a calendar file, made here in the browser. */
function downloadCalendarFile(meeting: Meeting) {
  const file = new Blob([meetingCalendarFile(meeting)], { type: "text/calendar;charset=utf-8" })
  const address = URL.createObjectURL(file)
  const link = document.createElement("a")
  link.href = address
  link.download = calendarFileName(meeting.title)
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(address)
}

const ANSWER_WORDS: Record<MeetingAnswer, string> = { going: "Going", not_going: "Not going" }

/** Who is invited and what each answered: the second tab of Details (Tyler, 1 Jan 2027: one block with tabs). */
function WhosComing({ meeting, myUserId }: { meeting: Meeting; myUserId: string }) {
  return meeting.people.length ? (
    <ul className="grid gap-2">
      {meeting.people.map((person) => (
        <li key={person.id} className="flex items-center gap-3 text-sm">
          <PersonAvatar name={person.name} avatarUrl={person.avatarUrl} />
          {/* The answer goes under the name, which a narrow panel cut to one letter beside it. */}
          <span className="grid min-w-0 flex-1">
            <span className="truncate">
              {person.name}
              {person.id === myUserId ? " (you)" : ""}
            </span>
            <span className={cn("truncate text-xs", person.answer === "going" ? "text-foreground" : "text-muted-foreground")}>
              {person.answer ? ANSWER_WORDS[person.answer] : "No answer yet"}
            </span>
          </span>
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-muted-foreground">
      Nobody is invited yet.
      {meeting.canEdit ? " Add people with Change meeting." : ""}
    </p>
  )
}

type NotesState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; notes: MeetingNotes }

function NotesCard({
  meeting,
  day,
  dayLabel,
}: {
  meeting: Meeting
  /** The date in the meeting's own calendar. */
  day: string
  /** The same date as the viewer names it. */
  dayLabel: string
}) {
  const teamId = useTeamId()
  const [state, setState] = React.useState<NotesState>({ kind: "loading" })
  const [tries, setTries] = React.useState(0)

  React.useEffect(() => {
    let live = true
    loadNotesOfMeeting({ meetingId: meeting.id, day }, teamId).then(
      (notes) => live && setState({ kind: "ready", notes }),
      (error: unknown) => live && setState({ kind: "error", message: getProjectErrorMessage(error) })
    )
    return () => {
      live = false
    }
  }, [meeting.id, day, tries, teamId])

  async function save(notes: NoteNode) {
    try {
      await saveNotesOfMeeting({ meetingId: meeting.id, day, notes }, teamId)
    } catch (error) {
      showErrorToast(getProjectErrorMessage(error))
      return false
    }
    // Read back, for who changed them and the lines as saved. They are saved
    // either way, so a failed read only tries again.
    try {
      setState({ kind: "ready", notes: await loadNotesOfMeeting({ meetingId: meeting.id, day }, teamId) })
    } catch {
      setTries((n) => n + 1)
    }
    return true
  }

  /** The task made from a line, linked there, so the line shows it and never offers it twice. */
  async function link(line: NoteLine, taskId: string) {
    try {
      await linkNoteLineToTask({ meetingId: meeting.id, day, path: line.path, text: line.text, taskId }, teamId)
    } catch (error) {
      showErrorToast(getProjectErrorMessage(error))
    }
    setTries((n) => n + 1)
  }

  return (
    <PanelCard
      icon={<NotebookPenIcon />}
      storageId="project-meeting-notes"
      title="Notes"
      meta={state.kind === "ready" && state.notes.updatedAt ? `${dayLabel}, changed by ${state.notes.updatedBy ?? "a former member"}` : dayLabel}
      tip={meeting.repeatEvery ? "Each date the meeting falls on keeps its own notes. Each line can become a task." : "Each line can become a task."}
    >
      {state.kind === "loading" ? (
        <LoadingRow label="Loading the notes…" />
      ) : state.kind === "error" ? (
        <ErrorRow
          message={state.message}
          onRetry={() => {
            setState({ kind: "loading" })
            setTries((n) => n + 1)
          }}
        />
      ) : (
        <TaskNotesField
          notes={state.notes.notes}
          readOnly={!state.notes.canEdit}
          onSave={save}
          label={dayLabel}
          labelId="meeting-notes-label"
          hideLabel
          links={state.notes.links}
          placeholder="What was said and decided. Each line can become a task once you click Done."
          reading={(body) => (
            <NoteLinesView
              body={body}
              lines={storedLines(state.notes.notes)}
              teamId={teamId}
              onMade={state.notes.canEdit ? (line, taskId) => void link(line, taskId) : undefined}
            />
          )}
        />
      )}
    </PanelCard>
  )
}

/**
 * The lines as saved, before links to tasks this reader can't open lose their
 * link for drawing, so a line already made into a task never offers Make a
 * task again.
 */
function storedLines(stored: string) {
  const notes = readPlainNotes(stored)
  return notes.kind === "doc" ? noteLines(notes.body) : []
}

/** The notes drawn line by line, each line with Make a task for those who write them. */
function NoteLinesView({
  body,
  lines,
  teamId,
  onMade,
}: {
  body: WrittenPageNode
  lines: NoteLine[]
  teamId: string | undefined
  /** Told of the task made from a line. Left out, lines offer none. */
  onMade?: (line: NoteLine, taskId: string) => void
}) {
  const byPlace = new Map(lines.map((line) => [lineKey(line.path), line]))
  const row = (key: string, nodes: WrittenPageNode[], path: number[]) => (
    <LineRow
      key={key}
      nodes={nodes}
      line={byPlace.get(lineKey(path))}
      teamId={teamId}
      onMade={onMade}
    />
  )

  return (
    <div className="grid gap-2">
      {(body.content ?? []).map((block, i) => {
        if (block.type === "paragraph" || block.type === "heading") return row(`${i}`, [block], [i])
        if (block.type === "bulletList" || block.type === "orderedList") {
          const List = block.type === "bulletList" ? "ul" : "ol"
          return (
            <List
              key={i}
              className={cn(
                "grid gap-1 pl-5 text-sm",
                block.type === "bulletList" ? "[&>li]:list-disc" : "[&>li]:list-decimal"
              )}
            >
              {(block.content ?? []).map((item, j) => (
                <li key={j}>{row(`${i}.${j}`, item.content ?? [], [i, j, 0])}</li>
              ))}
            </List>
          )
        }
        if (block.type === "blockquote") {
          return (
            <blockquote key={i} className="grid gap-2 border-l-2 pl-4 text-muted-foreground">
              {(block.content ?? []).map((child, k) => row(`${i}.${k}`, [child], [i, k]))}
            </blockquote>
          )
        }
        return <WrittenPageBody key={i} body={{ type: "doc", content: [block] }} />
      })}
    </div>
  )
}

function LineRow({
  nodes,
  line,
  teamId,
  onMade,
}: {
  nodes: WrittenPageNode[]
  line: NoteLine | undefined
  teamId: string | undefined
  onMade?: (line: NoteLine, taskId: string) => void
}) {
  return (
    <div className="group flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <WrittenPageBody body={{ type: "doc", content: nodes }} />
      </div>
      {line?.taskId ? (
        <span className="flex h-7 shrink-0 items-center gap-1 text-xs text-muted-foreground">
          <ListTodoIcon className="size-3.5" aria-hidden />
          Task made
        </span>
      ) : onMade && line?.text ? (
        // The meeting stays open, and the line says so once its task is made.
        <NewTaskWithProjectPicker align="end" teamId={teamId} start={{ title: line.text }} onCreated={(taskId) => onMade(line, taskId)}>
          {(loading) => (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loading}
              className="shrink-0 aria-expanded:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
              aria-label={`Make a task from "${line.text}"`}
            >
              {loading ? <Loader2Icon className="size-4 animate-spin" /> : <ListTodoIcon className="size-4" />}
              Make a task
            </Button>
          )}
        </NewTaskWithProjectPicker>
      ) : null}
    </div>
  )
}
