import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { loadSimulatedMemberIds } from "@/lib/api/pomodoro/admin-simulated"
import { initialsFor } from "@/lib/crm/inbox-time"
import { cn } from "@/lib/utils"

/**
 * A member's name on any Flowfly list, and what clicking it does: open the
 * member in the right panel (admin task 06, on the right since 13 Nov 2026),
 * with `?member=<userId>` in the address. See `workspace/docs/admin-members.md`.
 */

/**
 * Opens or closes the member on the right. Each is its own history entry, the
 * way the shell's Users list opens an account, so Back undoes it and the
 * address can be handed to somebody else.
 */
function useMemberWindowLink() {
  const navigate = useNavigate()
  return React.useCallback(
    (userId: string | undefined) => {
      void navigate({
        to: ".",
        search: (previous: Record<string, unknown>) => {
          const next = { ...previous }
          if (userId) next.member = userId
          else delete next.member
          return next
        },
      })
    },
    [navigate]
  )
}

/**
 * Which accounts are made up (live activity task 01), read once for every
 * name on the page and again after a minute, so Tyler can tell them apart on
 * every admin list. Only admin pages draw this; no member ever sees it. See
 * `workspace/docs/made-up-members.md`.
 */
const MADE_UP_FRESH_MS = 60_000
let madeUpIds: ReadonlySet<string> | null = null
let madeUpReadAt = 0
let madeUpReading = false
const madeUpListeners = new Set<() => void>()

function readMadeUpIds() {
  if (madeUpReading || Date.now() - madeUpReadAt < MADE_UP_FRESH_MS) return
  madeUpReading = true
  loadSimulatedMemberIds().then(
    (ids) => {
      madeUpIds = new Set(ids)
      madeUpReadAt = Date.now()
      madeUpReading = false
      for (const listener of madeUpListeners) listener()
    },
    () => {
      // No mark is the safe failure: the list still works without it.
      madeUpReading = false
    }
  )
}

/** Reads the made-up accounts again, after Make them now or Remove all. */
export function forgetMadeUpIds() {
  madeUpReadAt = 0
  readMadeUpIds()
}

function subscribeMadeUp(listener: () => void) {
  madeUpListeners.add(listener)
  return () => madeUpListeners.delete(listener)
}

/** Whether this account is one of the made-up members. */
export function useIsMadeUp(id: string | null | undefined) {
  const ids = React.useSyncExternalStore(
    subscribeMadeUp,
    () => madeUpIds,
    () => null
  )
  React.useEffect(() => {
    readMadeUpIds()
  }, [])
  return Boolean(id && ids?.has(id))
}

/** The mark itself, beside a made-up account's name. */
function MadeUpMark() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline">Made up</Badge>
      </TooltipTrigger>
      <TooltipContent>Real members never see this mark.</TooltipContent>
    </Tooltip>
  )
}

/**
 * Somebody in a table or a record: their initials and their name, which opens
 * them on the right (`?member=`). Pointing at the name says their email.
 */
export function MemberName({
  id,
  name,
  email,
  className,
}: {
  id: string | null | undefined
  name: string
  email?: string | null
  className?: string
}) {
  const openMember = useMemberWindowLink()
  const madeUp = useIsMadeUp(id)
  const face = (
    <Avatar aria-hidden className="size-5">
      <AvatarFallback className="text-[0.5rem] font-medium">{initialsFor(name, email ?? "")}</AvatarFallback>
    </Avatar>
  )
  // An account deleted since leaves nobody to open; the name stays as text.
  const words = id ? (
    <button
      type="button"
      className="min-w-0 cursor-pointer truncate rounded-sm text-left outline-none hover:underline hover:underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
      onClick={(event) => {
        // A name inside a clickable row opens the person, not the row.
        event.stopPropagation()
        openMember(id)
      }}
    >
      {name}
    </button>
  ) : (
    <span className="truncate">{name}</span>
  )
  return (
    <span className={cn("flex max-w-56 min-w-0 items-center gap-1.5", className)}>
      {face}
      {email ? (
        <Tooltip>
          <TooltipTrigger asChild>{words}</TooltipTrigger>
          <TooltipContent>{email}</TooltipContent>
        </Tooltip>
      ) : (
        words
      )}
      {madeUp ? <MadeUpMark /> : null}
    </span>
  )
}
