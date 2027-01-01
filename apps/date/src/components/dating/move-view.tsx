import * as React from "react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { loadDatingMatch, type MatchDetail } from "@/lib/api/dating/dashboard"
import { moveLeadTo, testChatAppNow } from "@/lib/api/dating/moves"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, CHAT_APP_WORDS, type ChatApp } from "@/lib/dating/options"
import { useLoad } from "@/lib/hooks/use-load"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"

import { AddressField, AppField, TestFirst, testProblem, theirAddressProblem } from "./chat-app-fields"
import { chatAppsInOrder, isTesting, type ChatAppRow } from "./chat-app-words"
import { useDating } from "./use-dating"
import { SAMPLE_LINE } from "./words"

/** What Move to does to this lead, said before the click: a first message, a chat picked up again, or a corrected number, which takes the old one's things with it. */
function moveWords(match: MatchDetail, app: ChatAppRow, address: string): string {
  const name = appName(app.app)
  const { by } = CHAT_APP_WORDS[app.app]
  const chat = match.chats.find((each) => each.app === app.app)
  if (match.sample) return SAMPLE_LINE
  if (!chat) return "The AI writes the first message there, and it waits for your Send. Nothing changes in the chat you have now."
  if (address.trim() !== chat.address) return `The ${by} changes. The name, picture and contact Date kept for the old one go, and so do the messages you sent it if nobody ever wrote back. The next message the AI writes there waits for your Send.`
  if (chat.open) return `Their chat is on ${name} with this ${by}. Type another one to change it.`
  return `Their chat goes on in ${name}. The AI answers there when their message is the newest.`
}

/**
 * Move to (part 7 of "features/12"): the chat apps set up, in the member's
 * order, with this lead's number or username where Date has one. An app that
 * was never tested gets Test it in place of Move to. It opens at once with the
 * lead's name, and fills in once their chats are read.
 */
export function MoveView({ name, matchId, onMoved, ...dropdown }: ActionView & { name: string; matchId: string; /** The chat moved, so the one with the newest message shows. */ onMoved: () => void }) {
  const dating = useDating()
  const { data: match, error, retry } = useLoad(() => loadDatingMatch(matchId), datingErrorMessage)
  const apps = chatAppsInOrder(dating.data)
  const title = `Move ${name} to another app`
  const shell = { back: dropdown.back, title, onLeave: dropdown.onLeave }
  if (!apps.length) {
    return (
      <DropdownView
        {...shell}
        title="No chat app is set up yet"
        footer={
          <Button
            type="button"
            size="sm"
            onClick={() => {
              dropdown.onClose()
              dating.openAppSettings("chat-apps")
            }}
          >
            Open Chat apps
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">Set one up under Chat apps, and {name} can move there.</p>
      </DropdownView>
    )
  }
  if (!match) return <DropdownView {...shell}>{error ? <ErrorRow message={error} onRetry={retry} /> : <LoadingRow label={`Reading ${name}'s chats`} />}</DropdownView>
  return <MoveForm {...dropdown} title={title} name={name} match={match} apps={apps} onMoved={onMoved} />
}

function MoveForm({ title, name, match, apps, onMoved, back, onLeave, onClose }: ActionView & { title: string; name: string; match: MatchDetail; apps: ChatAppRow[]; onMoved: () => void }) {
  const { busy, act } = useDating()
  const id = React.useId()
  const inUse = (app: ChatApp) => match.chats.some((chat) => chat.app === app && chat.open)
  // The first of their order the lead is not on yet, and one that works before one that was never tested.
  const free = apps.filter((item) => !inUse(item.app))
  const first = free.find((item) => item.testedAt) ?? free[0] ?? apps[0]
  const [picked, setPicked] = React.useState<ChatApp | null>(null)
  const [typed, setTyped] = React.useState<Partial<Record<ChatApp, string>>>({})
  const [own, setOwn] = React.useState("")
  const app = apps.find((item) => item.app === picked) ?? first
  const known = match.reach[app.app] ?? ""
  const address = typed[app.app] ?? known
  const ready = app.testedAt !== null
  const testing = !ready && isTesting(app)
  const working = busy === "move" || busy === "test-app"
  const needed = useNeededBoxes({ [id]: ready ? theirAddressProblem(app, name, address) : testProblem(app, own) })

  const submit = () => {
    if (testing) return
    if (match.sample) return onClose()
    if (needed.refused()) return
    if (!ready) return void act("test-app", () => testChatAppNow(app.app, own))
    void act("move", () => moveLeadTo(match.id, app.app, address)).then((ok) => {
      if (!ok) return
      onMoved()
      onClose()
    })
  }

  return (
    <DropdownView
      title={title}
      back={back}
      dirty={address !== known}
      busy={working}
      onLeave={onLeave}
      onSubmit={submit}
      footer={
        testing ? (
          <Button type="button" variant="outline" size="sm" onClick={onLeave}>
            Cancel
          </Button>
        ) : (
          <FormButtons submitLabel={!ready ? "Test it" : inUse(app.app) ? `Change the ${CHAT_APP_WORDS[app.app].by}` : `Move to ${appName(app.app)}`} busy={working} onCancel={onLeave} />
        )
      }
    >
      <p className="text-sm text-muted-foreground">{moveWords(match, app, address)}</p>
      <AppField
        id={`${id}-app`}
        apps={apps}
        value={app.app}
        disabled={working}
        note={(item) => (inUse(item.app) ? ", their chat is there now" : item.testedAt ? "" : ", not tested")}
        onPick={(next) => {
          needed.startAgain()
          setPicked(next)
        }}
      />
      {ready ? (
        <AddressField id={id} app={app} value={address} problem={needed.words(id)} disabled={working} onChange={(next) => setTyped({ ...typed, [app.app]: next })} />
      ) : (
        <TestFirst id={id} app={app} own={own} problem={needed.words(id)} onOwn={setOwn} />
      )}
    </DropdownView>
  )
}
