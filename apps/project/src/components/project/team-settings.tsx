import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import {
  CalendarDaysIcon,
  CalendarOffIcon,
  ClockIcon,
  GlobeIcon,
  Link2Icon,
  ListChecksIcon,
  MessageSquareTextIcon,
  PlusIcon,
  Trash2Icon,
  TypeIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"

import { JoinLinkSettings } from "@/components/project/join-link-settings"
import { SavedField, SettingsBoxRow, SettingsRows, wrongTime } from "@/components/project/settings-rows"
import { TeamMembersView } from "@/components/project/team-members"
import { ZoneChoices } from "@/components/project/time-zone-select"
import { useCoverEverywhere } from "@/components/project/use-cover-everywhere"
import { MenuBand, MenuRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { CoverViewRow } from "@/components/shared/notes/page-rows"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { addTeamHoliday, removeTeamHoliday, type Holiday } from "@/lib/api/project/team-running"
import { saveTeamCover, updateProjectTeam, type TeamDashboard, type TeamSummary } from "@/lib/api/project/teams"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { keyFromDate } from "@/lib/project/dates"
import { dayLabel } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { CHECKIN_NOTE_FIELDS, DEFAULT_CHECKIN_QUESTIONS, LIMITS, WEEK_DAYS, type CheckinNoteField } from "@/lib/project/rules"
import { useTeamId } from "@/lib/project/team-scope"
import { useZoneRows } from "@/lib/project/zone-rows"

type TeamPatch = Parameters<typeof updateProjectTeam>[0]
type Save = (patch: TeamPatch) => Promise<boolean>

const QUESTION_KEY = {
  yesterday: "questionYesterday",
  today: "questionToday",
  blocker: "questionBlocker",
} as const satisfies Record<CheckinNoteField, keyof TeamPatch>

/**
 * Everything about a team, as flat rows and toggles: the Settings tab of the
 * ⋮ in the Team dashboard's left panel, and the dropdown a row of the Teams
 * table opens (Shell look, parts 5 and 11). Only the site admin reaches
 * either. Until 1 Jan 2027 Check-ins and Joining were tabs of their own. See
 * `workspace/docs/settings-menus.md`.
 */
export function TeamSettingsList({ data }: { data: TeamDashboard }) {
  const { team } = data
  const teamId = useTeamId()
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const again = async (work: () => Promise<unknown>) => {
    const ok = await run(work)
    if (ok) await router.invalidate()
    return ok
  }
  const save: Save = (patch) => again(() => updateProjectTeam(patch, teamId))
  const zones = useZoneRows(team.timeZone)
  const everywhere = useCoverEverywhere()

  return (
    <>
      <div className="p-1.5">
        <SettingsBoxRow icon={<TypeIcon />} label="Name" value={team.name}>
          <SavedField
            id="team-name"
            label="Team name"
            saved={team.name}
            maxLength={LIMITS.teamName}
            wrong={(name) => (name ? null : "The team name can't be empty.")}
            onSave={(name) => save({ name })}
          />
        </SettingsBoxRow>
        {/* The page's cover, as every page in the shell's design has it (8 Nov 2026). */}
        <CoverViewRow
          cover={{
            url: team.photoUrl,
            images: team.coverImages,
            busy,
            set: ({ url, images }) => void again(() => saveTeamCover({ photoUrl: url ?? "", coverImages: images }, teamId)),
          }}
          everywhere={everywhere}
        />
        <SettingsBoxRow list icon={<GlobeIcon />} label="Time zone" value={team.timeZone.replaceAll("_", " ")}>
          {(close) => (
            <div className="w-72 max-w-full">
              <ZoneChoices
                rows={zones}
                value={team.timeZone}
                onPick={(timeZone) => {
                  close()
                  if (timeZone !== team.timeZone) void save({ timeZone })
                }}
              />
            </div>
          )}
        </SettingsBoxRow>
        <SettingsBoxRow icon={<ClockIcon />} label="Check-in time" value={team.checkinTime}>
          <SavedField
            id="team-checkin"
            label="Daily check-in time"
            type="time"
            saved={team.checkinTime}
            wrong={wrongTime}
            onSave={(checkinTime) => save({ checkinTime })}
          />
        </SettingsBoxRow>
        <SettingsBoxRow icon={<CalendarDaysIcon />} label="Work days" value={workDaysWords(team.workDays)}>
          <WorkDays team={team} save={save} />
        </SettingsBoxRow>
      </div>
      <MenuBand
        storageId="project-team-checkin-names"
        icon={<MessageSquareTextIcon />}
        title="Check-in box names"
        tip="The words over the three boxes everyone fills in at their morning check-in. The last one still marks someone Blocked."
      >
        {/* Each row is named after the check-in box it renames, with the team's own word on the
            right (Tyler, 7 Nov 2026, of "Box 1": "wht are these for?"). */}
        {CHECKIN_NOTE_FIELDS.map((field) => (
          <SettingsBoxRow
            key={field}
            icon={<TypeIcon />}
            label={DEFAULT_CHECKIN_QUESTIONS[field]}
            empty={!team.questions[field]}
            value={team.questions[field] ?? "Not renamed"}
          >
            <SavedField
              id={`team-question-${field}`}
              label={`Name for "${DEFAULT_CHECKIN_QUESTIONS[field]}"`}
              saved={team.questions[field] ?? ""}
              maxLength={LIMITS.checkinQuestion}
              placeholder={DEFAULT_CHECKIN_QUESTIONS[field]}
              onSave={(words) => save({ [QUESTION_KEY[field]]: words || null })}
            />
          </SettingsBoxRow>
        ))}
      </MenuBand>
      <MenuBand
        storageId="project-team-holidays"
        icon={<CalendarOffIcon />}
        title="Holidays"
        tip="On a holiday nobody is reminded to check in or shows as missing."
      >
        <Holidays holidays={data.holidays} busy={busy} again={again} />
      </MenuBand>
      <MenuBand
        storageId="project-team-starter-tasks"
        icon={<ListChecksIcon />}
        title="Starter tasks"
        tip="Each person who joins gets these as their own Just me tasks."
      >
        <StarterTasks titles={team.starterTasks} save={save} />
      </MenuBand>
      {data.joinLink ? (
        <MenuBand form storageId="project-team-join-link" icon={<Link2Icon />} title="Join link">
          <JoinLinkSettings state={data.joinLink} />
        </MenuBand>
      ) : null}
    </>
  )
}

/** The same settings from a row of the Teams table, with the team's people a row of their own. */
export function TeamSettingsView({ data }: { data: TeamDashboard }) {
  return (
    <SettingsRows title={`${data.team.name} settings`}>
      <TeamSettingsList data={data} />
      <div className="border-t p-1.5">
        <MenuViewRow
          id="members"
          icon={<UsersIcon />}
          label="Members"
          value={data.members.length}
          view={(leave) => <TeamMembersView data={data} onLeave={leave} />}
        />
      </div>
    </SettingsRows>
  )
}

/** "Mon to Fri" for a run of days, otherwise each day: "Mon, Wed, Fri". */
function workDaysWords(days: number[]) {
  const picked = WEEK_DAYS.filter(({ day }) => days.includes(day))
  const first = WEEK_DAYS.findIndex(({ day }) => day === picked[0]?.day)
  const inARun = picked.length > 2 && picked.every((item, index) => WEEK_DAYS[first + index]?.day === item.day)
  if (inARun) return `${picked[0].short} to ${picked[picked.length - 1].short}`
  return picked.map(({ short }) => short).join(", ") || "None"
}

/** The days the team works, each a tick that saves at once; at least one stays. */
function WorkDays({ team, save }: { team: TeamSummary; save: Save }) {
  const [refused, setRefused] = React.useState(false)
  function toggle(day: number, on: boolean) {
    const next = on ? [...team.workDays, day] : team.workDays.filter((d) => d !== day)
    setRefused(next.length === 0)
    if (next.length) void save({ workDays: next })
  }
  return (
    <fieldset className="grid gap-2" aria-describedby={refused ? "team-days-wrong" : undefined}>
      <legend className="mb-2 text-sm font-medium">Work days</legend>
      {WEEK_DAYS.map(({ day, short }) => (
        <div key={day} className="flex items-center gap-2">
          <Checkbox
            id={`team-day-${day}`}
            checked={team.workDays.includes(day)}
            aria-invalid={refused || undefined}
            onCheckedChange={(checked) => toggle(day, checked === true)}
          />
          <Label htmlFor={`team-day-${day}`} className="font-normal">
            {short}
          </Label>
        </div>
      ))}
      {refused ? (
        <p id="team-days-wrong" role="alert" className="text-sm text-destructive">
          Keep at least one work day.
        </p>
      ) : null}
    </fieldset>
  )
}

/** One thing in a toggle's list, with what takes it away at its end. */
function ListLine({ icon, label, onRemove, busy, children }: { icon: React.ReactNode; label: string; onRemove: () => void; busy?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center gap-2 rounded-md pl-1.5 text-sm hover:bg-accent">
      {children}
      <Button type="button" variant="ghost" size="icon-sm" aria-label={label} disabled={busy} onClick={onRemove}>
        {icon}
      </Button>
    </div>
  )
}

/** The form a toggle's last row turns into. Escape closes it only, not the menu round it. */
function AddForm({ wrong, onSubmit, onCancel, children }: { wrong: string | null; onSubmit: () => void; onCancel: () => void; children: React.ReactNode }) {
  return (
    <form
      data-own-escape=""
      noValidate
      className="grid gap-2 p-1.5"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel()
      }}
    >
      {children}
      {wrong ? (
        <p role="alert" className="text-sm text-destructive">
          {wrong}
        </p>
      ) : null}
    </form>
  )
}

/** Each holiday with its day, its name and a bin; the last row adds one. */
function Holidays({
  holidays,
  busy,
  again,
}: {
  holidays: Holiday[]
  busy: boolean
  again: (work: () => Promise<unknown>) => Promise<boolean>
}) {
  const teamId = useTeamId()
  const [adding, setAdding] = React.useState(false)
  const [day, setDay] = React.useState<Date | undefined>()
  const [name, setName] = React.useState("")
  const [wrong, setWrong] = React.useState<"day" | "name" | null>(null)

  async function add() {
    const dayKey = keyFromDate(day)
    if (!dayKey) return setWrong("day")
    if (!name.trim()) return setWrong("name")
    if (!(await again(() => addTeamHoliday({ day: dayKey, name: name.trim() }, teamId)))) return
    setDay(undefined)
    setName("")
    setAdding(false)
  }

  return (
    <>
      {holidays.map((holiday) => (
        <ListLine
          key={holiday.id}
          icon={<Trash2Icon className="size-4" />}
          label={`Remove ${holiday.name}`}
          busy={busy}
          onRemove={() => void again(() => removeTeamHoliday(holiday.id, teamId))}
        >
          <span className="shrink-0 text-muted-foreground">{dayLabel(holiday.day)}</span>
          <span className="min-w-0 flex-1 truncate text-right">{holiday.name}</span>
        </ListLine>
      ))}
      {adding ? (
        <AddForm
          wrong={wrong === "day" ? "Pick the holiday's day." : wrong === "name" ? "Give the holiday a name." : null}
          onSubmit={() => void add()}
          onCancel={() => setAdding(false)}
        >
          <DatePicker
            value={day}
            placeholder="Pick a day"
            aria-invalid={wrong === "day"}
            onChange={(next) => {
              setDay(next)
              setWrong(null)
            }}
          />
          <div className="flex items-center gap-2">
            <Input
              aria-label="Holiday name"
              aria-invalid={wrong === "name" || undefined}
              placeholder="Christmas Day"
              value={name}
              maxLength={LIMITS.holidayName}
              autoFocus
              className="h-8 min-w-0 flex-1"
              onChange={(event) => {
                setName(event.target.value)
                setWrong(null)
              }}
            />
            <Button type="submit" size="sm" disabled={busy}>
              Add
            </Button>
          </div>
        </AddForm>
      ) : (
        <MenuRow icon={<PlusIcon />} label="Add holiday" onClick={() => setAdding(true)} />
      )}
    </>
  )
}

/** Up to 10 titles each new member gets as "Just me" tasks. */
function StarterTasks({ titles, save }: { titles: string[]; save: Save }) {
  const [adding, setAdding] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [missing, setMissing] = React.useState(false)
  const full = titles.length >= LIMITS.starterTasks

  async function add() {
    const next = title.trim()
    if (!next) return setMissing(true)
    // A refused save keeps what was typed.
    if (await save({ starterTasks: [...titles, next] })) {
      setTitle("")
      setAdding(false)
    }
  }

  return (
    <>
      {titles.map((starter, index) => (
        <ListLine
          key={`${index}-${starter}`}
          icon={<XIcon className="size-4" />}
          label={`Remove the starter task "${starter}"`}
          onRemove={() => void save({ starterTasks: titles.filter((_, i) => i !== index) })}
        >
          <span className="min-w-0 flex-1 py-1 break-words">{starter}</span>
        </ListLine>
      ))}
      {full ? (
        <p className="p-1.5 text-sm text-muted-foreground">That's {LIMITS.starterTasks}, the most a team can have.</p>
      ) : adding ? (
        <AddForm wrong={missing ? "Type the task's title first." : null} onSubmit={() => void add()} onCancel={() => setAdding(false)}>
          <div className="flex items-center gap-2">
            <Input
              aria-label="New starter task"
              aria-invalid={missing || undefined}
              placeholder="Read the team handbook"
              value={title}
              maxLength={LIMITS.taskTitle}
              autoFocus
              className="h-8 min-w-0 flex-1"
              onChange={(event) => {
                setTitle(event.target.value)
                setMissing(false)
              }}
            />
            <Button type="submit" size="sm">
              Add
            </Button>
          </div>
        </AddForm>
      ) : (
        <MenuRow icon={<PlusIcon />} label="Add starter task" onClick={() => setAdding(true)} />
      )}
    </>
  )
}
