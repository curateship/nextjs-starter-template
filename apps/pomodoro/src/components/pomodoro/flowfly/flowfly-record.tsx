import * as React from "react"
import { Link } from "@tanstack/react-router"
import { CalendarIcon, UserIcon } from "lucide-react"

import { type RecordAvatar, RecordFrame } from "@/components/crm/record-frame"
import { MemberName } from "@/components/pomodoro/admin-member-name"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import type { RecordStatus } from "@/components/shared/record-status"
import { focusRing } from "@/lib/layout/focus-ring"
import { formatDate } from "@/lib/format/format-time"
import { flowflyLink, type FlowflySearch, type FlowflyTab } from "@/lib/pomodoro/flowfly-search"
import { cn } from "@/lib/utils"

/**
 * A Flowfly record on the right, in the shell's frame: Details first, its
 * other cards, and its buttons in the footer. Each list hands over its lines.
 */
export function FlowflyRecord({
  kind,
  noun,
  avatar,
  title,
  line,
  status,
  media,
  children,
  cards,
  defaults = [],
  actions,
  onRename,
}: {
  /** What its footer's ticks are saved under. Never renamed. */
  kind: string
  /** "group", for "Hide the group". */
  noun: string
  avatar: RecordAvatar
  title: string
  line?: string | null
  status?: RecordStatus
  /** The film, picture or sound, at the top of Details. */
  media?: React.ReactNode
  /** Its lines in Details. */
  children: React.ReactNode
  /** Its other cards, and what its dot has to say (`RecordNotice`). */
  cards?: React.ReactNode
  /** The buttons its footer starts with. */
  defaults?: readonly string[]
  actions: RecordAction[]
  onRename?: (name: string) => Promise<void>
}) {
  return (
    <RecordFrame
      avatar={avatar}
      title={title}
      line={line}
      status={status}
      hideLabel={`Hide the ${noun}`}
      onRename={onRename}
      body={
        <>
          <RecordDetails storageId="pomodoro-flowfly-details">
            {media}
            <PropertyRows>{children}</PropertyRows>
          </RecordDetails>
          {cards}
        </>
      }
      footer={<RecordFooter kind={`flowfly-${kind}`} defaults={defaults} label={`More for this ${noun}`} actions={actions} />}
    />
  )
}

/** A line that only says something, "None" in grey when there is nothing. */
export function Fact({ icon, label, value, tip }: { icon: React.ReactNode; label: string; value: React.ReactNode; tip?: string }) {
  const nothing = value === null || value === undefined || value === ""
  return <PropertyFact icon={icon} label={label} value={nothing ? "None" : value} tone={nothing ? "empty" : "plain"} tip={tip} />
}

/** A day with its time. */
export function DateFact({ icon = <CalendarIcon />, label = "Created", value }: { icon?: React.ReactNode; label?: string; value: Date | string | null }) {
  return <Fact icon={icon} label={label} value={value ? <PropertyDate value={value} time /> : null} />
}

/** Somebody, whose name opens them. */
export function PersonFact({
  icon = <UserIcon />,
  label,
  id,
  name,
  email,
}: {
  icon?: React.ReactNode
  label: string
  id: string | null | undefined
  name: string | null | undefined
  email?: string | null
}) {
  return <Fact icon={icon} label={label} value={name ? <MemberName id={id} name={name} email={email} /> : null} />
}

/** The day in a table, grey "None" without one. The open record has the time. */
export function DayOf({ value }: { value: Date | string | null }) {
  return value ? <>{formatDate(value)}</> : <span className="text-muted-foreground">None</span>
}

/** What a card's row opens: a record of another list. */
type RecordRow = {
  id: string
  main: string
  meta: string
  tab?: FlowflyTab
  search?: Partial<FlowflySearch>
  /** A button at its end, such as the one that cancels an invitation. */
  end?: React.ReactNode
}

/** A card's short list, newest first. A row opens its record, and Back comes back here. */
export function RecordRows({ rows, empty }: { rows: readonly RecordRow[]; empty: string }) {
  if (!rows.length) return empty ? <p className="text-sm text-muted-foreground">{empty}</p> : null
  return (
    <ul className="-mx-2 grid grid-cols-[minmax(0,1fr)]">
      {rows.map(({ id, main, meta, tab, search, end }) => {
        const words = (
          <>
            <span className="truncate text-sm">{main}</span>
            <span className="truncate text-xs text-muted-foreground">{meta}</span>
          </>
        )
        return (
          <li key={id} className="flex min-w-0 items-center">
            {tab ? (
              <Link
                to="/admin/flowfly"
                search={flowflyLink(tab, { open: id, ...search })}
                className={cn("grid min-w-0 flex-1 gap-0.5 rounded-md px-2 py-1.5 hover:bg-muted", focusRing)}
              >
                {words}
              </Link>
            ) : (
              <span className="grid min-w-0 flex-1 gap-0.5 px-2 py-1.5">{words}</span>
            )}
            {end}
          </li>
        )
      })}
    </ul>
  )
}
