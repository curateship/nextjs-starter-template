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
import { appName, CHAT_APP_WORDS, type ChatApp } from "@/lib/dating/options"
import { showErrorToast } from "@/lib/toast/error-toast"

/** A chat app the member set up. */
export type ChatAppRow = DatingDashboard["chatApps"][number]

/** The chat apps set up, in the member's own order. */
export function chatAppsInOrder(data: Pick<DatingDashboard, "chatApps" | "chatAppOrder">): ChatAppRow[] {
  return data.chatAppOrder.flatMap((app) => data.chatApps.find((item) => item.app === app) ?? [])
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

/**
 * Move to (part 7 of "features/12"): the chat apps set up, in the member's
 * order, with this lead's number or username where Date has one. An app that
 * was never tested gets Test it in place of Move to.
 */
export function MoveDialog({
  match,
  apps,
  busy,
  onClose,
  onMove,
  onTest,
  onSetUp,
}: {
  match: MatchDetail | null
  apps: ChatAppRow[]
  busy: string | null
  onClose: () => void
  /** Resolves true once moved, so the window closes. */
  onMove: (app: ChatApp, address: string) => Promise<boolean>
  onTest: (app: ChatApp, address: string) => Promise<boolean>
  /** Opens Chat apps in the left ⋮, where one is set up. */
  onSetUp: () => void
}) {
  return match ? <MoveWindow key={match.id} match={match} apps={apps} busy={busy} onClose={onClose} onMove={onMove} onTest={onTest} onSetUp={onSetUp} /> : null
}

function MoveWindow({ match, apps, busy, onClose, onMove, onTest, onSetUp }: Omit<React.ComponentProps<typeof MoveDialog>, "match"> & { match: MatchDetail }) {
  const id = React.useId()
  const inUse = (app: ChatApp) => match.chats.some((chat) => chat.app === app && chat.open)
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
              <DialogDescription>Set one up under Chat apps in the Rules, and {match.theirName} can move there.</DialogDescription>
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
  const known = match.reach[app.app] ?? ""
  const address = typed[app.app] ?? known
  const ready = app.testedAt !== null
  const test = testWords(app)
  const working = busy === "move" || busy === "test-app"

  const submit = () => {
    if (match.sample) return onClose()
    if (!ready) {
      if (needsOwnAddress(app) && !own.trim()) return showErrorToast(`Type your own ${name} ${CHAT_APP_WORDS[app.app].by} for the test.`)
      return void onTest(app.app, own)
    }
    if (!address.trim()) return showErrorToast(CHAT_APP_WORDS[app.app].by === "number" ? `Type ${match.theirName}'s number with its country, such as ${addressHint(app.app)}.` : `Type ${match.theirName}'s ${name} username.`)
    void onMove(app.app, address).then((ok) => ok && onClose())
  }

  return (
    <FormDialog open dirty={address !== known} busy={busy === "move"} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Move {match.theirName} to another app</DialogTitle>
            <DialogDescription>
              {moveWords(match, app, address)}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Card size="sm">
              <CardHeader>
                <CardTitle>Where to</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor={`${id}-app`}>App</Label>
                  <Select value={app.app} disabled={working} onValueChange={(next) => setPicked(next as ChatApp)}>
                    <SelectTrigger id={`${id}-app`} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {apps.map((item) => (
                        <SelectItem key={item.app} value={item.app}>
                          {appName(item.app)}
                          {inUse(item.app) ? ", their chat is there now" : item.testedAt ? "" : ", not tested"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {ready ? (
                  <div className="grid gap-2">
                    <Label htmlFor={`${id}-address`}>{addressLabel(app.app)}</Label>
                    <Input
                      id={`${id}-address`}
                      value={address}
                      maxLength={120}
                      inputMode={CHAT_APP_WORDS[app.app].by === "number" ? "tel" : undefined}
                      autoComplete="off"
                      placeholder={addressHint(app.app)}
                      onChange={(event) => setTyped({ ...typed, [app.app]: event.target.value })}
                    />
                  </div>
                ) : (
                  <>
                    <p className="flex gap-2 text-sm text-muted-foreground" aria-live="polite">
                      {isTesting(app) ? <Loader2Icon className="mt-0.5 size-4 shrink-0 animate-spin" /> : null}
                      <span>{test}</span>
                    </p>
                    {needsOwnAddress(app) && !isTesting(app) ? (
                      <div className="grid gap-2">
                        <Label htmlFor={`${id}-own`}>{addressLabel(app.app, "Your own")}</Label>
                        <Input id={`${id}-own`} value={own} maxLength={120} autoComplete="off" placeholder={addressHint(app.app)} onChange={(event) => setOwn(event.target.value)} />
                      </div>
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={requestClose}>
              Cancel
            </Button>
            {!ready && isTesting(app) ? null : (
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
 * There is no card, no score and no dating app, only a chat.
 */
export function AddLeadDialog({
  open,
  apps,
  busy,
  onClose,
  onAdd,
  onSetUp,
}: {
  open: boolean
  apps: ChatAppRow[]
  busy: boolean
  onClose: () => void
  /** Resolves true once added, so the window closes. */
  onAdd: (lead: { name: string; app: ChatApp; address: string; about: string }) => Promise<boolean>
  onSetUp: () => void
}) {
  return open ? <AddLeadWindow apps={apps} busy={busy} onClose={onClose} onAdd={onAdd} onSetUp={onSetUp} /> : null
}

function AddLeadWindow({ apps, busy, onClose, onAdd, onSetUp }: Omit<React.ComponentProps<typeof AddLeadDialog>, "open">) {
  const id = React.useId()
  const tested = apps.filter((item) => item.testedAt)
  const [name, setName] = React.useState("")
  const [picked, setPicked] = React.useState<ChatApp | null>(null)
  const [address, setAddress] = React.useState("")
  const [about, setAbout] = React.useState("")
  const app = tested.find((item) => item.app === picked)?.app ?? tested[0]?.app
  return (
    <FormDialog open dirty={Boolean(name || address || about)} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <form
            className="contents"
            onSubmit={(event) => {
              event.preventDefault()
              if (!app) return onSetUp()
              if (!name.trim()) return showErrorToast("Type their name first.")
              void onAdd({ name, app, address, about }).then((ok) => ok && onClose())
            }}
          >
            <DialogHeader>
              <DialogTitle>Add a lead</DialogTitle>
              <DialogDescription>
                {app ? "Somebody you met outside the dating apps. The AI writes a first message, and it waits for your Send." : "A lead you add by hand is written to in a chat app. Set one up and test it under Chat apps in the Rules first."}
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
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor={`${id}-app`}>App</Label>
                        <Select value={app} onValueChange={(next) => setPicked(next as ChatApp)}>
                          <SelectTrigger id={`${id}-app`} className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {tested.map((item) => (
                              <SelectItem key={item.app} value={item.app}>
                                {appName(item.app)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor={`${id}-address`}>{addressLabel(app)}</Label>
                        <Input id={`${id}-address`} value={address} maxLength={120} autoComplete="off" placeholder={addressHint(app)} onChange={(event) => setAddress(event.target.value)} />
                      </div>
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
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                {app ? "Add lead" : "Open Chat apps"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}
