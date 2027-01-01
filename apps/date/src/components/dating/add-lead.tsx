import { BoxProblem } from "@/components/shared/box-problem"
import { NewRecord, NewText, type NewRecordForm } from "@/components/shared/three-panel/new-record"
import { Button } from "@/components/ui/button"
import { addLeadByHand, testChatAppNow } from "@/lib/api/dating/moves"
import { datingErrorMessage } from "@/lib/dating/errors"
import type { ChatApp } from "@/lib/dating/options"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"

import { AddressField, AppField, TestFirst, testProblem, theirAddressProblem } from "./chat-app-fields"
import { chatAppsInOrder, isTesting, type ChatAppRow } from "./chat-app-words"
import { useDating } from "./use-dating"

const EMPTY = { name: "", app: null as ChatApp | null, address: "", own: "", about: "" }

/**
 * The + in the left panel: somebody the member met outside the dating apps
 * (part 18 of "features/12"). There is no card, no score and no dating app,
 * only a chat. An app that was never tested is tested here first, and what is
 * typed stays while the phone does it.
 */
export function AddLead() {
  const dating = useDating()
  const apps = chatAppsInOrder(dating.data)
  const appOf = (picked: ChatApp | null): ChatAppRow | undefined => apps.find((item) => item.app === picked) ?? apps.find((item) => item.testedAt) ?? apps[0]
  return (
    <NewRecord
      noun="lead"
      left
      empty={EMPTY}
      missing={({ name, app: picked, address }) => {
        const app = appOf(picked)
        if (!app) return { app: "Set up a chat app first." }
        return {
          name: name.trim() ? undefined : "Type their name.",
          address: app.testedAt ? theirAddressProblem(app, name.trim() || "the lead", address) : undefined,
          own: app.testedAt ? undefined : isTesting(app) ? "The phone is still testing the app." : "Test the app first.",
        }
      }}
      describeError={datingErrorMessage}
      create={({ name, app: picked, address, about }) => {
        const app = appOf(picked)
        if (!app) throw new Error("Set up a chat app first.")
        return addLeadByHand({ name, app: app.app, address, about })
      }}
      onCreated={async (added) => {
        await dating.reload().catch(() => {})
        dating.openLead(added)
      }}
    >
      {(form) => <Questions form={form} apps={apps} app={appOf(form.values.app)} />}
    </NewRecord>
  )
}

function Questions({ form, apps, app }: { form: NewRecordForm<typeof EMPTY>; apps: ChatAppRow[]; app: ChatAppRow | undefined }) {
  const { busy, act, openAppSettings } = useDating()
  const { own } = form.values
  const ownId = `${form.id("own")}-box`
  const test = useNeededBoxes({ [ownId]: app && testProblem(app, own) })
  if (!app) {
    return (
      <div className="grid justify-items-start gap-3 text-sm text-muted-foreground">
        <p>A lead you add by hand is written to in a chat app. Set one up under Chat apps first.</p>
        <Button id={form.id("app")} type="button" size="sm" variant="outline" onClick={() => openAppSettings("chat-apps")}>
          Open Chat apps
        </Button>
      </div>
    )
  }
  return (
    <>
      <NewText form={form} name="name" label="Name" hint="Somebody you met outside the dating apps. The AI writes a first message, and it waits for your Send." max={120} example="Noor" autoFocus />
      <AppField id={form.id("app")} apps={apps} value={app.app} disabled={form.saving} note={(item) => (item.testedAt ? "" : ", not tested")} onPick={(picked) => form.set({ app: picked })} />
      {app.testedAt ? (
        <AddressField id={form.id("address")} app={app} value={form.values.address} problem={form.problem("address")} disabled={form.saving} onChange={(address) => form.set({ address })} />
      ) : (
        <>
          <TestFirst id={ownId} app={app} own={own} problem={test.words(ownId)} onOwn={(next) => form.set({ own: next })} />
          <div className="grid justify-items-start gap-2">
            {isTesting(app) ? null : (
              <Button id={form.id("own")} type="button" size="sm" variant="outline" disabled={busy === "test-app"} onClick={() => !test.refused() && void act("test-app", () => testChatAppNow(app.app, own))}>
                Test it
              </Button>
            )}
            <BoxProblem id={form.id("own")} words={form.problem("own")} />
          </div>
        </>
      )}
      <NewText form={form} name="about" label="A line about them" hint="Only the AI reads it. It becomes the note on their chat." max={1_000} example="We met at Sam's party on Saturday" />
    </>
  )
}
