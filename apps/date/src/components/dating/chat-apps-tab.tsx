import * as React from "react"
import { closestCenter, DndContext, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { ChevronRightIcon, GripVerticalIcon, Loader2Icon } from "lucide-react"

import { reorderByDrag, useNavSensors, useSortableRow } from "@/components/settings/nav-editor-shared"
import { PickGroup, PickRow } from "@/components/shared/notes/pick-rows"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { NumberField } from "@/components/ui/number-field"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { setUpChatAppNow, testChatAppNow } from "@/lib/api/dating/moves"
import { checkedAddress } from "@/lib/dating/chat-address"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, CHAT_APP_WORDS, type ChatApp } from "@/lib/dating/options"
import type { DatingRules } from "@/lib/dating/settings"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import type { DatingSettingsStore } from "./dating-settings"
import { addressHint, isTesting, testWords, type ChatAppRow } from "./move-dialog"
import { GroupNote, MessageLimitRows, ReplyRows, shortWords } from "./settings-rows"
import { dayWords } from "./words"

/** What the Date phone needs for each app, in the box where the number is typed. Only what is known: Zalo's and texting's own limits are not confirmed. */
const SIGN_IN_WORDS: Record<ChatApp, string> = {
  whatsapp: "The Date phone has to be signed in to WhatsApp with this number. WhatsApp can run on two phones with one number.",
  zalo: "The Date phone has to be signed in to Zalo with this number.",
  viber: "The Date phone has to be signed in to Viber with this number. Viber's help says a phone can only be the main device.",
  text: "Texts go out from the Date phone, so this is the number of the SIM in it.",
  instagram: "The Date phone has to be signed in to Instagram with this username.",
  telegram: "The Date phone has to be signed in to Telegram with this username.",
}

/** An app's state in a word or two, on its row. */
function stateWords(app: ChatAppRow | undefined): { words: string; bad?: boolean } {
  if (!app) return { words: "Not set up" }
  if (app.stopped) return { words: "Stopped", bad: true }
  if (app.paused) return { words: "Paused" }
  if (isTesting(app)) return { words: "Testing" }
  if (app.testedAt) return { words: `Tested ${dayWords(app.testedAt)}` }
  return app.test?.status === "failed" ? { words: "The test did not work", bad: true } : { words: "Not tested" }
}

/**
 * Chat apps, beside each dating app's Rules (parts 6, 9, 11 and 21 of
 * "features/12"): the six apps, dragged into the member's order, each row
 * opening to its own settings, and Move at score.
 */
export function ChatAppsTab({
  data,
  store,
  open,
  onOpen,
  onChanged,
}: {
  data: DatingDashboard
  store: DatingSettingsStore
  /** The app whose settings show. */
  open: ChatApp | null
  onOpen: (app: ChatApp | null) => void
  /** An app was set up or a test asked for, so the dashboard reads again. */
  onChanged: () => void
}) {
  const sensors = useNavSensors()
  const { values, setMoving, commit } = store
  if (!values) return null
  const { chatAppOrder, moveAtScore } = values.you
  return (
    <>
      <PickGroup
        title="Your order"
        after={<GroupNote>Drag the app you like best to the top. After a yes, the AI suggests the first one with a number to give, and a new number is looked up in this order.</GroupNote>}
      >
        <DndContext
          id="date-chat-apps"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={(event: DragEndEvent) => {
            const moved = reorderByDrag(chatAppOrder, chatAppOrder, event)
            if (moved) setMoving({ chatAppOrder: moved }, "now")
          }}
        >
          <SortableContext items={chatAppOrder} strategy={verticalListSortingStrategy}>
            {chatAppOrder.map((app) => (
              <AppRow
                key={app}
                app={app}
                row={data.chatApps.find((item) => item.app === app)}
                rules={values.rules[app]}
                store={store}
                open={open === app}
                onToggle={() => onOpen(open === app ? null : app)}
                onChanged={onChanged}
              />
            ))}
          </SortableContext>
        </DndContext>
      </PickGroup>
      <PickGroup
        title="Suggesting the move"
        after={
          <GroupNote>
            After a yes to a date, the AI suggests one of these apps to a lead scored {moveAtScore} or more, once. It never does before a yes, and a lead with no score is asked about on the Chat tab. Move to in a lead's ⋮ always works.
          </GroupNote>
        }
      >
        <PickRow label="Move at score" value={`${moveAtScore} or more`}>
          <NumberField id="date-move-at-score" label="Suggest the move at this score or more" value={moveAtScore} min={0} max={100} onChange={(score) => setMoving({ moveAtScore: score })} onCommit={commit} />
        </PickRow>
      </PickGroup>
    </>
  )
}

function AppRow({
  app,
  row,
  rules,
  store,
  open,
  onToggle,
  onChanged,
}: {
  app: ChatApp
  /** Undefined until it is set up. */
  row: ChatAppRow | undefined
  rules: DatingRules | undefined
  store: DatingSettingsStore
  open: boolean
  onToggle: () => void
  onChanged: () => void
}) {
  const { attributes, listeners, setNodeRef, style } = useSortableRow(app, true)
  const [busy, setBusy] = React.useState<"set-up" | "test" | null>(null)
  const name = appName(app)
  const state = stateWords(row)

  async function run(what: "set-up" | "test", work: () => Promise<unknown>) {
    setBusy(what)
    dismissErrorToast()
    try {
      await work()
      onChanged()
      // A new app's Rules come with the settings.
      store.read()
    } catch (error) {
      showErrorToast(datingErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div ref={setNodeRef} style={style} className="bg-card">
      <Collapsible open={open} onOpenChange={onToggle} className="bg-muted/50">
        <div className="flex items-center">
          <span
            {...attributes}
            {...listeners}
            aria-label={`Move ${name}`}
            className={cn("flex min-h-11 w-8 shrink-0 cursor-grab items-center justify-center text-muted-foreground active:cursor-grabbing", focusRingInset)}
          >
            <GripVerticalIcon className="size-4" />
          </span>
          <CollapsibleTrigger asChild>
            <button type="button" className={cn("flex min-h-11 min-w-0 flex-1 items-center gap-2 py-2 pr-3 text-left text-sm hover:bg-muted", focusRingInset)}>
              <span className="shrink-0">{name}</span>
              <span className={cn("ml-auto min-w-0 truncate text-muted-foreground", state.bad && "text-destructive")}>{state.words}</span>
              <ChevronRightIcon className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} aria-hidden />
            </button>
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <div className="divide-y border-t bg-background">
            {row && rules ? (
              <>
                <TestRow row={row} busy={busy === "test"} onTest={(address) => void run("test", () => testChatAppNow(app, address))} />
                <GiveRow app={app} value={rules.giveAddress} onChange={(giveAddress) => store.setRules(app, { giveAddress })} onCommit={store.commit} />
                <ReplyRows id={`date-${app}`} values={rules} set={(patch, at) => store.setRules(app, patch, at)} commit={store.commit} openPair={store.openPair} />
                <MessageLimitRows id={`date-${app}`} values={rules} set={(patch, at) => store.setRules(app, patch, at)} commit={store.commit} />
              </>
            ) : (
              <div className="grid justify-items-start gap-2 p-3 text-sm text-muted-foreground">
                <p>
                  {row ? "Its Rules are being read." : `Install ${name} on the Date phone and sign in first. The phone opens it only for a lead's own chat, and never writes to a lead before you tested it.`}
                </p>
                {row ? null : (
                  <Button type="button" variant="outline" size="sm" disabled={busy === "set-up"} onClick={() => void run("set-up", () => setUpChatAppNow(app))}>
                    {busy === "set-up" ? <Loader2Icon className="animate-spin" /> : null}
                    Set up {name}
                  </Button>
                )}
              </div>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

/** Test it: one message to the member's own chat, read back (part 6). */
function TestRow({ row, busy, onTest }: { row: ChatAppRow; busy: boolean; onTest: (address: string) => void }) {
  const id = React.useId()
  const [address, setAddress] = React.useState(row.testAddress || row.giveAddress)
  const name = appName(row.app)
  const { by } = CHAT_APP_WORDS[row.app]
  return (
    <PickRow label="Test" value={row.testedAt ? `Tested ${dayWords(row.testedAt)}` : isTesting(row) ? "On the phone now" : "Not tested"} empty={!row.testedAt}>
      <p className="text-sm text-muted-foreground">{testWords(row) ?? `The phone sent your own ${name} a message and read it back.${row.buttonsOwed ? ` ${name} was updated since, so Date finds its buttons again before it writes to anybody.` : ""}`}</p>
      <div className="grid gap-2">
        <FieldLabel htmlFor={id} hint="Your own, on the phone in your pocket or the Date phone itself. The test message goes there.">
          {by === "number" ? "Your number" : `Your ${name} username`}
        </FieldLabel>
        <Input id={id} value={address} maxLength={120} autoComplete="off" placeholder={addressHint(row.app)} onChange={(event) => setAddress(event.target.value)} />
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        disabled={busy || isTesting(row)}
        onClick={() => (address.trim() ? onTest(address) : showErrorToast(`Type your own ${name} ${by} first.`))}
      >
        {busy || isTesting(row) ? <Loader2Icon className="animate-spin" /> : null}
        {row.testedAt ? "Test it again" : "Test it"}
      </Button>
    </PickRow>
  )
}

/** Number to give, or Username to give: the only one the AI may write in a chat (part 9; Tyler, 24 Dec 2026: "I choose"). */
function GiveRow({ app, value, onChange, onCommit }: { app: ChatApp; value: string; onChange: (address: string) => void; onCommit: () => void }) {
  const id = React.useId()
  const label = CHAT_APP_WORDS[app].by === "number" ? "Number to give" : "Username to give"
  const [typed, setTyped] = React.useState(value)
  const read = (text: string): string | Error => {
    if (!text.trim()) return ""
    try {
      return checkedAddress(app, text)
    } catch (error) {
      return error instanceof Error ? error : new Error(`That is not a ${appName(app)} ${CHAT_APP_WORDS[app].by}.`)
    }
  }
  const now = read(typed)
  return (
    <PickRow label={label} {...shortWords(value)}>
      <div className="grid gap-2">
        <FieldLabel htmlFor={id} hint="The only one the AI may write in a chat. Left empty, it never gives one out for this app.">
          {label}
        </FieldLabel>
        <Input
          id={id}
          value={typed}
          maxLength={80}
          autoComplete="off"
          placeholder={addressHint(app)}
          aria-invalid={now instanceof Error || undefined}
          onChange={(event) => {
            setTyped(event.target.value)
            const next = read(event.target.value)
            if (typeof next === "string") onChange(next)
          }}
          onBlur={() => (now instanceof Error ? showErrorToast(now.message) : onCommit())}
        />
        <p className="text-xs text-muted-foreground">{SIGN_IN_WORDS[app]}</p>
      </div>
    </PickRow>
  )
}
