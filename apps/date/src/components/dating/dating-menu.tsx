import * as React from "react"
import { Loader2Icon, PauseIcon, PlayIcon, Trash2Icon } from "lucide-react"

import { PickGroup, RowButton } from "@/components/shared/notes/pick-rows"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { appName, pausedWords, stopReasonWords, type AnyApp, type DatingApp, type PauseOf } from "@/lib/dating/options"
import { dayWords } from "@/lib/dating/phone-clock"
import { cn } from "@/lib/utils"

import { appsOnPhone } from "./phone-apps"
import { whenWords } from "./words"

/**
 * What the General tab of the left panel's ⋮ holds besides the page's own
 * rows: the ways into the Phone panel and My Tinder profile, and each app's
 * Pause and Delete. All three were blocks on the left page until Tyler moved
 * them here on 24 Dec 2026 (task "Misc/misc").
 */
export type DatingMenuActions = {
  /** Opens the phones (`phone`) or the member's own Tinder profile (`me`) on the right. */
  onOpen: (view: "phone" | "me") => void
  onAddApp: () => void
  onDeleteApp: (app: DatingApp) => void
  /** Pause and Resume, of one app or of everything. Pause asks until when first. */
  onPause: (what: PauseOf, paused: boolean) => void
  busy: string | null
}

/** A phone in a few words: here or away and the app swiping on it, or the screen that stopped one. */
function phoneLine(data: DatingDashboard, phone: DatingDashboard["phones"][number]): { line: string; dot: string } {
  const apps = appsOnPhone(data, phone.id)
  const stopped = apps.find((app) => app.stopped)
  if (stopped?.stopped) return { line: `Stopped: ${stopReasonWords(stopped.stopped.reason, stopped.app)}`, dot: "bg-red-500" }
  const where = phone.here ? "Here" : phone.lastSeenAt ? `Away since ${whenWords(phone.lastSeenAt)}` : "Not heard from"
  const swiping = apps.filter((app) => app.running).map((app) => `swiping ${appName(app.app)}, ${app.hour.swipesToday} of ${app.rules.swipesPerDay}`)
  return { line: [where, ...swiping].join(", "), dot: phone.here ? "bg-emerald-500" : "bg-muted-foreground/50" }
}

/** A row per paired phone, all opening the Phone panel, then My Tinder profile once Tinder is set up. */
export function PhoneAndProfileGroup({ data, onOpen }: { data: DatingDashboard; onOpen: DatingMenuActions["onOpen"] }) {
  const phones = data.phones.filter((phone) => phone.paired)
  const tinder = data.apps.some((app) => app.app === "tinder")
  return (
    <PickGroup title={tinder ? "Phone and profile" : "Phone"}>
      {phones.map((phone) => {
        const { line, dot } = phoneLine(data, phone)
        return (
          <RowButton
            key={phone.id}
            label={phone.name}
            value={
              <>
                <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dot)} />
                <span className="min-w-0 truncate">{line}</span>
              </>
            }
            open={false}
            onClick={() => onOpen("phone")}
          />
        )
      })}
      {phones.length ? null : <RowButton label="Phone" value="No phone paired" empty open={false} onClick={() => onOpen("phone")} />}
      {tinder ? (
        <RowButton
          label="My Tinder profile"
          value={data.own ? `Read ${whenWords(data.own.readAt)}${data.own.review ? ", with suggestions" : ""}` : "Not read yet"}
          empty={!data.own}
          open={false}
          onClick={() => onOpen("me")}
        />
      ) : null}
    </PickGroup>
  )
}

/** An app's row: whether it is paused, with Pause or Resume, and for a dating app Delete in red, which asks first. A chat app is never deleted. */
function AppRow({
  app,
  everythingPaused,
  actions,
  onDelete,
}: {
  app: { app: AnyApp; paused: boolean; pausedUntil: string }
  everythingPaused: boolean
  actions: DatingMenuActions
  onDelete?: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const busy = actions.busy === `pause:${app.app}`
  const state = app.paused ? `Paused${app.pausedUntil ? ` until ${dayWords(app.pausedUntil)}` : ""}` : everythingPaused ? "Paused" : "On"
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild disabled={busy}>
        <RowButton
          label={appName(app.app)}
          value={busy ? <Loader2Icon className="size-4 animate-spin" aria-label="Saving" /> : state}
          empty={state === "On"}
          open={open}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={16} className="min-w-40">
        <DropdownMenuItem onSelect={() => actions.onPause(app.app, !app.paused)}>
          {app.paused ? <PlayIcon /> : <PauseIcon />}
          {app.paused ? "Resume" : "Pause"}
        </DropdownMenuItem>
        {onDelete ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Every app set up, the dating apps and then the chat apps, a row each, and under them the pause that is on all of them. */
export function AppsGroup({ data, actions }: { data: DatingDashboard; actions: DatingMenuActions }) {
  if (!data.apps.length && !data.chatApps.length) return null
  return (
    <PickGroup
      title="Apps"
      after={data.everythingPaused ? <p className="px-0.5 text-xs text-muted-foreground">{pausedWords("everything", data.everythingPausedUntil)}</p> : null}
    >
      {data.apps.map((app) => (
        <AppRow key={app.app} app={app} everythingPaused={data.everythingPaused} actions={actions} onDelete={() => actions.onDeleteApp(app.app)} />
      ))}
      {data.chatApps.map((app) => (
        <AppRow key={app.app} app={app} everythingPaused={data.everythingPaused} actions={actions} />
      ))}
    </PickGroup>
  )
}
