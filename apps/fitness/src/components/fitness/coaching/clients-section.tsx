import { useNavigate } from "@tanstack/react-router"
import {
  ArrowUpRightIcon,
  CalendarCheckIcon,
  CalendarXIcon,
  CircleDotIcon,
  ClipboardListIcon,
  DumbbellIcon,
  ImageIcon,
  MailIcon,
  SendIcon,
  UserMinusIcon,
  UsersIcon,
} from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { Chip } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { InviteClient } from "@/components/fitness/coaching/invite-client"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { sayKept } from "@/components/fitness/move-to-bin"
import { recordStatus, StateWords } from "@/components/fitness/state-words"
import { ActionQuestion } from "@/components/shared/action-question"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { PropertyButton, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList, type ListColumn } from "@/components/shared/three-panel/records-list"
import { changeClients, type CoachClient } from "@/lib/api/fitness/coaching"
import { clientNeeds, lastWorkoutWords } from "@/lib/fitness/clients"
import { formatDay, type Day } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { CLIENT_NEEDS, type ClientNeed, type ProgramsOrder, type ProgramsSearch } from "@/lib/fitness/programs-search"
import { NONE } from "@/lib/fitness/words"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const NEED_LABELS: Record<ClientNeed, string> = {
  missed: "Missed this week",
  checkIn: "New check-in",
  waiting: "Waiting for an answer",
}

/** The figures give way one at a time, by how wide the list is (Tyler, 1 Jan 2027, pick 4). */
const AT = {
  status: "hidden md:hidden @sm:table-cell",
  week: "hidden md:hidden @lg:table-cell",
  missed: "hidden md:hidden @2xl:table-cell",
  last: "hidden md:hidden @3xl:table-cell",
  checkIn: "hidden md:hidden @5xl:table-cell",
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")

/**
 * A coach's clients (Tyler, 1 Jan 2027, Part 20). Somebody who said yes shows
 * how they are training, and a second click opens their programs. Somebody
 * who hasn't answered can be asked again.
 */
export function ClientsSection({
  clients,
  today,
  search,
  frame,
  onChanged,
}: {
  clients: readonly CoachClient[]
  today: Day
  search: ProgramsSearch
  frame: CrmFrame
  onChanged: () => Promise<unknown>
}) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const [act, busy] = useProgramAction()
  const q = search.q ?? ""
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const sort: ProgramsOrder = search.order ?? "name"
  const direction = search.direction ?? "asc"
  const openPrograms = (client: CoachClient, show?: "checkins") =>
    void navigate({ to: "/programs", search: { section: "programs", person: client.userId, show } })

  const value = (client: CoachClient): string | number => {
    const overview = client.overview
    if (sort === "status") return client.accepted ? 0 : 1
    if (sort === "last") return overview?.lastWorkout?.day ?? ""
    if (sort === "week") return overview?.thisWeek ?? -1
    if (sort === "missed") return overview?.missed ?? -1
    if (sort === "checkIn") return overview?.lastCheckIn?.week ?? ""
    return client.name.toLowerCase()
  }
  const sign = direction === "asc" ? 1 : -1
  const rows = clients
    .filter((client) => words.every((word) => `${client.name} ${client.email}`.toLowerCase().includes(word)))
    .filter((client) => !search.need || clientNeeds(client, search.need))
    .map((client) => ({ ...client, id: client.userId }))
    .sort((a, b) => {
      const left = value(a)
      const right = value(b)
      return (left < right ? -1 : left > right ? 1 : 0) * sign || a.name.localeCompare(b.name)
    })
  type Row = (typeof rows)[number]

  const filterKey = [q, search.need].join("|")
  const work = useRecordWork({ describeError: getFitnessErrorMessage, refresh: onChanged })
  const list = useRecordsList({
    noun: { one: "client", many: "clients" },
    rows,
    openId: search.open,
    filterKey,
    listKey: `${filterKey}|${sort}|${direction}`,
    work: { ...work, busy },
    describeError: getFitnessErrorMessage,
  })

  const remove = (targets: readonly CoachClient[]): RecordAction => ({
    tick: "remove",
    label: "Remove",
    icon: UserMinusIcon,
    destructive: true,
    view: (dropdown) => (
      <ActionQuestion
        {...dropdown}
        title={targets.length === 1 ? `Remove ${targets[0].name}?` : `Remove ${targets.length} clients?`}
        description="You stop seeing their programs, workouts and photos straight away. They keep everything."
        confirmLabel={targets.length === 1 ? "Remove client" : `Remove ${targets.length} clients`}
        destructive
        describeError={getFitnessErrorMessage}
        work={async () => {
          sayKept(await changeClients({ action: "removeClients", clientIds: targets.map((client) => client.userId) }), "client", "clients", "removed")
          await onChanged()
        }}
      />
    ),
  })
  const actionsOf = (client: CoachClient): RecordAction[] => [
    client.accepted
      ? { tick: "open", label: "Open their programs", short: "Programs", icon: ArrowUpRightIcon, primary: true, act: () => openPrograms(client) }
      : {
          tick: "again",
          label: "Send again",
          icon: SendIcon,
          primary: true,
          busy,
          act: () => void act(() => changeClients({ action: "inviteAgain", clientId: client.userId })),
        },
    ...(client.accepted
      ? [{ tick: "check-ins", label: "Open their check-ins", short: "Check-ins", icon: ClipboardListIcon, act: () => openPrograms(client, "checkins") }]
      : []),
    remove([client]),
  ]

  const columns: ListColumn<Row, ProgramsOrder>[] = [
    { key: "status", label: "Status", column: "preview", className: AT.status, cell: (client) => <StateWords state={client.accepted ? "linked" : "invited"} /> },
    { key: "week", label: "This week", className: AT.week, cellClassName: "tabular-nums", cell: (client) => (client.overview ? `${client.overview.thisWeek} of ${client.overview.goal}` : null) },
    { key: "missed", label: "Missed", className: AT.missed, cellClassName: "tabular-nums", cell: (client) => client.overview?.missed ?? null },
    { key: "last", label: "Last workout", column: "preview", className: AT.last, cell: (client) => (client.overview ? lastWorkoutWords(client.overview.lastWorkout, today) : null) },
    {
      key: "checkIn",
      label: "Last check-in",
      column: "preview",
      className: AT.checkIn,
      cell: (client) => (client.overview ? (client.overview.lastCheckIn ? formatDay(client.overview.lastCheckIn.sentAt.slice(0, 10)) : NONE) : null),
    },
  ]

  const open = rows.find((client) => client.userId === search.open)
  return frame({
    ids: rows.map((row) => row.id),
    showMiddleFor: filterKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<Row, ProgramsOrder>
        name="fitness-clients"
        list={list}
        rows={rows}
        heading={{ icon: UsersIcon, label: "Clients" }}
        search={{ value: q, label: "Search clients by name or email" }}
        filter={
          <FilterPopover count={search.need ? 1 : 0} onClear={() => setListSearch({ need: undefined })} save={null}>
            <FilterChoice
              id="clients-need"
              label="Who"
              all="Everyone"
              value={search.need}
              options={CLIENT_NEEDS.map((need) => ({ value: need, label: NEED_LABELS[need] }))}
              onPick={(need) => setListSearch({ need })}
            />
          </FilterPopover>
        }
        primary={<InviteClient />}
        main={{
          label: "Client",
          key: "name",
          cell: (client) => ({
            name: client.name,
            line: client.email,
            avatar: { name: client.name, email: client.email },
            children: client.overview?.checkInUnread ? (
              <Chip muted className="shrink-0">
                New check-in
              </Chip>
            ) : null,
          }),
        }}
        columns={columns}
        sort={sort}
        direction={direction}
        onSort={(order) => setListSearch({ order, direction: order === sort && direction === "asc" ? "desc" : "asc" })}
        usualSort={{ sort: "name", direction: "asc" }}
        onSortReset={() => setListSearch({ order: undefined, direction: undefined })}
        actions={actionsOf}
        rowButtons={false}
        onOpenAgain={(client) => (client.accepted ? openPrograms(client) : undefined)}
        bulk={{ actions: [remove(clients.filter((client) => list.ticked.includes(client.userId)))] }}
        empty={
          words.length || search.need ? (
            <NoMatches words={q} noun="clients" onClear={() => setListSearch({ q: undefined, need: undefined })} />
          ) : (
            "No clients yet. A client needs an account first, then you invite them by email."
          )
        }
      />
    ),
    right: {
      label: "Client",
      showLabel: "Show the client",
      content: open ? (
        <ClientRecord client={open} today={today} actions={actionsOf(open)} onCheckIns={() => openPrograms(open, "checkins")} />
      ) : (
        <EmptyRecord title="Client" icon={<UsersIcon aria-hidden />} line={clients.length ? NO_MATCH_LINE : "No clients yet."} hideLabel="Hide the client" />
      ),
    },
  })
}

function ClientRecord({ client, today, actions, onCheckIns }: { client: CoachClient; today: Day; actions: RecordAction[]; onCheckIns: () => void }) {
  const overview = client.overview
  const state = client.accepted ? "linked" : "invited"
  return (
    <RecordFrame
      key={client.userId}
      avatar={initials(client.name)}
      // Nothing of its own, but the shell gives up the picture for the name only
      // in a header with actions, and at its narrowest this one lost the name.
      actions={<></>}
      title={client.name}
      status={recordStatus(state)}
      hideLabel="Hide the client"
      body={
        <RecordDetails storageId="fitness-client-details">
          <PropertyRows>
            <PropertyFact icon={<CircleDotIcon />} label="Status" value={<StateWords state={state} />} />
            <PropertyFact icon={<MailIcon />} label="Email" value={client.email} />
            {overview ? (
              <>
                <PropertyFact icon={<DumbbellIcon />} label="Last workout" value={lastWorkoutWords(overview.lastWorkout, today)} />
                <PropertyFact icon={<CalendarCheckIcon />} label="This week" value={`${overview.thisWeek} of ${overview.goal}`} />
                <PropertyFact icon={<CalendarXIcon />} label="Missed" value={overview.missed} tip="Planned workouts earlier this week that nobody logged or skipped." />
                <PropertyButton
                  icon={<ClipboardListIcon />}
                  label="Last check-in"
                  value={overview.lastCheckIn ? `${formatDay(overview.lastCheckIn.sentAt.slice(0, 10))}${overview.checkInUnread ? ", new" : ""}` : NONE}
                  onClick={onCheckIns}
                />
                <PropertyFact icon={<ImageIcon />} label="Photos" value={client.photosAllowed ? "You can see them" : "Hidden from you"} />
              </>
            ) : null}
          </PropertyRows>
          {client.accepted ? null : <p className="pt-2 text-sm text-muted-foreground">They haven't answered yet, so nothing of theirs shows here.</p>}
        </RecordDetails>
      }
      footer={<RecordFooter kind="fitness-client" defaults={["open", "again", "check-ins"]} label={`More for ${client.name}`} actions={actions} />}
    />
  )
}
