import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { ProjectColorSelect } from "@/components/project/project-form-fields"
import { PersonAvatar } from "@/components/project/task-bits"
import { FormButtons, FormSection } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { changeMeeting, makeMeeting, type Meeting } from "@/lib/api/project/meetings"
import type { TeamMemberRow } from "@/lib/api/project/teams"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { dateFromKey, keyFromDate } from "@/lib/project/dates"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { MEETING_REPEAT_LABEL, endAfter, minutesBetween } from "@/lib/project/meetings"
import { LIMITS, MEETING_REPEATS, type MeetingRepeat, type ProjectColor } from "@/lib/project/rules"
import { useTeamId } from "@/lib/project/team-scope"

type Draft = {
  title: string
  color: ProjectColor
  day: string | null
  startTime: string
  endTime: string
  repeat: MeetingRepeat | "none"
  videoUrl: string
  peopleIds: string[]
}

type Field = "title" | "day" | "endTime" | "videoUrl"

const BOX: Record<Field, string> = { title: "meeting-title", day: "meeting-day", endTime: "meeting-end", videoUrl: "meeting-video" }

function draftOf(meeting: Meeting | null, fresh: { day: string; color: ProjectColor; myUserId: string }): Draft {
  if (meeting) {
    return {
      title: meeting.title,
      color: meeting.color,
      day: meeting.day,
      startTime: meeting.startTime,
      endTime: meeting.endTime,
      repeat: meeting.repeatEvery ?? "none",
      videoUrl: meeting.videoUrl ?? "",
      peopleIds: meeting.people.map((person) => person.id),
    }
  }
  return {
    title: "",
    color: fresh.color,
    day: fresh.day,
    startTime: "10:00",
    endTime: "10:30",
    repeat: "none",
    videoUrl: "",
    peopleIds: [fresh.myUserId],
  }
}

/** What is wrong with the draft, field by field, in the order the form lists them. */
function problemsOf(draft: Draft): [Field, string][] {
  const problems: [Field, string][] = []
  if (!draft.title.trim()) problems.push(["title", "Give the meeting a name."])
  if (!draft.day) problems.push(["day", "Pick the meeting's day."])
  if (draft.endTime <= draft.startTime) problems.push(["endTime", "The meeting has to end after it starts."])
  const link = draft.videoUrl.trim()
  if (link && !/^https:\/\/\S+$/i.test(link)) {
    problems.push(["videoUrl", "The video link must start with https://."])
  }
  return problems
}

/** What a meeting's form needs to know of the team. */
export type MeetingFormTeam = {
  /** The day a new meeting starts on: the one chosen on the calendar. */
  day: string
  /** A new meeting's colour: the first the team isn't using yet. */
  color: ProjectColor
  members: TeamMemberRow[]
  myUserId: string
  teamZone: string
}

/**
 * New meeting, and the same form to change one, in a dropdown wider than the
 * others because it asks for more. Times are typed in the meeting's own zone,
 * the team's for a new one, and the form says which.
 */
export function MeetingForm({
  meeting,
  day,
  color,
  members,
  myUserId,
  teamZone,
  back,
  onLeave,
  onClose,
}: MeetingFormTeam &
  ActionView & {
    /** Null for a new meeting. */
    meeting: Meeting | null
  }) {
  const teamId = useTeamId()
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const [initial] = React.useState(() => draftOf(meeting, { day, color, myUserId }))
  const [draft, setDraft] = React.useState(initial)
  // Kept apart from the end time, so an end held back at 23:59 gets its length again when the start moves earlier.
  const [minutes, setMinutes] = React.useState(() => minutesBetween(draft.startTime, draft.endTime))
  // Said under each box once it was sent, and gone as soon as that box is right.
  const [sent, setSent] = React.useState(false)
  const wrong = new Map(sent ? problemsOf(draft) : [])
  const zone = (meeting?.timeZone ?? teamZone).replaceAll("_", " ")
  const zoneIsTeams = !meeting || meeting.timeZone === teamZone

  const change = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }))

  /** The end follows the start and keeps the meeting's length. A start half typed moves nothing. */
  function moveStart(startTime: string) {
    change(startTime && minutes > 0 ? { startTime, endTime: endAfter(startTime, minutes) } : { startTime })
  }

  function moveEnd(endTime: string) {
    change({ endTime })
    if (draft.startTime && endTime) setMinutes(minutesBetween(draft.startTime, endTime))
  }

  async function save() {
    const [first] = problemsOf(draft)
    if (first) {
      setSent(true)
      document.getElementById(BOX[first[0]])?.focus()
      return
    }
    const input = {
      title: draft.title.trim(),
      color: draft.color,
      day: draft.day as string,
      startTime: draft.startTime,
      endTime: draft.endTime,
      repeatEvery: draft.repeat === "none" ? null : draft.repeat,
      videoUrl: draft.videoUrl.trim(),
      peopleIds: draft.peopleIds,
    }
    const ok = await run(() => (meeting ? changeMeeting({ meetingId: meeting.id, meeting: input }, teamId) : makeMeeting(input, teamId)))
    if (!ok) return
    await router.invalidate()
    onClose()
  }

  const marks = (field: Field) => ({
    id: BOX[field],
    "aria-invalid": wrong.has(field),
    "aria-describedby": wrong.has(field) ? `${BOX[field]}-wrong` : undefined,
  })
  const problem = (field: Field) =>
    wrong.has(field) ? (
      <p id={`${BOX[field]}-wrong`} role="alert" className="text-sm text-destructive">
        {wrong.get(field)}
      </p>
    ) : null

  return (
    <DropdownView
      back={back}
      title={meeting ? "Change meeting" : "New meeting"}
      tip="Everyone on the team sees it on the Team dashboard. People you add hear about it in the bell."
      dirty={JSON.stringify(draft) !== JSON.stringify(initial)}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void save()}
      footer={<FormButtons submitLabel={meeting ? "Save changes" : "Create meeting"} busy={busy} onCancel={onLeave} />}
    >
      <div className="grid gap-3">
        <FormSection title="Meeting">
          <div className="grid gap-2">
            <Label htmlFor={BOX.title}>Name</Label>
            <Input
              {...marks("title")}
              value={draft.title}
              maxLength={LIMITS.meetingTitle}
              placeholder="Weekly planning"
              autoFocus
              onChange={(event) => change({ title: event.target.value })}
            />
            {problem("title")}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="meeting-color">Colour</Label>
            <ProjectColorSelect id="meeting-color" value={draft.color} onChange={(next) => change({ color: next })} />
          </div>
        </FormSection>
        <FormSection
          title="When"
          tip={`Times are in ${zone}${zoneIsTeams ? ", the team's time zone" : ", where the meeting was set"}. Anyone in another zone sees them in their own time.`}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor={BOX.day}>Day</Label>
              <DatePicker
                id={BOX.day}
                value={dateFromKey(draft.day)}
                onChange={(date) => change({ day: keyFromDate(date) })}
                placeholder="Pick a day"
                aria-invalid={wrong.has("day")}
              />
              {problem("day")}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="meeting-repeat">Repeats</Label>
              <Select value={draft.repeat} onValueChange={(next) => change({ repeat: next as Draft["repeat"] })}>
                <SelectTrigger id="meeting-repeat" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["none", ...MEETING_REPEATS] as const).map((repeat) => (
                    <SelectItem key={repeat} value={repeat}>
                      {MEETING_REPEAT_LABEL[repeat]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="meeting-start">Starts</Label>
              <Input id="meeting-start" type="time" value={draft.startTime} onChange={(event) => moveStart(event.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={BOX.endTime}>Ends</Label>
              <Input {...marks("endTime")} type="time" value={draft.endTime} onChange={(event) => moveEnd(event.target.value)} />
            </div>
          </div>
          {problem("endTime")}
          <p className="text-sm text-muted-foreground">Times are in {zone}.</p>
        </FormSection>
        <FormSection title={`People · ${draft.peopleIds.length}`}>
          <ul className="grid gap-2">
            {members.map((member) => {
              const boxId = `meeting-person-${member.userId}`
              return (
                <li key={member.userId} className="flex items-center gap-3">
                  <Checkbox
                    id={boxId}
                    checked={draft.peopleIds.includes(member.userId)}
                    onCheckedChange={(on) =>
                      setDraft((current) => ({
                        ...current,
                        peopleIds:
                          on === true
                            ? [...current.peopleIds, member.userId]
                            : current.peopleIds.filter((id) => id !== member.userId),
                      }))
                    }
                  />
                  <Label htmlFor={boxId} className="flex min-w-0 flex-1 items-center gap-3 font-normal">
                    <span aria-hidden className="contents">
                      <PersonAvatar name={member.name} avatarUrl={member.avatarUrl} />
                    </span>
                    <span className="truncate">
                      {member.name}
                      {member.userId === myUserId ? " (you)" : ""}
                    </span>
                  </Label>
                </li>
              )
            })}
          </ul>
        </FormSection>
        <FormSection title="Video link">
          <div className="grid gap-2">
            <Label htmlFor={BOX.videoUrl}>Link to join</Label>
            <Input
              {...marks("videoUrl")}
              type="url"
              inputMode="url"
              value={draft.videoUrl}
              maxLength={LIMITS.videoUrl}
              placeholder="https://meet.google.com/abc-defg-hij"
              onChange={(event) => change({ videoUrl: event.target.value })}
            />
            {problem("videoUrl")}
          </div>
        </FormSection>
      </div>
    </DropdownView>
  )
}
