import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { DatingDashboard, MatchDetail } from "@/lib/api/dating/dashboard"
import { checkedAddress, ownNumberOf } from "@/lib/dating/chat-address"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, CHAT_APP_WORDS, type ChatApp } from "@/lib/dating/options"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** A chat app the member set up. */
export type ChatAppRow = DatingDashboard["chatApps"][number]

/** The chat apps set up, in the member's own order. */
export function chatAppsInOrder(data: Pick<DatingDashboard, "chatApps" | "chatAppOrder">): ChatAppRow[] {
  return data.chatAppOrder.flatMap((app) => data.chatApps.find((item) => item.app === app) ?? [])
}

/** A chat that ended, or never moved, can go on in a chat app. One they are blocked in stays shut, and so does a lead with no spark. */
export function canMove(match: MatchDetail): boolean {
  return match.dateOutcome !== "no_spark" && !match.chats.some((each) => each.blocked)
}

/** What a chat app opens a chat with, in a placeholder. */
export function addressHint(app: ChatApp): string {
  return CHAT_APP_WORDS[app].by === "number" ? "+1 416 555 0134" : "noor.reads"
}

/** "Their number" or "Their Instagram username". */
export function addressLabel(app: ChatApp, whose = "Their"): string {
  return CHAT_APP_WORDS[app].by === "number" ? `${whose} number` : `${whose} ${appName(app)} username`
}

/** The test message is on the phone's list, or being sent. */
export function isTesting(app: ChatAppRow): boolean {
  return app.test?.status === "waiting" || app.test?.status === "running"
}

/** Where an app's test stands, in a line, or null once it passed. */
export function testWords(app: ChatAppRow): string | null {
  if (app.testedAt) return null
  const name = appName(app.app)
  if (isTesting(app)) return `The phone is sending your own ${name} a test message and reading it back.`
  if (app.test?.status === "failed") return `The last test did not work. ${app.test.error}`
  return `${name} has not been tested. Test it sends one message to your own ${name} and reads it back, and until then nobody is written to there.`
}

/** The number or username the test goes to, when Date has none yet. */
function needsOwnAddress(app: ChatAppRow): boolean {
  return !app.testAddress && !app.giveAddress
}

/** What is wrong with a number or username, in the server's own words, or null. */
function addressProblem(app: ChatAppRow, text: string): string | null {
  try {
    checkedAddress(app.app, text, ownNumberOf(app))
    return null
  } catch (error) {
    return datingErrorMessage(error)
  }
}

/** A number or username. What is wrong with it is said once the field is left, never while it is typed (part 10 of "features/13"). */
function AddressField({ id, app, whose, value, onChange }: { id: string; app: ChatAppRow; whose?: string; value: string; onChange: (value: string) => void }) {
  const [typing, setTyping] = React.useState(true)
  const problem = typing || !value.trim() ? null : addressProblem(app, value)
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{addressLabel(app.app, whose)}</Label>
      <Input
        id={id}
        value={value}
        maxLength={120}
        inputMode={CHAT_APP_WORDS[app.app].by === "number" ? "tel" : undefined}
        autoComplete="off"
        placeholder={addressHint(app.app)}
        aria-invalid={problem !== null || undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(event) => {
          setTyping(true)
          onChange(event.target.value)
        }}
        onBlur={() => setTyping(false)}
        // Enter sends the form without leaving the field.
        onKeyDown={(event) => event.key === "Enter" && setTyping(false)}
      />
      {problem ? (
        <p id={`${id}-problem`} className="text-xs text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  )
}

/** The chat apps to pick from, each with what is to say about it. */
function AppField({ id, apps, value, disabled, note, onPick }: { id: string; apps: ChatAppRow[]; value: ChatApp; disabled?: boolean; note: (app: ChatAppRow) => string; onPick: (app: ChatApp) => void }) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>App</Label>
      <Select value={value} disabled={disabled} onValueChange={(next) => onPick(next as ChatApp)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {apps.map((item) => (
            <SelectItem key={item.app} value={item.app}>
              {appName(item.app)}
              {note(item)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** In place of a lead's number while an app is not tested: where its test stands, and the member's own number when Date has none to test with. */
function TestFirst({ id, app, own, onOwn }: { id: string; app: ChatAppRow; own: string; onOwn: (own: string) => void }) {
  return (
    <>
      <p className="flex gap-2 text-sm text-muted-foreground" aria-live="polite">
        {isTesting(app) ? <Loader2Icon className="mt-0.5 size-4 shrink-0 animate-spin" /> : null}
        <span>{testWords(app)}</span>
      </p>
      {needsOwnAddress(app) && !isTesting(app) ? <AddressField id={id} app={app} whose="Your own" value={own} onChange={onOwn} /> : null}
    </>
  )
}

/** Why Test it can't be asked yet, or null. */
function testProblem(app: ChatAppRow, own: string): string | null {
  if (!needsOwnAddress(app)) return null
  return own.trim() ? addressProblem(app, own) : `Type your own ${appName(app.app)} ${CHAT_APP_WORDS[app.app].by} for the test.`
}

/** What Move to does to this lead, said before the click: a first message, a chat picked up again, or a corrected number, which takes the old one's things with it. */
function moveWords(match: MatchDetail, app: ChatAppRow, address: string): string {
  const name = appName(app.app)
  const { by } = CHAT_APP_WORDS[app.app]
  const chat = match.chats.find((each) => each.app === app.app)
  if (match.sample) return "This is a sample, so nothing changes and nothing is sent."
  if (!chat) return "The AI writes the first message there, and it waits for your Send. Nothing changes in the chat you have now."
  if (address.trim() !== chat.address) return `The ${by} changes. The name, picture and contact Date kept for the old one go, and so do the messages you sent it if nobody ever wrote back. The next message the AI writes there waits for your Send.`
  if (chat.open) return `Their chat is on ${name} with this ${by}. Type another one to change it.`
  return `Their chat goes on in ${name}. The AI answers there when their message is the newest.`
}

/** The lead Move to was clicked for. From the list their chats are read first, and until then `read` is null. */
export type MovingLead = { matchId: string; name: string; read: { value: MatchDetail } | { error: string } | null }

/**
 * Move to (part 7 of "features/12"): the chat apps set up, in the member's
 * order, with this lead's number or username where Date has one. An app that
 * was never tested gets Test it in place of Move to. It opens at once with the
 * lead's name, and fills in once their chats are read (part 30 of
 * "features/13").
 */
export function MoveDialog({
  lead,
  apps,
  busy,
  onClose,
  onMove,
  onTest,
  onSetUp,
}: {
  lead: MovingLead | null
  apps: ChatAppRow[]
  busy: string | null
  onClose: () => void
  /** Resolves true once moved, so the window closes. */
  onMove: (app: ChatApp, address: string) => Promise<boolean>
  onTest: (app: ChatApp, address: string) => Promise<boolean>
  /** Opens Chat apps in the left ⋮, where one is set up. */
  onSetUp: () => void
}) {
  return lead ? <MoveWindow key={lead.matchId} lead={lead} apps={apps} busy={busy} onClose={onClose} onMove={onMove} onTest={onTest} onSetUp={onSetUp} /> : null
}

function MoveWindow({ lead, apps, busy, onClose, onMove, onTest, onSetUp }: Omit<React.ComponentProps<typeof MoveDialog>, "lead"> & { lead: MovingLead }) {
  const id = React.useId()
  const match = lead.read && "value" in lead.read ? lead.read.value : null
  const inUse = (app: ChatApp) => Boolean(match?.chats.some((chat) => chat.app === app && chat.open))
  // The first of his order they are not on yet, and one that works before one that was never tested.
  const free = apps.filter((item) => !inUse(item.app))
  const first = free.find((item) => item.testedAt) ?? free[0] ?? apps[0]
  const [picked, setPicked] = React.useState<ChatApp | null>(null)
  const [typed, setTyped] = React.useState<Partial<Record<ChatApp, string>>>({})
  const [own, setOwn] = React.useState("")
  const app = apps.find((item) => item.app === picked) ?? first
  if (!app) {
    return (
      <FormDialog open dirty={false} onClose={onClose}>
        {(requestClose) => (
          <DialogContent variant="admin" className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>No chat app is set up yet</DialogTitle>
              <DialogDescription>Set one up under Chat apps in the Rules, and {lead.name} can move there.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={requestClose}>
                Cancel
              </Button>
              <Button type="button" onClick={onSetUp}>
                Open Chat apps
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </FormDialog>
    )
  }
  const name = appName(app.app)
  const known = match?.reach[app.app] ?? ""
  const address = typed[app.app] ?? known
  const ready = app.testedAt !== null
  const working = busy === "move" || busy === "test-app"

  const submit = () => {
    if (!match || match.sample) return onClose()
    if (!ready) {
      const problem = testProblem(app, own)
      if (problem) return showErrorToast(problem)
      return void onTest(app.app, own)
    }
    if (!address.trim()) return showErrorToast(CHAT_APP_WORDS[app.app].by === "number" ? `Type ${match.theirName}'s number with its country, such as ${addressHint(app.app)}.` : `Type ${match.theirName}'s ${name} username.`)
    const problem = addressProblem(app, address)
    if (problem) return showErrorToast(problem)
    void onMove(app.app, address).then((ok) => ok && onClose())
  }

  return (
    <FormDialog open dirty={address !== known} busy={busy === "move"} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Move {lead.name} to another app</DialogTitle>
            {/* Until their chats are read there is nothing to say about the move. */}
            <DialogDescription className={match ? undefined : "sr-only"}>{match ? moveWords(match, app, address) : "Date reads their chats first."}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {match ? (
              <Card size="sm">
                <CardHeader>
                  <CardTitle>Where to</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <AppField id={`${id}-app`} apps={apps} value={app.app} disabled={working} note={(item) => (inUse(item.app) ? ", their chat is there now" : item.testedAt ? "" : ", not tested")} onPick={setPicked} />
                  {ready ? (
                    <AddressField id={`${id}-address`} app={app} value={address} onChange={(next) => setTyped({ ...typed, [app.app]: next })} />
                  ) : (
                    <TestFirst id={`${id}-own`} app={app} own={own} onOwn={setOwn} />
                  )}
                </CardContent>
              </Card>
            ) : lead.read && "error" in lead.read ? (
              <p className="text-sm text-destructive">{lead.read.error}</p>
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
                <Loader2Icon className="size-4 shrink-0 animate-spin" />
                Reading {lead.name}'s chats.
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={requestClose}>
              Cancel
            </Button>
            {!match || (!ready && isTesting(app)) ? null : (
              <Button type="button" disabled={working} onClick={submit}>
                {working ? <Loader2Icon className="animate-spin" /> : null}
                {!ready ? "Test it" : inUse(app.app) ? `Change the ${CHAT_APP_WORDS[app.app].by}` : `Move to ${name}`}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}

/**
 * Add a lead (part 18 of "features/12"): somebody the member met elsewhere.
 * There is no card, no score and no dating app, only a chat. An app that was
 * never tested gets Test it in place of Add lead, as in Move to, and what is
 * typed stays while the phone tests it.
 */
export function AddLeadDialog({
  open,
  apps,
  busy,
  onClose,
  onAdd,
  onTest,
  onSetUp,
}: {
  open: boolean
  apps: ChatAppRow[]
  busy: string | null
  onClose: () => void
  /** Resolves true once added, so the window closes. */
  onAdd: (lead: { name: string; app: ChatApp; address: string; about: string }) => Promise<boolean>
  onTest: (app: ChatApp, address: string) => Promise<boolean>
  onSetUp: () => void
}) {
  return open ? <AddLeadWindow apps={apps} busy={busy} onClose={onClose} onAdd={onAdd} onTest={onTest} onSetUp={onSetUp} /> : null
}

function AddLeadWindow({ apps, busy, onClose, onAdd, onTest, onSetUp }: Omit<React.ComponentProps<typeof AddLeadDialog>, "open">) {
  const id = React.useId()
  const [name, setName] = React.useState("")
  const [picked, setPicked] = React.useState<ChatApp | null>(null)
  const [address, setAddress] = React.useState("")
  const [about, setAbout] = React.useState("")
  const [own, setOwn] = React.useState("")
  const app = apps.find((item) => item.app === picked) ?? apps.find((item) => item.testedAt) ?? apps[0]
  const ready = Boolean(app?.testedAt)
  const working = busy === "add-lead" || busy === "test-app"
  return (
    <FormDialog open dirty={Boolean(name || address || about)} busy={busy === "add-lead"} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <form
            className="contents"
            onSubmit={(event) => {
              event.preventDefault()
              if (!app) return onSetUp()
              if (!ready) {
                // Enter in the name, while the phone still tests it.
                if (isTesting(app)) return
                const problem = testProblem(app, own)
                if (problem) return showErrorToast(problem)
                return void onTest(app.app, own)
              }
              if (!name.trim()) return showErrorToast("Type their name first.")
              const problem = addressProblem(app, address)
              if (problem) return showErrorToast(problem)
              void onAdd({ name, app: app.app, address, about }).then((ok) => ok && onClose())
            }}
          >
            <DialogHeader>
              <DialogTitle>Add a lead</DialogTitle>
              <DialogDescription>
                {app ? "Somebody you met outside the dating apps. The AI writes a first message, and it waits for your Send." : "A lead you add by hand is written to in a chat app. Set one up under Chat apps in the Rules first."}
              </DialogDescription>
            </DialogHeader>
            {app ? (
              <DialogBody>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>Who and where</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor={`${id}-name`}>Name</Label>
                      <Input id={`${id}-name`} value={name} maxLength={120} autoComplete="off" autoFocus onChange={(event) => setName(event.target.value)} />
                    </div>
                    <div className={cn("grid gap-4", ready && "sm:grid-cols-2")}>
                      <AppField id={`${id}-app`} apps={apps} value={app.app} disabled={working} note={(item) => (item.testedAt ? "" : ", not tested")} onPick={setPicked} />
                      {ready ? <AddressField id={`${id}-address`} app={app} value={address} onChange={setAddress} /> : <TestFirst id={`${id}-own`} app={app} own={own} onOwn={setOwn} />}
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor={`${id}-about`}>A line about them</Label>
                      <Textarea id={`${id}-about`} value={about} rows={2} maxLength={1_000} placeholder="We met at Sam's party on Saturday. Teaches piano." onChange={(event) => setAbout(event.target.value)} />
                      <p className="text-xs text-muted-foreground">Only the AI reads it. It becomes the note on their chat.</p>
                    </div>
                  </CardContent>
                </Card>
              </DialogBody>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={requestClose}>
                Cancel
              </Button>
              {app && !ready && isTesting(app) ? null : (
                <Button type="submit" disabled={working}>
                  {working ? <Loader2Icon className="animate-spin" /> : null}
                  {!app ? "Open Chat apps" : ready ? "Add lead" : "Test it"}
                </Button>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}
