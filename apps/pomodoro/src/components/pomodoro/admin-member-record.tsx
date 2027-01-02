import * as React from "react"
import { Link, useNavigate, useRouterState } from "@tanstack/react-router"
import {
  ArrowUpRightIcon,
  AtSignIcon,
  CalendarCheckIcon,
  CalendarIcon,
  CheckIcon,
  CreditCardIcon,
  EyeIcon,
  EyeOffIcon,
  FlameIcon,
  FlagIcon,
  ListChecksIcon,
  NotebookPenIcon,
  ShieldAlertIcon,
  TextIcon,
  TimerIcon,
  Trash2Icon,
  TrophyIcon,
  TriangleAlertIcon,
  UserIcon,
  UserMinusIcon,
  UsersIcon,
} from "lucide-react"

import { OpeningRecord, RecordFrame } from "@/components/crm/record-frame"
import { useIsMadeUp } from "@/components/pomodoro/admin-member-name"
import { useFlowflyTab } from "@/components/pomodoro/flowfly/flowfly-context"
import { Fact, RecordRows } from "@/components/pomodoro/flowfly/flowfly-record"
import { DeleteFocusView, FixStreakView, MemberNotes, MemberVoice, type NoteDrafts } from "@/components/pomodoro/flowfly/member-forms"
import { suspendAction, warnAction } from "@/components/pomodoro/flowfly/safety-actions"
import { ActionQuestion } from "@/components/shared/action-question"
import { DashboardCardHeader } from "@/components/shared/dashboard-card-header"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import { MoreTabs } from "@/components/shared/three-panel/more-tabs"
import { Button } from "@/components/ui/button"
import { setPomodoroBoardHidden } from "@/lib/api/pomodoro/admin-leaderboard"
import {
  getMemberWindowErrorMessage,
  hidePomodoroProfiles,
  loadPomodoroMemberWindow,
  removePomodoroFollowsBy,
  type MemberWindow,
} from "@/lib/api/pomodoro/admin-members"
import { getAdminProfileErrorMessage, savePomodoroAdminProfile } from "@/lib/api/pomodoro/admin-profiles"
import { liftPomodoroSafety } from "@/lib/api/pomodoro/admin-safety"
import { initialsFor } from "@/lib/crm/inbox-time"
import { formatLongDay, formatShortDay } from "@/lib/format/calendar-day"
import { formatDate, formatDateTime } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { SESSION_MODE_LABELS, SESSION_STATUS_LABELS } from "@/lib/pomodoro/admin-lists"
import { flowflyLink, type FlowflySearch, type FlowflyTab } from "@/lib/pomodoro/flowfly-search"
import { formatFocusTime } from "@/lib/pomodoro/focus-time"
import { formatBytes } from "@/lib/pomodoro/media-limits"
import {
  BIO_MAX_LENGTH,
  HANDLE_MAX_LENGTH,
  HANDLE_RESERVED_MESSAGE,
  HANDLE_SHAPE_MESSAGE,
  isHandleAvailableShape,
  isHandleShape,
  normalizeHandle,
} from "@/lib/pomodoro/public-profile"
import { showErrorToast } from "@/lib/toast/error-toast"

const countLine = (count: number, one: string, many: string) => `${count.toLocaleString()} ${plural(count, one, many)}`

/**
 * One member on the Flowfly dashboard's right panel (Tyler's picks of
 * 13 Nov 2026: "Member on the right", "One record per person"). A name clicked
 * on any list opens them here (`?member=<userId>`), and the list keeps its
 * place. Four cards: Details, Activity and Safety, each with tabs, then Admin
 * notes. Warn and Suspend are buttons in the footer, and its ⋮ has the rest.
 *
 * It reads its own person by id, so it is the same wherever it opens. See
 * `workspace/docs/admin-members.md`.
 */
export function AdminMemberRecord({ userId }: { userId: string }) {
  const navigate = useNavigate()
  const { loaded, onChanged } = useFlowflyTab()
  const madeUp = useIsMadeUp(userId)
  const { data, error, retry } = useLoad(() => loadPomodoroMemberWindow(userId), getMemberWindowErrorMessage, { keys: [userId, loaded] })
  const [draft, setDraft] = React.useState("")
  const [editing, setEditing] = React.useState<NoteDrafts["editing"]>(null)
  const [run, busy] = useAsyncAction(getMemberWindowErrorMessage)

  if (!data)
    return (
      <OpeningRecord title="Member" icon={<UserIcon aria-hidden />} noun="member" error={error} onRetry={retry} gone={false} onGone={() => {}} />
    )

  const { person, totals, followingCount } = data
  const running = data.suspensions.find((row) => row.running)
  /** A question whose work then reads the person and the list again. */
  const ask = (question: {
    tick: string
    label: string
    short?: string
    icon: RecordAction["icon"]
    title: string
    description: string
    destructive?: boolean
    work: () => Promise<unknown>
  }): RecordAction => ({
    tick: question.tick,
    label: question.label,
    short: question.short,
    icon: question.icon,
    destructive: question.destructive,
    view: (dropdown) => (
      <ActionQuestion
        {...dropdown}
        title={question.title}
        description={question.description}
        confirmLabel={question.label}
        destructive={question.destructive}
        describeError={getMemberWindowErrorMessage}
        work={async () => {
          await question.work()
          await onChanged()
        }}
      />
    ),
  })

  const actions: RecordAction[] = [
    warnAction(person, onChanged),
    suspendAction(person, onChanged),
    {
      tick: "streak",
      label: "Fix a streak day",
      short: "Streak",
      icon: FlameIcon,
      view: (dropdown) => <FixStreakView {...dropdown} data={data} refresh={onChanged} />,
    },
    ...(person.handle
      ? [
          person.profileHidden
            ? {
                tick: "profile",
                label: "Show profile again",
                short: "Profile",
                icon: EyeIcon,
                busy,
                act: () =>
                  void run(async () => {
                    await liftPomodoroSafety("hidden", [person.id])
                    await onChanged()
                  }),
              }
            : ask({
                tick: "profile",
                label: "Hide profile",
                short: "Profile",
                icon: EyeOffIcon,
                title: `Hide ${person.name}'s public page?`,
                description: "Their page answers like an unknown address, and they are told in the bell. Show it again any time from here or from Bans.",
                work: () => hidePomodoroProfiles([person.id]),
              }),
          person.leaderboardHidden
            ? ask({
                tick: "board",
                label: "Put back on the leaderboard",
                short: "Leaderboard",
                icon: TrophyIcon,
                title: `Put ${person.name} back on the leaderboard?`,
                description: "They show on the global board again if their own setting is on, and on their groups' boards. Nobody is told.",
                work: () => setPomodoroBoardHidden([person.id], false),
              })
            : ask({
                tick: "board",
                label: "Take off the leaderboard",
                short: "Leaderboard",
                icon: TrophyIcon,
                title: `Take ${person.name} off the leaderboard?`,
                description:
                  "They stop showing on the global board and on every focus group's board until an admin puts them back. Their profile, their figures and their own setting stay as they are. They see \"You're not shown on the leaderboard\" in their Settings, and nobody else is told.",
                work: () => setPomodoroBoardHidden([person.id], true),
              }),
        ]
      : []),
    {
      tick: "users",
      label: "Open in Users",
      short: "Users",
      icon: ArrowUpRightIcon,
      act: () => void navigate({ to: "/admin/dashboard", search: { tab: "users", open: person.id } as never }),
    },
    ...(followingCount
      ? [
          ask({
            tick: "follows",
            label: "Remove all their follows",
            short: "Follows",
            icon: UserMinusIcon,
            destructive: true,
            title: `Remove every follow ${person.name} made?`,
            description: `They stop following ${countLine(followingCount, "person", "people")}. Nobody is told, the same as an unfollow. This can't be undone.`,
            work: () => removePomodoroFollowsBy(person.id),
          }),
        ]
      : []),
    ...(totals.focusSessions || totals.focusSeconds
      ? [
          {
            tick: "delete",
            label: "Delete focus data",
            short: "Delete",
            icon: Trash2Icon,
            destructive: true,
            view: (dropdown) => <DeleteFocusView {...dropdown} data={data} refresh={onChanged} />,
          } satisfies RecordAction,
        ]
      : []),
  ]

  return (
    <RecordFrame
      avatar={initialsFor(person.name, person.email)}
      title={person.name}
      line={[madeUp ? "Made up" : null, person.handle ? `@${person.handle}` : null, person.email].filter(Boolean).join(" · ")}
      status={{
        label: running ? "Suspended" : person.paused ? "Paused" : totals.lastFocusedOn ? `Last focused ${formatLongDay(totals.lastFocusedOn)}` : "Never focused",
        dot: STATUS_DOT[running || person.paused ? "waiting" : totals.lastFocusedOn ? "live" : "quiet"],
      }}
      hideLabel="Hide the member"
      body={
        <>
          {running ? (
            <RecordNotice>
              {`Suspended from rooms ${running.endsAt ? `until ${formatDateTime(running.endsAt)}` : "until an admin ends it"}: ${running.reason}`}
            </RecordNotice>
          ) : null}
          {person.paused ? <RecordNotice>This made-up member is paused.</RecordNotice> : null}
          <DetailsCard data={data} madeUp={madeUp} refresh={onChanged} />
          <ActivityCard data={data} />
          <SafetyCard data={data} />
          <PanelCard storageId="pomodoro-member-notes" icon={<NotebookPenIcon />} title="Admin notes">
            <MemberNotes userId={person.id} notes={data.notes} drafts={{ draft, setDraft, editing, setEditing }} refresh={onChanged} />
          </PanelCard>
        </>
      }
      footer={<RecordFooter kind="flowfly-member" defaults={["warn", "suspend"]} label="More for this member" actions={actions} />}
    />
  )
}

// ---------------------------------------------------------------------------
// The cards
// ---------------------------------------------------------------------------

/**
 * Which tab each card was on, for each visit to a member. A row opened from a
 * card is a new visit, so Back comes to the same tab, and a member opened
 * afresh starts on the first ("Always the first tab", Tyler, 14 Nov 2026).
 */
const tabsOfVisit = new Map<string, string>()

function useCardTab(card: string, first: string) {
  const visit = useRouterState({
    select: ({ location: { state } }) => `${state.__TSR_key ?? state.key ?? ""}`,
  })
  const [tab, setTab] = React.useState(() => tabsOfVisit.get(`${visit}:${card}`) ?? first)
  React.useEffect(() => {
    if (visit) tabsOfVisit.set(`${visit}:${card}`, tab)
  }, [visit, card, tab])
  return [tab, setTab] as const
}

/**
 * A card's tabs, under its heading and across its full width (Tyler's pick "4
 * cards with tabs", 14 Nov 2026). Ones that don't fit are in the ⋮ after them.
 */
function CardTabs({
  name,
  value,
  onPick,
  tabs,
}: {
  name: string
  value: string
  onPick: (value: string) => void
  tabs: { key: string; label: string; count?: number }[]
}) {
  return (
    // The negative top margin takes back the tile's top padding (Settings →
    // Styling → Panel cards), so the tabs start at the tile's edge with no gap
    // above them (Tyler, 14 Nov 2026: "there is a gap here").
    <DashboardCardHeader className="-mx-4 -mt-[var(--shell-panel-card-tile-top,0px)] min-w-0">
      <MoreTabs
        id={`member-${name.toLowerCase()}-tabs`}
        menuLabel={`More for ${name.toLowerCase()}`}
        value={value}
        tabs={tabs}
        shown={tabs.length}
        onPick={onPick}
      />
    </DashboardCardHeader>
  )
}

/** A tab's count, left off at 0 so an empty tab reads as a plain word. */
const tabCount = (count: number) => count || undefined

/** From a card to its full list, narrowed to this person. It names the list it opens. */
function ShowAll({ tab, search, label }: { tab: FlowflyTab; search: Partial<FlowflySearch>; label: string }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="-mx-2 max-w-[calc(100%+1rem)] justify-self-start" asChild>
      <Link to="/admin/flowfly" search={flowflyLink(tab, search)}>
        <span className="truncate">{label}</span>
      </Link>
    </Button>
  )
}

function Body({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-2">{children}</div>
}
const Quiet = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>

function DetailsCard({ data, madeUp, refresh }: { data: MemberWindow; madeUp: boolean; refresh: () => Promise<unknown> }) {
  const { person, totals } = data
  const [picked, setPicked] = useCardTab("profile", "account")
  const tab = picked === "voice" && !madeUp ? "account" : picked
  const [run, busy] = useAsyncAction(getAdminProfileErrorMessage)
  const handle = person.handle

  /** The owner is told which fields changed, never which admin changed them. False puts the old words back. */
  const save = (patch: Partial<{ handle: string; publicDisplayName: string; bio: string }>) => {
    const next = {
      handle: normalizeHandle(patch.handle ?? handle ?? ""),
      publicDisplayName: (patch.publicDisplayName ?? person.publicDisplayName ?? "").trim() || null,
      bio: (patch.bio ?? person.bio ?? "").trim() || null,
    }
    if (!isHandleAvailableShape(next.handle)) {
      showErrorToast(isHandleShape(next.handle) ? HANDLE_RESERVED_MESSAGE : HANDLE_SHAPE_MESSAGE)
      return false
    }
    void run(async () => {
      try {
        await savePomodoroAdminProfile({ userId: person.id, ...next })
      } finally {
        await refresh()
      }
    })
  }

  return (
    <RecordDetails storageId="pomodoro-member-profile">
      <CardTabs
        name="Details"
        value={tab}
        onPick={setPicked}
        tabs={[
          { key: "account", label: "Account" },
          { key: "focus", label: "Focus" },
          ...(madeUp ? [{ key: "voice", label: "Voice" }] : []),
        ]}
      />
      {tab === "account" ? (
        <Body>
          <PropertyRows>
            {handle ? (
              <>
                <PropertyTextRow
                  icon={<AtSignIcon />}
                  label="Handle"
                  tip={`Old links to /u/${handle} stop working once it changes.`}
                  shown={`@${handle}`}
                  value={handle}
                  maxLength={HANDLE_MAX_LENGTH}
                  busy={busy}
                  onCommit={(next) => save({ handle: next })}
                />
                <PropertyTextRow
                  icon={<UserIcon />}
                  label="Display name"
                  placeholder="Empty shows their handle"
                  value={person.publicDisplayName ?? ""}
                  maxLength={50}
                  busy={busy}
                  onCommit={(next) => save({ publicDisplayName: next })}
                />
                <PropertyTextRow
                  icon={<TextIcon />}
                  label="Bio"
                  value={person.bio ?? ""}
                  multiline
                  maxLength={BIO_MAX_LENGTH}
                  counted
                  busy={busy}
                  onCommit={(next) => save({ bio: next })}
                />
              </>
            ) : (
              <Fact icon={<AtSignIcon />} label="Handle" value={null} />
            )}
            <Fact
              icon={person.profileHidden || !person.profilePublic ? <EyeOffIcon /> : <EyeIcon />}
              label="Public page"
              value={person.profileHidden ? "Hidden by an admin" : handle && person.profilePublic ? "On" : handle ? "Off" : null}
            />
            <Fact
              icon={<TrophyIcon />}
              label="Leaderboard"
              value={person.leaderboardHidden ? "Taken off by an admin" : person.leaderboardOptIn ? "On" : "Off"}
            />
            <Fact icon={<CreditCardIcon />} label="Plan" value={person.planName} />
            <Fact icon={<UsersIcon />} label="Follows" value={countLine(data.followingCount, "person", "people")} />
            <Fact icon={<CalendarIcon />} label="Joined" value={formatDateTime(person.joinedAt)} />
          </PropertyRows>
          <div className="grid grid-cols-[minmax(0,1fr)]">
            <ShowAll tab="badges" search={{ user: person.id }} label="Show their badges" />
            <ShowAll tab="groups" search={{ user: person.id }} label="Show their groups" />
            <ShowAll tab="projects" search={{ user: person.id }} label="Show their projects" />
            <ShowAll tab="tags" search={{ user: person.id }} label="Show their tags" />
            <ShowAll tab="repeats" search={{ user: person.id }} label="Show their repeating tasks" />
            <ShowAll tab="follows" search={{ user: person.id }} label="Show who they follow" />
          </div>
        </Body>
      ) : null}
      {tab === "focus" ? (
        <PropertyRows>
          <Fact icon={<TimerIcon />} label="Focus time" value={formatFocusTime(totals.focusSeconds)} />
          <Fact icon={<ListChecksIcon />} label="Focus sessions" value={totals.focusSessions.toLocaleString()} />
          <Fact icon={<CheckIcon />} label="Tasks done" value={totals.tasksCompleted.toLocaleString()} />
          <Fact icon={<CalendarCheckIcon />} label="Last focused" value={totals.lastFocusedOn ? formatLongDay(totals.lastFocusedOn) : null} />
          <Fact
            icon={<FlameIcon />}
            label="Streak"
            value={`${countLine(totals.currentStreak, "day", "days")} now, best ${totals.bestStreak.toLocaleString()}`}
          />
          {data.fixes.length ? (
            <Fact icon={<CalendarIcon />} label="Days put back" value={data.fixes.map((fix) => formatShortDay(fix.localDate)).join(", ")} />
          ) : null}
        </PropertyRows>
      ) : null}
      {/* Kept drawn under the other tabs, so a half-typed voice survives a look at Account. */}
      {madeUp ? (
        <div className={tab === "voice" ? "contents" : "hidden"}>
          <MemberVoice userId={person.id} />
        </div>
      ) : null}
    </RecordDetails>
  )
}

function ActivityCard({ data }: { data: MemberWindow }) {
  const { person, openTasks, hosted, joined, uploads } = data
  const [tab, setTab] = useCardTab("activity", "sessions")
  const roomRows = [
    ...hosted.rows.map((row) => ({ ...row, how: "Hosted" })),
    ...joined.rows.map((row) => ({ ...row, how: "Joined" })),
  ]
  return (
    <PanelCard storageId="pomodoro-member-activity" icon={<TimerIcon />} title="Activity">
      <CardTabs
        name="Activity"
        value={tab}
        onPick={setTab}
        tabs={[
          { key: "sessions", label: "Sessions" },
          { key: "tasks", label: "Tasks", count: tabCount(openTasks.total) },
          { key: "rooms", label: "Rooms" },
          { key: "uploads", label: "Uploads", count: tabCount(uploads.total) },
        ]}
      />
      {tab === "sessions" ? (
        <Body>
          {data.recentSessions.length ? <Quiet>The last 10, newest first.</Quiet> : null}
          <RecordRows
            empty="No sessions yet."
            rows={data.recentSessions.map((row) => ({
              id: row.id,
              main: [SESSION_MODE_LABELS[row.mode] ?? row.mode, formatFocusTime(row.accumulatedSeconds), row.roomName].filter(Boolean).join(" · "),
              meta: `${SESSION_STATUS_LABELS[row.status] ?? row.status} · ${formatDateTime(row.createdAt)}`,
              tab: "sessions",
              search: { user: person.id },
            }))}
          />
          <ShowAll tab="sessions" search={{ user: person.id }} label="Show all sessions" />
        </Body>
      ) : null}
      {tab === "tasks" ? (
        <Body>
          {openTasks.total ? (
            <Quiet>
              {countLine(openTasks.total, "open task", "open tasks")}
              {openTasks.total > openTasks.rows.length ? `, the first ${openTasks.rows.length} shown` : ""}.
            </Quiet>
          ) : null}
          <RecordRows
            empty="No open tasks."
            rows={openTasks.rows.map((row) => ({
              id: row.id,
              main: row.title,
              meta: formatLongDay(row.plannedDate),
              tab: "tasks",
              search: { user: person.id },
            }))}
          />
          <ShowAll tab="tasks" search={{ user: person.id }} label="Show all tasks" />
        </Body>
      ) : null}
      {tab === "rooms" ? (
        <Body>
          <Quiet>{`${hosted.total.toLocaleString()} hosted, ${joined.total.toLocaleString()} joined.`}</Quiet>
          <RecordRows
            empty="No rooms yet."
            rows={roomRows.map((row) => ({
              id: row.id,
              main: row.name,
              meta: `${row.how} · ${formatDate(row.at)}`,
              tab: "rooms",
              search: { phase: "all" },
            }))}
          />
          {/* Every room, not only the open ones Rooms starts on. */}
          <ShowAll tab="rooms" search={{ q: person.email, phase: "all" }} label="Show rooms they host" />
        </Body>
      ) : null}
      {tab === "uploads" ? (
        <Body>
          {uploads.total ? <Quiet>{`${countLine(uploads.total, "file", "files")}, ${formatBytes(uploads.bytes)} in all.`}</Quiet> : null}
          <RecordRows
            empty="No uploads yet."
            rows={uploads.rows.map((row) => ({
              id: row.mediaId,
              main: row.name,
              meta: `${row.purpose === "sound" ? "Sound" : "Background"} · ${formatBytes(row.bytes)} · ${formatDate(row.createdAt)}`,
              tab: "uploads",
              search: { user: person.id },
            }))}
          />
          <ShowAll tab="uploads" search={{ user: person.id }} label="Show all uploads" />
        </Body>
      ) : null}
    </PanelCard>
  )
}

function SafetyCard({ data }: { data: MemberWindow }) {
  const { person, reports } = data
  const [tab, setTab] = useCardTab("safety", "warnings")
  const rows = [
    ...data.warnings.map((row) => ({
      id: row.id,
      at: new Date(row.createdAt).getTime(),
      main: row.message,
      meta: `Warning · ${formatDateTime(row.createdAt)}`,
    })),
    ...data.suspensions.map((row) => ({
      id: row.id,
      at: new Date(row.createdAt).getTime(),
      main: row.reason,
      meta: `Suspension · ${formatDateTime(row.createdAt)} · ${
        row.running ? (row.endsAt ? `until ${formatDate(row.endsAt)}` : "until an admin ends it") : row.liftedAt ? "ended by an admin" : "ended"
      }`,
      // Bans holds the ones still running.
      ...(row.running ? { tab: "bans" as const, search: { tab: "suspensions" } } : {}),
    })),
  ].sort((left, right) => right.at - left.at)
  return (
    <PanelCard storageId="pomodoro-member-safety" icon={<ShieldAlertIcon />} title="Safety">
      <CardTabs
        name="Safety"
        value={tab}
        onPick={setTab}
        tabs={[
          { key: "warnings", label: "Warnings", count: tabCount(rows.length) },
          { key: "reports", label: "Reports", count: tabCount(reports.aboutWaiting) },
        ]}
      />
      {tab === "warnings" ? (
        <Body>
          <RecordRows empty="No warnings or suspensions yet." rows={rows} />
          <ShowAll tab="bans" search={{ tab: "suspensions", q: person.email }} label="Show their suspensions" />
        </Body>
      ) : null}
      {tab === "reports" ? (
        <Body>
          <PropertyRows>
            <Fact
              icon={<FlagIcon />}
              label="About them"
              value={`${reports.about.toLocaleString()}${reports.aboutWaiting ? `, ${reports.aboutWaiting.toLocaleString()} to decide` : ""}`}
            />
            <Fact
              icon={<TriangleAlertIcon />}
              label="Sent by them"
              value={`${reports.by.toLocaleString()}${reports.byDismissed ? `, ${reports.byDismissed.toLocaleString()} dismissed` : ""}`}
            />
          </PropertyRows>
          {/* Every report, not only the undecided ones Reports starts on. */}
          <ShowAll tab="reports" search={{ person: person.id, status: "all" }} label="Show all reports" />
        </Body>
      ) : null}
    </PanelCard>
  )
}
