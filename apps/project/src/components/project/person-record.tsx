import * as React from "react"
import { Link, useRouter } from "@tanstack/react-router"
import { ArrowRightLeftIcon, BriefcaseIcon, ClockIcon, KeyRoundIcon, MailIcon, PlaneIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { HandOverView } from "@/components/project/hand-over"
import { WeekLines } from "@/components/project/my-week-card"
import { SavedField } from "@/components/project/settings-rows"
import { DueDate, PersonAvatar, StatusBadge } from "@/components/project/task-bits"
import { TimeOffSection } from "@/components/project/time-off-card"
import { DropdownView } from "@/components/shared/dropdown-view"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyBoxRow, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type ActionView, RecordFooter } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { loadTeammatePage, saveMemberTitle, type Teammate } from "@/lib/api/project/team-running"
import type { TeamMemberRow } from "@/lib/api/project/teams"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { dayLabel, dayRangeLabel } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS, runsTheTeam, type TeamRole } from "@/lib/project/rules"
import { useTeamId } from "@/lib/project/team-scope"
import { cn } from "@/lib/utils"

type Person = {
  member: TeamMemberRow
  /** The team, to hand their tasks on to. Left out where that isn't offered. */
  members?: TeamMemberRow[]
  myRole: TeamRole
  myUserId: string
}

const nameOf = ({ member, myUserId }: Person) => `${member.name}${member.userId === myUserId ? " (you)" : ""}`
/** The site admin hands everything on, and never their own. */
const canHandOver = ({ member, members, myRole, myUserId }: Person) =>
  Boolean(members) && runsTheTeam(myRole) && member.userId !== myUserId

/**
 * A teammate in the Team dashboard's right panel, opened from their name in
 * Members (Shell look, part 52): one Details block with up to three tabs (Tyler,
 * 1 Jan 2027: "Consolidate them into as one blocks with 3 tabs that make
 * sense"). General has the job title and email, Open tasks what they have open
 * in projects I can see, and the third is their time off. To a teammate it
 * shows only what the app shows elsewhere (Tyler, 13 Oct 2026). The site admin
 * has Private as the third tab, changes their job title, adds and removes time
 * off in a block of its own below, and hands all their tasks on from the footer.
 */
export function PersonSidePanel(person: Person) {
  const { member, members } = person
  return (
    <RecordFrame
      avatar={<PersonAvatar name={member.name} avatarUrl={member.avatarUrl} />}
      title={nameOf(person)}
      hideLabel="Hide the person"
      body={<PersonBody {...person} />}
      footer={
        canHandOver(person) ? (
          <RecordFooter
            kind="project-person"
            defaults={["hand_over"]}
            label="More for this person"
            actions={[
              {
                tick: "hand_over",
                label: "Hand over all their tasks",
                short: "Hand over",
                icon: ArrowRightLeftIcon,
                view: (view) => <HandOverView from={member} members={members!} {...view} />,
              },
            ]}
          />
        ) : undefined
      }
    />
  )
}

/** The same person in a dropdown, where there may be no right panel: Team settings' Members tab and a name in a chat. */
export function PersonView({ back, onLeave, onClose, ...person }: Person & ActionView) {
  const [handingOver, setHandingOver] = React.useState(false)
  if (handingOver) {
    return (
      <HandOverView from={person.member} members={person.members!} back onLeave={() => setHandingOver(false)} onClose={onClose} />
    )
  }
  return (
    <DropdownView
      back={back}
      title={nameOf(person)}
      onLeave={onLeave}
      footer={
        canHandOver(person) ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setHandingOver(true)}>
            <ArrowRightLeftIcon className="size-4" />
            Hand over all their tasks
          </Button>
        ) : undefined
      }
    >
      <PersonBody {...person} />
    </DropdownView>
  )
}

type Loaded = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; page: Teammate }

function PersonBody({ member, myRole }: Person) {
  const canRun = runsTheTeam(myRole)
  const teamId = useTeamId()
  const [loaded, setLoaded] = React.useState<Loaded>({ state: "loading" })
  const [tries, setTries] = React.useState(0)

  React.useEffect(() => {
    let live = true
    loadTeammatePage(member.userId, teamId).then(
      (page) => live && setLoaded({ state: "ready", page }),
      (error: unknown) => live && setLoaded({ state: "error", message: getProjectErrorMessage(error) })
    )
    return () => {
      live = false
    }
  }, [member.userId, tries, teamId])

  const retry = () => {
    setLoaded({ state: "loading" })
    setTries((count) => count + 1)
  }
  const tasks = loaded.state === "ready" ? loaded.page.openTasks : []

  // Facts are tabs of Details. Time off is a tab for a teammate, who only reads the dates. For the site
  // admin it is a block of its own below, since they add and remove it there.
  const timeOff =
    loaded.state !== "ready" ? null : loaded.page.timeOff.length === 0 ? (
      <p className="text-sm text-muted-foreground">No time off coming up.</p>
    ) : (
      <ul className="grid gap-1 text-sm">
        {loaded.page.timeOff.map((entry) => (
          <li key={entry.id}>{dayRangeLabel(entry.firstDay, entry.lastDay)}</li>
        ))}
      </ul>
    )

  return (
    <>
      <RecordDetails
        storageId="project-person-details"
        tabs={[
          {
            key: "general",
            name: "General",
            lines: (
              <PropertyRows>
                <JobTitleLine member={member} canEdit={canRun} />
                <PropertyFact icon={<MailIcon />} label="Email" value={member.email} />
                {member.invited ? <PropertyFact icon={<KeyRoundIcon />} label="Password" value="Not set yet" /> : null}
              </PropertyRows>
            ),
          },
          {
            key: "tasks",
            name: "Open tasks",
            count: loaded.state === "ready" ? tasks.length : undefined,
            lines:
              loaded.state === "loading" ? (
                <LoadingRow label="Loading their tasks…" />
              ) : loaded.state === "error" ? (
                <ErrorRow message={loaded.message} onRetry={retry} />
              ) : tasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing open in the projects you can see.</p>
              ) : (
                <ul className="-mx-2 grid grid-cols-[minmax(0,1fr)] gap-0.5">
                  {tasks.map((task) => (
                    <li key={task.id}>
                      <Link
                        to="/projects/$projectId"
                        params={{ projectId: task.projectId }}
                        search={{ task: task.id }}
                        className={cn("flex min-w-0 items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted", focusRingInset)}
                      >
                        <span className="grid min-w-0 flex-1">
                          <span className="truncate font-medium">{task.title}</span>
                          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="truncate">{task.projectName}</span>
                            <span aria-hidden>·</span>
                            <DueDate dueDate={task.dueDate} dueAt={task.dueAt} status={task.status} className="shrink-0" />
                          </span>
                        </span>
                        <StatusBadge status={task.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              ),
          },
          canRun
            ? loaded.state === "ready" && loaded.page.private
              ? { key: "private", name: "Private", lines: <PrivateThings things={loaded.page.private} /> }
              : null
            : { key: "time-off", name: "Time off", lines: timeOff },
        ]}
      />
      {canRun ? (
        <PanelCard icon={<PlaneIcon />} storageId="project-person-time-off" title="Time off">
          <TimeOffSection userId={member.userId} idPrefix="member-time-off" />
        </PanelCard>
      ) : null}
    </>
  )
}

/**
 * What only the person and the site admin see (Tyler, 16 Oct 2026: "Tyler
 * sees private things too"): their check-in record, this week's check-ins and
 * the notes they left at check-out.
 */
function PrivateThings({ things }: { things: NonNullable<Teammate["private"]> }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 text-sm">
      <PropertyRows>
        <PropertyLong icon={<ClockIcon />} label="On time" tip="Only they and you see this.">
          {things.record.of
            ? `${things.record.onTime} of the last ${things.record.of} work ${things.record.of === 1 ? "day" : "days"}`
            : "No work days saved yet"}
        </PropertyLong>
      </PropertyRows>
      <WeekLines week={things.week} />
      <div className="grid gap-1">
        <span className="text-muted-foreground">Notes left at check-out</span>
        {things.notesLeft.length ? (
          <ul className="grid gap-1">
            {things.notesLeft.map((entry) => (
              <li key={entry.day} className="break-words">
                <span className="text-muted-foreground">{dayLabel(entry.day)}: </span>
                {entry.note}
              </li>
            ))}
          </ul>
        ) : (
          <span>None yet</span>
        )}
      </div>
    </div>
  )
}

/** Their job title, beside their name everywhere. The site admin changes it. */
function JobTitleLine({ member, canEdit }: { member: TeamMemberRow; canEdit: boolean }) {
  const teamId = useTeamId()
  const router = useRouter()
  const look = {
    icon: <BriefcaseIcon />,
    label: "Job title",
    value: member.title ?? "None",
    tone: member.title ? undefined : ("empty" as const),
  }
  if (!canEdit) return <PropertyFact {...look} />
  return (
    <PropertyBoxRow {...look}>
      <SavedField
        id="member-title"
        label="Job title"
        saved={member.title ?? ""}
        maxLength={LIMITS.memberTitle}
        placeholder="Copywriter, Designer…"
        onSave={async (title) => {
          await saveMemberTitle({ userId: member.userId, title: title || null }, teamId)
          await router.invalidate()
        }}
      />
    </PropertyBoxRow>
  )
}
