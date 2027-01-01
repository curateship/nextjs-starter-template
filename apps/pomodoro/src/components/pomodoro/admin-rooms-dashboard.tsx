import * as React from "react"
import { DoorClosedIcon, DoorOpenIcon, FlagIcon, MegaphoneIcon, SettingsIcon, StarIcon, StarOffIcon } from "lucide-react"

import { MemberName } from "@/components/pomodoro/admin-member-name"
import { deletesOf, FlowflyList, useFlowflyGo, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { DayOf } from "@/components/pomodoro/flowfly/flowfly-record"
import { MessageLiveRoomsView, ROOM_VISIBILITY, RoomSettingsView, saveRoomPart } from "@/components/pomodoro/flowfly/room-forms"
import { phaseTone, phaseWords, RoomRecord } from "@/components/pomodoro/flowfly/room-record"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { deletePomodoroRooms, previewPomodoroRoomDeletion, type AdminRoomRow } from "@/lib/api/pomodoro/admin"
import { closePomodoroRooms, featurePomodoroRooms, getRoomsAdminErrorMessage } from "@/lib/api/pomodoro/admin-rooms"
import { plural } from "@/lib/format/plural"
import type { RoomSortColumn } from "@/lib/pomodoro/admin-lists"
import { loadFlowflyRow, type FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { USUAL_ROOM_PHASE } from "@/lib/pomodoro/flowfly-search"

/**
 * Rooms → Rooms: every focus room, the open ones first to show. A closed room
 * stays, so a report about it can still be read in context, until an admin
 * deletes it. See `workspace/docs/rooms-admin.md`.
 */
export function AdminRoomsDashboard({ data }: { data: FlowflyDataOf<"rooms"> }) {
  const go = useFlowflyGo()
  const state = useFlowflyList<AdminRoomRow>({
    noun: { one: "room", many: "rooms" },
    rows: data.list.rows,
    nameOf: (row) => row.name,
    read: (id) => loadFlowflyRow("rooms", id),
    describeError: getRoomsAdminErrorMessage,
  })
  const { list, work } = state
  const [messaging, setMessaging] = React.useState(false)

  const deletes = deletesOf(state, { run: deletePomodoroRooms, describe: (rows, count) => describeRoomDeletion(rows.map((row) => row.id), count) })
  // Closing ends a room without deleting it: people are sent out, and the chat, members and reports stay.
  const closes = deletesOf(state, {
    tick: "close",
    run: async (ids) => {
      const { closed, skipped } = await closePomodoroRooms(ids)
      return { deleted: closed, skipped }
    },
    label: "Close room",
    icon: DoorClosedIcon,
    ask: (names) => `Close ${names}?`,
    kept: "it is closed already",
    destructive: false,
    describe: (_rows, count) =>
      `Everybody inside is taken out and told the room has ended. The chat, the members and any reports are kept, and the host is told in the bell. A booked room that has not opened is cancelled with its unsent invites. ${count === 1 ? "It" : "They"} can't be opened again.`,
  })
  const feature = async (ids: readonly string[], featured: boolean) => {
    const { changed, same } = await featurePomodoroRooms([...ids], featured)
    return { done: changed, same, kept: [] }
  }
  const setFeatured = (row: AdminRoomRow, featured: boolean) => work.act(row.id, () => feature([row.id], featured))

  const actionsOf = (row: AdminRoomRow): RecordAction[] => [
    ...(row.closedAt
      ? []
      : [
          { ...closes.one(row), primary: true },
          {
            tick: "settings",
            label: "Room settings",
            short: "Settings",
            icon: SettingsIcon,
            view: (dropdown) => <RoomSettingsView {...dropdown} roomId={row.id} save={(job) => work.work(row.id, job)} />,
          } satisfies RecordAction,
        ]),
    {
      tick: "feature",
      label: row.featuredAt ? "Unfeature" : "Feature",
      icon: row.featuredAt ? StarOffIcon : StarIcon,
      act: () => setFeatured(row, !row.featuredAt),
    },
    // An admin mostly opens a room because of a complaint about it.
    {
      tick: "reports",
      label: "Reports about it",
      short: "Reports",
      icon: FlagIcon,
      act: () => go("reports", { q: row.name, status: "all" }),
    },
    deletes.one(row),
  ]
  const openOnes = list.ticked.filter((id) => !state.rowsOf([id])[0]?.closedAt)

  return (
    <>
      <FlowflyList<AdminRoomRow, RoomSortColumn>
        state={state}
        title="Room"
        icon={DoorOpenIcon}
        total={data.list.total}
        pageSize={data.pageSize}
        searchLabel="Search rooms by name or host"
        filters={[
          {
            key: "phase",
            label: "Doing now",
            usual: USUAL_ROOM_PHASE,
            options: [
              { value: USUAL_ROOM_PHASE, label: "Open rooms" },
              { value: "live", label: "Open right now" },
              ...["waiting", "focus", "short", "long", "closed"].map((phase) => ({ value: phase, label: phaseWords(phase) })),
              { value: "all", label: "Any" },
            ],
          },
          { key: "visibility", label: "Who can find it", options: ROOM_VISIBILITY },
        ]}
        words={["name", "host", "phase"]}
        main={{
          key: "name",
          label: "Room",
          cell: (row) => ({
            name: row.name,
            line: [`/${row.slug}`, row.visibility === "public" ? "Listed" : "Invite link only", row.featuredAt && "Featured"].filter(Boolean).join(" · "),
          }),
        }}
        columns={[
          {
            key: "host",
            label: "Host",
            className: "hidden md:hidden @2xl:table-cell",
            cell: (row) => <MemberName id={row.hostUserId} name={row.hostName} email={row.hostEmail} />,
          },
          { key: "phase", label: "Doing now", cell: (row) => <StatusLabel tone={phaseTone(row.phase)}>{phaseWords(row.phase)}</StatusLabel> },
          {
            key: "members",
            label: "In the room",
            className: "hidden md:hidden @4xl:table-cell",
            cell: (row) => row.memberCount.toLocaleString(),
          },
          { key: "created", label: "Created", className: "hidden md:hidden @6xl:table-cell", cell: (row) => <DayOf value={row.createdAt} /> },
        ]}
        menuItems={[{ label: "Message live rooms", icon: <MegaphoneIcon className="size-4" />, onClick: () => setMessaging(true) }]}
        actions={actionsOf}
        rowIcons={["reports"]}
        bulk={{
          actions: [
            ...(openOnes.length ? [closes.ticked(openOnes)] : []),
            { tick: "feature", label: "Feature", icon: StarIcon, act: () => list.change(() => feature(list.ticked, true)) },
            { tick: "unfeature", label: "Unfeature", icon: StarOffIcon, act: () => list.change(() => feature(list.ticked, false)) },
            deletes.ticked(),
          ],
        }}
        record={(row) => (
          <RoomRecord
            key={`${row.id}-${work.version}`}
            row={row}
            actions={actionsOf(row)}
            onFeature={(featured) => setFeatured(row, featured)}
            onVisibility={(visibility) => work.act(row.id, () => saveRoomPart(row.id, { visibility }))}
            onChanged={() => work.refresh()}
          />
        )}
        empty="No rooms yet."
      />
      {messaging ? (
        <ViewDropdown
          label="Message live rooms"
          onClose={() => setMessaging(false)}
          view={(dropdown) => <MessageLiveRoomsView {...dropdown} />}
        />
      ) : null}
    </>
  )
}

/** What goes with the rooms, counted by the server as the question opens. */
async function describeRoomDeletion(ids: string[], count: number) {
  const it = count === 1 ? "it" : "them"
  const kept = `Focus sessions people ran in ${it} are kept. This can't be undone.`
  const counts = await previewPomodoroRoomDeletion(ids).catch(() => null)
  if (!counts) return `The chat goes with ${it}. What else goes could not be counted. ${kept}`
  const inside = counts.inRoom
    ? ` The ${counts.inRoom.toLocaleString()} ${plural(counts.inRoom, "person", "people")} inside will be told the room is gone.`
    : ""
  return `${counts.messages.toLocaleString()} chat ${plural(counts.messages, "message", "messages")} and ${counts.reports.toLocaleString()} ${plural(counts.reports, "report", "reports")} go with ${it}.${inside} ${kept}`
}
