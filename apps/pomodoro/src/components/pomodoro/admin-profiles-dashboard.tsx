import { EyeIcon, EyeOffIcon, IdCardIcon } from "lucide-react"

import { AdminMemberRecord } from "@/components/pomodoro/admin-member-record"
import { deletesOf, FlowflyList, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DayOf } from "@/components/pomodoro/flowfly/flowfly-record"
import { StatusLabel } from "@/components/shared/status-label"
import { getMemberWindowErrorMessage, hidePomodoroProfiles } from "@/lib/api/pomodoro/admin-members"
import type { AdminProfileRow } from "@/lib/api/pomodoro/admin-profiles"
import { liftPomodoroSafety } from "@/lib/api/pomodoro/admin-safety"
import { plural } from "@/lib/format/plural"
import type { ProfileSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { formatFocusTime } from "@/lib/pomodoro/focus-time"

type Row = AdminProfileRow & { id: string }
const withId = (row: AdminProfileRow): Row => ({ ...row, id: row.userId })

/**
 * Members → Profiles: every public profile with a handle (admin task 06,
 * part 2), with each person's all-time focus time (Tyler, 13 Nov 2026: "we
 * dont need the focus and leaderboard tab ... instead on profile table, add a
 * focus time col instead"). A row opens the same member record their name opens
 * anywhere. See `workspace/docs/admin-members.md`.
 */
export function AdminProfilesDashboard({ data }: { data: FlowflyDataOf<"profiles"> }) {
  const state = useFlowflyList<Row>({
    noun: { one: "profile", many: "profiles" },
    rows: data.list.rows.map(withId),
    nameOf: (row) => row.name,
    read: async (id) => {
      const row = await loadFlowflyRow("profiles", id)
      return row && withId(row)
    },
    describeError: getMemberWindowErrorMessage,
  })
  const { list, work } = state
  const hides = deletesOf(state, {
    tick: "hide",
    run: async (ids) => {
      const { changed, skipped } = await hidePomodoroProfiles(ids)
      return { deleted: changed, skipped }
    },
    label: "Hide profile",
    icon: EyeOffIcon,
    ask: (names, count) => (count === 1 ? `Hide ${names}'s profile?` : `Hide ${names}?`),
    kept: "it is hidden already",
    describe: (_rows, count) =>
      count === 1
        ? "Their page answers as if it did not exist, and they are told in the bell. Show it again any time, here or under Bans."
        : "Their pages answer as if they did not exist, and each person is told in the bell. Show them again any time, here or under Bans.",
  })
  const show = async (ids: string[]) => {
    const { changed, skipped } = await liftPomodoroSafety("hidden", ids)
    return { done: changed, same: skipped, kept: [] }
  }
  const actionsOf = (row: Row) => [
    row.hiddenAt
      ? { tick: "show", label: "Show profile again", icon: EyeIcon, act: () => work.act(row.id, () => show([row.id])) }
      : hides.one(row),
  ]
  const hidden = state.rowsOf(list.ticked).filter((row) => row.hiddenAt)
  const showing = list.ticked.filter((id) => !hidden.some((row) => row.id === id))

  return (
    <FlowflyList<Row, ProfileSortColumn>
      state={state}
      title="Member"
      icon={IdCardIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search profiles by name, email or handle"
      filters={[
        {
          key: "visibility",
          label: "Public page",
          options: [
            { value: "public", label: "Public" },
            { value: "private", label: "Off" },
            { value: "hidden", label: "Hidden" },
          ],
        },
      ]}
      words={["name", "handle", "page", "board"]}
      main={{
        key: "name",
        label: "Member",
        cell: (row) => ({
          avatar: { name: row.name, email: row.email },
          name: row.name,
          line: row.publicDisplayName ? `Shown as ${row.publicDisplayName}` : row.email,
        }),
      }}
      columns={[
        {
          key: "handle",
          label: "Handle",
          className: "hidden md:hidden @2xl:table-cell",
          cell: (row) => <span className="block max-w-48 truncate">@{row.handle}</span>,
        },
        { key: "focus", label: "Focus time", cell: (row) => formatFocusTime(row.focusSeconds) },
        {
          key: "page",
          label: "Public page",
          className: "hidden md:hidden @3xl:table-cell",
          cell: (row) => (
            <StatusLabel tone={row.hiddenAt ? "wrong" : row.profilePublic ? "live" : "quiet"}>
              {row.hiddenAt ? "Hidden" : row.profilePublic ? "Public" : "Off"}
            </StatusLabel>
          ),
        },
        {
          key: "board",
          label: "Leaderboard",
          className: "hidden md:hidden @4xl:table-cell",
          cell: (row) => (
            <StatusLabel tone={row.leaderboardHiddenAt ? "wrong" : row.leaderboardOptIn ? "live" : "quiet"}>
              {row.leaderboardHiddenAt ? "Taken off" : row.leaderboardOptIn ? "On" : "Off"}
            </StatusLabel>
          ),
        },
        {
          key: "followers",
          label: "Followers",
          className: "hidden md:hidden @5xl:table-cell",
          cell: (row) => row.followers.toLocaleString(),
        },
        { key: "updated", label: "Changed", className: "hidden md:hidden @6xl:table-cell", cell: (row) => <DayOf value={row.updatedAt} /> },
      ]}
      actions={actionsOf}
      bulk={{
        actions: [
          ...(hidden.length
            ? [
                {
                  tick: "show",
                  label: `Show ${hidden.length.toLocaleString()} ${plural(hidden.length, "profile", "profiles")} again`,
                  icon: EyeIcon,
                  act: () => list.change(() => show(hidden.map((row) => row.id))),
                },
              ]
            : []),
          ...(showing.length ? [hides.ticked(showing)] : []),
        ],
      }}
      record={(row) => <AdminMemberRecord key={`${row.id}-${work.version}`} userId={row.id} />}
      empty="No profiles yet."
    />
  )
}
