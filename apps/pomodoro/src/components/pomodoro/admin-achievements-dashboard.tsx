import { AwardIcon, InfoIcon, UndoIcon } from "lucide-react"

import { deletesOf, FlowflyList, onlyPerson, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DateFact, DayOf, Fact, FlowflyRecord, PersonFact } from "@/components/pomodoro/flowfly/flowfly-record"
import { getPomodoroAdminErrorMessage } from "@/lib/api/pomodoro/admin"
import { revokePomodoroAchievements, type AdminAchievementRow } from "@/lib/api/pomodoro/admin-achievements"
import { ACHIEVEMENTS, findAchievement } from "@/lib/pomodoro/achievements"
import type { AchievementSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"

const badgeName = (row: AdminAchievementRow) => findAchievement(row.badgeId)?.name ?? row.badgeId

/**
 * Members → Badges: who earned which badge (admin task 06, part 10). A badge
 * taken back leaves the member's badges and pinned badges and is never awarded
 * again. The member is not told. See `workspace/docs/achievements.md`.
 */
export function AdminAchievementsDashboard({ data }: { data: FlowflyDataOf<"badges"> }) {
  const state = useFlowflyList<AdminAchievementRow>({
    noun: { one: "badge", many: "badges" },
    rows: data.list.rows,
    nameOf: (row) => `${row.name}'s ${badgeName(row)} badge`,
    read: (id) => loadFlowflyRow("badges", id),
    describeError: getPomodoroAdminErrorMessage,
  })
  const { search } = state
  const takes = deletesOf(state, {
    tick: "revoke",
    run: async (ids) => {
      const { changed, skipped } = await revokePomodoroAchievements(ids)
      return { deleted: changed, skipped }
    },
    label: "Take badge back",
    icon: UndoIcon,
    ask: (names) => `Take back ${names}?`,
    kept: "it was taken back already",
    describe: (_rows, count) =>
      count === 1
        ? "It leaves their badges and their public page, and comes off their pinned badges. They will not earn it again, even when they reach it a second time. Nobody is told. This can't be undone."
        : "They leave each person's badges and public page, and come off their pinned badges. Nobody earns one of these again, even when they reach it a second time. Nobody is told. This can't be undone.",
  })
  const actionsOf = (row: AdminAchievementRow) => [takes.one(row)]

  return (
    <FlowflyList<AdminAchievementRow, AchievementSortColumn>
      state={state}
      title="Badge"
      icon={AwardIcon}
      total={data.list.total}
      pageSize={data.pageSize}
      searchLabel="Search badges by name or email"
      filters={[{ key: "badge", label: "Badge", options: ACHIEVEMENTS.map((badge) => ({ value: badge.id, label: badge.name })) }]}
      narrowed={onlyPerson(search.user, state.rows[0]?.name)}
      words={["person", "badge"]}
      main={{ key: "person", label: "Member", cell: (row) => ({ avatar: { name: row.name, email: row.email }, name: row.name }) }}
      columns={[
        { key: "badge", label: "Badge", cell: badgeName },
        { key: "earned", label: "Earned", className: "hidden md:hidden @lg:table-cell", cell: (row) => <DayOf value={row.earnedAt} /> },
      ]}
      actions={actionsOf}
      bulk={{ actions: [takes.ticked()] }}
      record={(row) => (
        <FlowflyRecord
          key={row.id}
          kind="badge"
          noun="badge"
          avatar={<AwardIcon aria-hidden />}
          title={badgeName(row)}
          line={row.name}
          defaults={["revoke"]}
          actions={actionsOf(row)}
        >
          <PersonFact label="Member" id={row.userId} name={row.name} email={row.email} />
          <Fact icon={<InfoIcon />} label="Earned for" value={findAchievement(row.badgeId)?.description} />
          <DateFact label="Earned" value={row.earnedAt} />
        </FlowflyRecord>
      )}
      empty="No badges yet."
    />
  )
}
