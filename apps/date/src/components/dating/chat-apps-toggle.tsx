import * as React from "react"
import { closestCenter, DndContext, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CheckCheckIcon, GripVerticalIcon, Loader2Icon, MessagesSquareIcon, PhoneIcon, TargetIcon } from "lucide-react"
import { formatRecentDay } from "@/lib/format/format-time"

import { reorderByDrag, useNavSensors, useSortableRow } from "@/components/settings/nav-editor-shared"
import { BoxProblem } from "@/components/shared/box-problem"
import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuBand, MenuViewRow } from "@/components/shared/notes/menu-views"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { NumberField } from "@/components/ui/number-field"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { setUpChatAppNow, testChatAppNow } from "@/lib/api/dating/moves"
import { checkedAddress } from "@/lib/dating/chat-address"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, CHAT_APP_WORDS, CHAT_APPS, type ChatApp } from "@/lib/dating/options"
import type { DatingRules } from "@/lib/dating/settings"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

import { addressHint, isTesting, testWords, type ChatAppRow } from "./chat-app-words"
import { PauseRow, type Changed } from "./pause-row"
import { appRow, FieldRow, MessageLimitRows, NearlyFull, ReplyRows, shortWords } from "./settings-rows"
import type { DatingSettingsStore } from "./use-dating-settings"
import { SettingsWaiting } from "./you-tab"

/** What the Date phone needs for each app, in the box where the number is typed. Only what is known: Zalo's and texting's own limits are not confirmed. */
const SIGN_IN_WORDS: Record<ChatApp, string> = {
  whatsapp: "The Date phone has to be signed in to WhatsApp with this number. WhatsApp can run on two phones with one number.",
  zalo: "The Date phone has to be signed in to Zalo with this number.",
  viber: "The Date phone has to be signed in to Viber with this number. Viber's help says a phone can only be the main device.",
  text: "Texts go out from the Date phone, so this is the number of the SIM in it.",
  instagram: "The Date phone has to be signed in to Instagram with this username.",
  telegram: "The Date phone has to be signed in to Telegram with this username.",
}

const MAX_TEST_ADDRESS = 120
const MAX_GIVE_ADDRESS = 80

/** An app's state in a word or two, on its row. */
function stateWords(app: ChatAppRow | undefined): { words: string; bad?: boolean } {
  if (!app) return { words: "Not set up" }
  if (app.stopped) return { words: "Stopped", bad: true }
  if (app.paused) return { words: "Paused" }
  if (isTesting(app)) return { words: "Testing" }
  if (app.testedAt) return { words: `Tested ${formatRecentDay(app.testedAt)}` }
  return app.test?.status === "failed" ? { words: "The test did not work", bad: true } : { words: "Not tested" }
}

/** What opens the toggle itself, from outside the ⋮. */
export const CHAT_APPS_TOGGLE = "date-chat-apps"

/**
 * The Chat apps toggle in Settings (parts 6, 9, 11 and 21 of "features/12"):
 * the six apps, dragged into the member's order, and Move at score. An app's
 * row opens everything about it.
 */
export function ChatAppsToggle({
  data,
  store,
  asked,
  atTop,
  onAskedOpened,
  onChanged,
}: {
  data: DatingDashboard
  store: DatingSettingsStore
  /** Something outside the ⋮ asked for it, or for one of its apps. */
  asked: boolean
  /** It asked for the toggle and no app. */
  atTop: boolean
  onAskedOpened: () => void
  /** An app was set up or a test asked for, so the dashboard reads again. */
  onChanged: Changed
}) {
  const sensors = useNavSensors()
  const rowsRef = React.useRef<HTMLDivElement>(null)
  const { values, setMoving, commit } = store
  React.useEffect(() => {
    if (!atTop) return
    // A frame later, once the toggle has unfolded.
    requestAnimationFrame(() => rowsRef.current?.scrollIntoView?.({ block: "nearest" }))
    onAskedOpened()
  }, [atTop, onAskedOpened])
  // The usual order until theirs is read.
  const order = values?.you.chatAppOrder ?? CHAT_APPS
  const moveAtScore = values?.you.moveAtScore
  return (
    <MenuBand
      storageId="date-chat-apps-order"
      icon={<MessagesSquareIcon />}
      title="Chat apps"
      tip="Drag the app you like best to the top. After a yes, the AI suggests the first one with a number to give, and a new number is looked up in this order."
      openWhen={asked}
    >
      <div ref={rowsRef} className="grid">
        <DndContext
          id="date-chat-apps"
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={(event: DragEndEvent) => {
            const moved = values && reorderByDrag(values.you.chatAppOrder, values.you.chatAppOrder, event)
            if (moved) setMoving({ chatAppOrder: moved }, "now")
          }}
        >
          <SortableContext items={[...order]} strategy={verticalListSortingStrategy}>
            {order.map((app) => (
              <ChatAppListRow key={app} app={app} row={data.chatApps.find((item) => item.app === app)} store={store} onChanged={onChanged} />
            ))}
          </SortableContext>
        </DndContext>
        <FieldRow
          id="date-chat-apps move-at"
          icon={<TargetIcon />}
          label="Move at score"
          title="Suggest the move at this score or more"
          value={moveAtScore === undefined ? "" : `${moveAtScore} or more`}
          disabled={moveAtScore === undefined}
          tip="After a yes to a date, the AI suggests one of these apps to a lead with this score or more, once. It never does before a yes, and a lead with no score is asked about on the Chat tab. Move to on a lead always works."
        >
          {moveAtScore === undefined ? null : (
            <NumberField
              id="date-move-at-score"
              label="Suggest the move at this score or more"
              labelClassName="sr-only"
              value={moveAtScore}
              min={0}
              max={100}
              onChange={(score) => setMoving({ moveAtScore: score })}
              onCommit={commit}
            />
          )}
        </FieldRow>
      </div>
    </MenuBand>
  )
}

/** One app's row. Its grip stands where every other row has its icon, so the names line up. */
function ChatAppListRow({ app, row, store, onChanged }: { app: ChatApp; row: ChatAppRow | undefined; store: DatingSettingsStore; onChanged: Changed }) {
  const { attributes, listeners, setNodeRef, style } = useSortableRow(app, true)
  const state = stateWords(row)
  return (
    <div ref={setNodeRef} style={style} className="relative [&:hover>button]:bg-accent">
      <span
        {...attributes}
        {...listeners}
        aria-label={`Move ${appName(app)}`}
        className={cn("absolute inset-y-0 left-0 grid w-7 cursor-grab touch-none place-items-center rounded-md text-muted-foreground active:cursor-grabbing", focusRingInset)}
      >
        <GripVerticalIcon className="size-4" />
      </span>
      <MenuViewRow
        id={appRow(app)}
        icon={null}
        label={appName(app)}
        value={<span className={state.bad ? "text-destructive" : undefined}>{state.words}</span>}
        empty={!row}
        view={(leave) => <ChatAppView app={app} row={row} store={store} onLeave={leave} onChanged={onChanged} />}
      />
    </div>
  )
}

/** Everything about one chat app, or Set up while it is not used yet. */
function ChatAppView({
  app,
  row,
  store,
  onLeave,
  onChanged,
}: {
  app: ChatApp
  /** Undefined until it is set up. */
  row: ChatAppRow | undefined
  store: DatingSettingsStore
  onLeave: () => void
  onChanged: Changed
}) {
  const [run, busy] = useAsyncAction(datingErrorMessage)
  const rules = store.values?.rules[app]
  const name = appName(app)
  const act = (work: () => Promise<unknown>) =>
    void run(async () => {
      await work()
      void onChanged()
      // A new app's rules come with the settings.
      store.read()
    })
  const set = (patch: Partial<DatingRules>, at?: "now" | "soon") => store.setRules(app, patch, at)
  return (
    <DropdownView
      flush
      title={name}
      onLeave={onLeave}
      footer={
        row ? undefined : (
          <Button type="button" size="sm" disabled={busy} onClick={() => act(() => setUpChatAppNow(app))}>
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            Set up {name}
          </Button>
        )
      }
    >
      {row && rules ? (
        <div className="grid p-1.5">
          <PauseRow what={app} paused={row.paused} until={row.pausedUntil} onChanged={onChanged} />
          <TestRow row={row} busy={busy} onTest={(address) => act(() => testChatAppNow(app, address))} />
          <GiveRow app={app} value={rules.giveAddress} onChange={(giveAddress) => set({ giveAddress })} onCommit={store.commit} />
          <ReplyRows id={`date-${app}`} values={rules} set={set} commit={store.commit} openPair={store.openPair} />
          <MessageLimitRows id={`date-${app}`} values={rules} set={set} commit={store.commit} />
        </div>
      ) : row ? (
        <SettingsWaiting error={store.error} onRetry={store.read} />
      ) : (
        <p className="p-3 text-sm text-muted-foreground">Install {name} on the Date phone and sign in first. The phone opens it only for a lead's own chat, and never writes to a lead before you tested it.</p>
      )}
    </DropdownView>
  )
}

/** Test it: one message to the member's own chat, read back (part 6). */
function TestRow({ row, busy, onTest }: { row: ChatAppRow; busy: boolean; onTest: (address: string) => void }) {
  const id = React.useId()
  const box = React.useRef<HTMLInputElement>(null)
  const [address, setAddress] = React.useState(row.testAddress || row.giveAddress)
  const [missing, setMissing] = React.useState(false)
  const name = appName(row.app)
  const { by } = CHAT_APP_WORDS[row.app]
  return (
    <FieldRow
      id={`date-${row.app}-test`}
      icon={<CheckCheckIcon />}
      label="Test"
      title={`Test ${name}`}
      value={row.testedAt ? `Tested ${formatRecentDay(row.testedAt)}` : isTesting(row) ? "On the phone now" : "Not tested"}
      empty={!row.testedAt}
      footer={
        <Button
          type="button"
          size="sm"
          disabled={busy || isTesting(row)}
          onClick={() => {
            setMissing(!address.trim())
            if (address.trim()) onTest(address)
            else box.current?.focus()
          }}
        >
          {busy || isTesting(row) ? <Loader2Icon className="animate-spin" /> : null}
          {row.testedAt ? "Test it again" : "Test it"}
        </Button>
      }
    >
      <p className="text-sm text-muted-foreground">
        {testWords(row) ?? `The phone sent your own ${name} a message and read it back.${row.buttonsOwed ? ` ${name} was updated since, so Date finds its buttons again before it writes to anybody.` : ""}`}
      </p>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={id} hint="Your own, on the phone in your pocket or the Date phone itself. The test message goes there.">
            {by === "number" ? "Your number" : `Your ${name} username`}
          </FieldLabel>
          <NearlyFull value={address} max={MAX_TEST_ADDRESS} />
        </div>
        <Input
          ref={box}
          id={id}
          value={address}
          maxLength={MAX_TEST_ADDRESS}
          autoComplete="off"
          placeholder={addressHint(row.app)}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? `${id}-problem` : undefined}
          onChange={(event) => {
            setAddress(event.target.value)
            setMissing(false)
          }}
        />
        <BoxProblem id={id} words={missing ? `Type your own ${name} ${by} first.` : undefined} />
      </div>
    </FieldRow>
  )
}

/** Number to give, or Username to give: the only one the AI may write in a chat (part 9; Tyler, 24 Dec 2026: "I choose"). */
function GiveRow({ app, value, onChange, onCommit }: { app: ChatApp; value: string; onChange: (address: string) => void; onCommit: () => void }) {
  const id = React.useId()
  const label = CHAT_APP_WORDS[app].by === "number" ? "Number to give" : "Username to give"
  const [typed, setTyped] = React.useState(value)
  const [left, setLeft] = React.useState(false)
  const read = (text: string): string | Error => {
    if (!text.trim()) return ""
    try {
      return checkedAddress(app, text)
    } catch (error) {
      return error instanceof Error ? error : new Error(`That is not a ${appName(app)} ${CHAT_APP_WORDS[app].by}.`)
    }
  }
  const now = read(typed)
  const wrong = left && now instanceof Error ? now.message : undefined
  return (
    <FieldRow id={`date-${app}-give`} icon={<PhoneIcon />} label={label} {...shortWords(value)} tip="The only one the AI may write in a chat. Left empty, it never gives one out for this app.">
      <div className="grid gap-2">
        <NearlyFull value={typed} max={MAX_GIVE_ADDRESS} />
        <Input
          id={id}
          aria-label={label}
          value={typed}
          maxLength={MAX_GIVE_ADDRESS}
          autoComplete="off"
          placeholder={addressHint(app)}
          aria-invalid={wrong !== undefined || undefined}
          aria-describedby={wrong ? `${id}-problem` : undefined}
          onChange={(event) => {
            setTyped(event.target.value)
            setLeft(false)
            const next = read(event.target.value)
            if (typeof next === "string") onChange(next)
          }}
          onBlur={() => {
            setLeft(true)
            if (!(now instanceof Error)) onCommit()
          }}
        />
        <BoxProblem id={id} words={wrong && `${wrong}${value ? " The last right one is still in use." : ""}`} />
        <p className="text-xs text-muted-foreground">{SIGN_IN_WORDS[app]}</p>
      </div>
    </FieldRow>
  )
}
