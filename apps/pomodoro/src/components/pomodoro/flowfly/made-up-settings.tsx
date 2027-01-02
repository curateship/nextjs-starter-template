import * as React from "react"
import {
  ArrowDownToLineIcon,
  BotIcon,
  CaseLowerIcon,
  CircleDollarSignIcon,
  ClockIcon,
  DoorOpenIcon,
  GiftIcon,
  HandHeartIcon,
  HourglassIcon,
  MegaphoneOffIcon,
  MessageSquareTextIcon,
  MessagesSquareIcon,
  PauseIcon,
  PenLineIcon,
  RulerIcon,
  SmileIcon,
  SpellCheckIcon,
  TimerIcon,
  TrophyIcon,
  UserRoundCheckIcon,
  UsersIcon,
} from "lucide-react"
import { toast } from "sonner"

import { forgetMadeUpIds } from "@/components/pomodoro/admin-member-name"
import { BusyLabel } from "@/components/pomodoro/busy-label"
import type { SettingSave } from "@/components/pomodoro/flowfly/app-setting-saves"
import { CheckedField } from "@/components/pomodoro/flowfly/flowfly-forms"
import { BoxRow, NumberRow, PickRow, WordsRow } from "@/components/pomodoro/flowfly/setting-rows"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { MenuBand, MenuSwitchRow } from "@/components/shared/notes/menu-views"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { InlineError } from "@/components/ui/inline-error"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { NumberField } from "@/components/ui/number-field"
import { Textarea } from "@/components/ui/textarea"
import {
  getSimulatedErrorMessage,
  giveMadeUpMembersSharedFiles,
  loadSimulatedMembers,
  makeSimulatedMembersNow,
  previewSimulatedVoice,
  removeAllSimulatedMembers,
} from "@/lib/api/pomodoro/admin-simulated"
import { dollarsToCents } from "@/lib/crm/money"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import {
  REAL_ROOM_VISIT_MAX_SECONDS,
  SIMULATED_CHAT_CAP_MAX,
  SIMULATED_HOURS_FLOOR,
  SIMULATED_HOURS_MAX,
  SIMULATED_HOURS_STEP,
  SIMULATED_TARGET_MAX,
  VOICE_BRIEF_MAX,
  type AppSettingKey,
  type AppSettingValue,
} from "@/lib/pomodoro/app-settings"
import { dollars } from "@/lib/pomodoro/dollars"
import { showErrorToast } from "@/lib/toast/error-toast"

type Settings = { [K in AppSettingKey]: AppSettingValue<K> }

/** How often the count is read again while Make them now is going. */
const MAKING_POLL_MS = 3_000

/**
 * The made-up members (Tyler, 9 Oct 2026: "We just need real accounts that
 * mimic live activities."), in the left ⋮ under a back arrow. Every setting
 * saves itself; Make them now, Remove all, Preview and Give them files are
 * actions, and only Remove all asks first. See `workspace/docs/made-up-members.md`.
 */
export function MadeUpView({ settings, save, onLeave }: { settings: Settings; save: SettingSave; onLeave: () => void }) {
  const status = useLoad(loadSimulatedMembers, getSimulatedErrorMessage, { remember: "pomodoro-made-up" })
  const { data, setData } = status
  const making = data?.making ?? false
  const [asking, setAsking] = React.useState(false)
  const [make, makeBusy] = useAsyncAction(getSimulatedErrorMessage)
  const [remove, removeBusy] = useAsyncAction(getSimulatedErrorMessage)
  const accounts = settings["simulated.accounts"]

  // So the count climbs on screen while a batch is being made.
  React.useEffect(() => {
    if (!making) return
    let live = true
    const timer = setInterval(() => {
      loadSimulatedMembers().then(
        (next) => {
          if (live) setData(next)
        },
        () => undefined
      )
    }, MAKING_POLL_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [making, setData])

  const makeNow = () =>
    void make(async () => {
      // A number just typed is stored first, so the batch aims at it.
      if (!(await save.now("simulated.accounts", accounts))) return
      const result = await makeSimulatedMembersNow()
      setData(result)
      if (!result.queued) toast(`All ${result.target} are made already. Raise How many to make more.`)
    })

  if (asking)
    return (
      <QuestionView
        title="Remove all made-up members?"
        description={`Removes ${data?.made ?? "the"} made-up accounts and everything they did. Real members are untouched. A host with a real person in its room stays until they leave.`}
        confirmLabel="Remove all"
        busy={removeBusy}
        onLeave={() => setAsking(false)}
        onConfirm={() =>
          void remove(async () => {
            await removeAllSimulatedMembers()
            forgetMadeUpIds()
            setAsking(false)
            status.retry()
          })
        }
      />
    )

  return (
    <DropdownView
      title="Made-up members"
      tip="Ordinary-looking accounts that focus every day on a habit of their own, so the site never looks empty. Nobody can log in as one and none is ever emailed. Admin lists mark them Made up; members never see the mark."
      flush
      onLeave={onLeave}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (data?.made === 0) toast("There are no made-up members to remove.")
              else setAsking(true)
            }}
          >
            Remove all
          </Button>
          <Button type="button" size="sm" disabled={makeBusy} onClick={makeNow}>
            <BusyLabel busy={makeBusy} doing="Making them…">
              Make them now
            </BusyLabel>
          </Button>
        </>
      }
    >
      <div className="grid gap-1 p-3 text-sm" role="status">
        {status.error && !data ? (
          <ErrorRow message={status.error} onRetry={status.retry} />
        ) : !data ? (
          <LoadingRow label="Counting made-up members…" />
        ) : (
          <p>
            {making ? `${data.made} of ${data.target} made so far` : `${data.made} made${data.focusingNow ? `, ${data.focusingNow} focusing now` : ""}`}
            {data.leaving
              ? `. ${data.leaving} removed ${plural(data.leaving, "host is", "hosts are")} waiting for real people to leave ${plural(data.leaving, "its room", "their rooms")}`
              : ""}
          </p>
        )}
        {data?.fade && data.fade.to < data.fade.from ? (
          <p className="text-muted-foreground">
            Hours a day went from {hoursLabel(data.fade.from)} to {hoursLabel(data.fade.to)} on its own in the week of {data.fade.week}, because real
            members focused {data.fade.realHours} hours the week before.
          </p>
        ) : null}
        <p className="text-muted-foreground">A new account can take up to five minutes to show on Users.</p>
      </div>
      <HowManyBand settings={settings} save={save} />
      <WhatTheyDoBand settings={settings} save={save} />
      <VoiceBand voice={settings["simulated.voice"]} cents={settings["simulated.chatCap"].centsPerDay} save={save} />
      <ShareBand />
    </DropdownView>
  )
}

/** Every quarter hour Hours a day can be set to. */
const HOURS = Array.from({ length: (SIMULATED_HOURS_MAX - SIMULATED_HOURS_FLOOR) / SIMULATED_HOURS_STEP + 1 }, (_, index) => {
  const hours = SIMULATED_HOURS_FLOOR + index * SIMULATED_HOURS_STEP
  return { value: String(hours), label: hoursLabel(hours) }
})

/** "2h 45m" from 2.75, so a faded number reads as time. */
function hoursLabel(hours: number) {
  const whole = Math.floor(hours)
  const minutes = Math.round((hours - whole) * 60)
  return minutes ? `${whole}h ${minutes}m` : `${whole}h`
}

type Part = { settings: Settings; save: SettingSave }

function HowManyBand({ settings, save }: Part) {
  const accounts = settings["simulated.accounts"]
  const realFirst = settings["simulated.realFirst"]
  return (
    <MenuBand storageId="pomodoro-made-up-members" icon={<UsersIcon />} title="How many, how long">
      <MenuSwitchRow
        id="Pause everything"
        icon={<PauseIcon />}
        label="Pause everything"
        tip="No new sessions start and no new faces arrive. Sessions already running finish. Make them now still works. It outranks every switch under What they do."
        on={accounts.paused}
        onChange={(paused) => void save.now("simulated.accounts", { ...accounts, paused })}
      />
      <NumberRow
        icon={<BotIcon />}
        label="How many"
        tip="Below this, a new one arrives every three to five days. Lowering it never removes anybody."
        value={accounts.target}
        min={0}
        max={SIMULATED_TARGET_MAX}
        onChange={(target) => save.soon("simulated.accounts", { ...accounts, target })}
        onLeave={() => save.flush("simulated.accounts")}
      />
      <PickRow
        icon={<ClockIcon />}
        label="Hours a day"
        tip="The most any of them focuses in one day. At three, a real member who works hard can still reach the top. Lowered a quarter of an hour a week on its own once real members pass Fade after."
        options={HOURS}
        selected={String(accounts.hoursCap)}
        onPick={(hours) => void save.now("simulated.accounts", { ...accounts, hoursCap: Number(hours) })}
      />
      <NumberRow
        icon={<TrophyIcon />}
        label="Real members above"
        name="Keep real members above"
        tip="Hours a week. Once a real member on the leaderboard passes this, no made-up member's week is let past theirs. Nothing already focused is taken away."
        shown={`${realFirst.aboveHours}h a week`}
        value={realFirst.aboveHours}
        min={1}
        max={80}
        onChange={(aboveHours) => save.soon("simulated.realFirst", { ...realFirst, aboveHours })}
        onLeave={() => save.flush("simulated.realFirst")}
      />
      <NumberRow
        icon={<ArrowDownToLineIcon />}
        label="Fade after"
        tip="Hours a week, all real members together. Over this, Hours a day drops a quarter of an hour the week after, never under one hour."
        shown={`${realFirst.fadeAfterHours.toLocaleString()}h a week`}
        value={realFirst.fadeAfterHours}
        min={1}
        max={100_000}
        onChange={(fadeAfterHours) => save.soon("simulated.realFirst", { ...realFirst, fadeAfterHours })}
        onLeave={() => save.flush("simulated.realFirst")}
      />
    </MenuBand>
  )
}

/** The five behaviours, each its own switch. */
const BEHAVIOURS: { key: keyof AppSettingValue<"simulated.switches">; label: string; tip: string; icon: React.ReactNode }[] = [
  { key: "sessions", label: "Focus sessions", icon: <TimerIcon />, tip: "They start focus sessions on their working day. Off, nobody starts a new focus. Sessions already running finish." },
  { key: "rooms", label: "Rooms", icon: <DoorOpenIcon />, tip: "They open rooms and sit in them. Off, no room opens and nobody new sits in one. Open rooms run on and close as planned." },
  { key: "chat", label: "Chat", icon: <MessagesSquareIcon />, tip: "They talk in their rooms. Off, every room goes silent. Rooms keep running." },
  { key: "follows", label: "Follows and cheers", icon: <HandHeartIcon />, tip: "They follow and cheer one another and real members. Off, no new follows or cheers. Nothing already sent is taken back." },
  { key: "joinReal", label: "Visit real rooms", icon: <UserRoundCheckIcon />, tip: "They sit in a real member's public room for a while. Off, none of them walks into a real member's room. Those inside leave on time." },
]

function WhatTheyDoBand({ settings, save }: Part) {
  const switches = settings["simulated.switches"]
  return (
    <MenuBand storageId="pomodoro-made-up-switches" icon={<BotIcon />} title="What they do">
      {BEHAVIOURS.map(({ key, ...row }) => (
        <MenuSwitchRow key={key} id={row.label} {...row} on={switches[key]} onChange={(on) => void save.now("simulated.switches", { ...switches, [key]: on })} />
      ))}
      <VisitRow visit={settings["simulated.realRoomVisit"]} save={save} />
    </MenuBand>
  )
}

const BACKWARDS = "The soonest visit cannot be later than the latest."

/** The soonest and the latest a made-up member walks into a real room, together, because each is checked against the other. */
function VisitRow({ visit, save }: { visit: AppSettingValue<"simulated.realRoomVisit">; save: SettingSave }) {
  const [draft, setDraft] = React.useState(visit)
  const id = React.useId()
  const backwards = draft.minSeconds > draft.maxSeconds
  const change = (patch: Partial<typeof draft>) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    if (next.minSeconds > next.maxSeconds) save.refuse("simulated.realRoomVisit", BACKWARDS)
    else save.soon("simulated.realRoomVisit", next)
  }
  const flush = () => save.flush("simulated.realRoomVisit")
  return (
    <BoxRow
      icon={<HourglassIcon />}
      label="Visit after"
      value={`${visit.minSeconds} to ${visit.maxSeconds} sec`}
      onOpenChange={(open) => {
        if (open && !backwards) setDraft(visit)
      }}
      onLeave={flush}
    >
      <NumberField
        id={`${id}-min`}
        label="Soonest, seconds"
        hint="After a real member's public room opens before a made-up member walks in, and after the first before a second. Each visit is drawn between the soonest and the latest."
        value={draft.minSeconds}
        min={0}
        max={REAL_ROOM_VISIT_MAX_SECONDS}
        invalid={backwards}
        onChange={(minSeconds) => change({ minSeconds })}
        onCommit={flush}
      />
      <NumberField
        id={`${id}-max`}
        label="Latest, seconds"
        hint="The room must be waiting or on a break; during a focus the visitor waits for the break."
        value={draft.maxSeconds}
        min={0}
        max={REAL_ROOM_VISIT_MAX_SECONDS}
        invalid={backwards}
        onChange={(maxSeconds) => change({ maxSeconds })}
        onCommit={flush}
      />
      {backwards ? <InlineError>Not saved. {BACKWARDS}</InlineError> : null}
    </BoxRow>
  )
}

type Voice = AppSettingValue<"simulated.voice">

const CHATTINESS = [
  { value: "quiet", label: "Quiet: greetings and the odd reply", short: "Quiet" },
  { value: "normal", label: "Normal" },
  { value: "talkative", label: "Talkative: most breaks, every reply", short: "Talkative" },
]
const LENGTHS = [
  { value: "few", label: "A few words" },
  { value: "one", label: "One line" },
  { value: "two", label: "Two lines" },
]
const TYPOS = [
  { value: "off", label: "Never" },
  { value: "1in20", label: "One line in 20" },
  { value: "1in10", label: "One line in 10" },
]

const briefRefusal = (brief: string) => (brief.length > VOICE_BRIEF_MAX ? `It is ${brief.length - VOICE_BRIEF_MAX} characters too long.` : null)
const phrases = (text: string) =>
  text
    .split("\n")
    .map((phrase) => phrase.trim())
    .filter(Boolean)
    .slice(0, 100)
    .map((phrase) => phrase.slice(0, 80))

/**
 * How they sound in rooms (Tyler, 9 Oct 2026: "There should be options to
 * adjust how the ai sounds too so it doesnt sound like ai."). Preview writes
 * five lines with these values and sends them nowhere, and the rooms stay
 * silent until it has been clicked once.
 */
function VoiceBand({ voice, cents, save }: { voice: Voice; cents: number; save: SettingSave }) {
  const [preview, setPreview] = React.useState<Awaited<ReturnType<typeof previewSimulatedVoice>> | null>(null)
  const [run, busy] = useAsyncAction(getSimulatedErrorMessage)
  const pick = (patch: Partial<Voice>) => void save.now("simulated.voice", { ...voice, ...patch })
  const onLeave = () => save.flush("simulated.voice")
  return (
    <MenuBand
      storageId="pomodoro-made-up-voice"
      icon={<MessageSquareTextIcon />}
      title="How they sound"
      tip="The style every line in a room is written in, by Claude Haiku 4.5 when an Anthropic key is saved on Settings → AI, or from fixed lines when not. Rooms stay quiet until Preview has been clicked once."
    >
      <WordsRow
        icon={<PenLineIcon />}
        label="Style brief"
        tip="In your own words. Each account's own personality line, set on its record, is added to this."
        shown={voice.brief.trim() ? "Written" : null}
        value={voice.brief}
        refusal={briefRefusal}
        onChange={(brief) => {
          const refusal = briefRefusal(brief)
          if (refusal) save.refuse("simulated.voice", refusal)
          else save.soon("simulated.voice", { ...voice, brief })
        }}
        onLeave={onLeave}
      />
      <PickRow icon={<MessagesSquareIcon />} label="How often they talk" options={CHATTINESS} selected={voice.chattiness} onPick={(value) => pick({ chattiness: value as Voice["chattiness"] })} />
      <PickRow icon={<RulerIcon />} label="Line length" options={LENGTHS} selected={voice.length} onPick={(value) => pick({ length: value as Voice["length"] })} />
      <PickRow
        icon={<SpellCheckIcon />}
        label="Typos"
        tip="Two letters swapped in one word, never in a name."
        options={TYPOS}
        selected={voice.typo}
        onPick={(value) => pick({ typo: value as Voice["typo"] })}
      />
      <MenuSwitchRow
        id="All lowercase"
        icon={<CaseLowerIcon />}
        label="All lowercase"
        tip="On, every line they write in a room is in lower case."
        on={voice.lowercase}
        onChange={(lowercase) => pick({ lowercase })}
      />
      <MenuSwitchRow
        id="Emoji now and then"
        icon={<SmileIcon />}
        label="Emoji now and then"
        tip="Off, no line they write in a room has an emoji."
        on={voice.emoji}
        onChange={(emoji) => pick({ emoji })}
      />
      <WordsRow
        icon={<MegaphoneOffIcon />}
        label="Never say"
        tip={'One phrase per line, matched anywhere in a line, ignoring case. A line holding just "!" means no line may end with an exclamation mark. A line that says one of these is written again, then replaced by a fixed line.'}
        shown={voice.neverSay.length ? `${voice.neverSay.length} ${plural(voice.neverSay.length, "phrase")}` : null}
        value={voice.neverSay.join("\n")}
        onChange={(text) => save.soon("simulated.voice", { ...voice, neverSay: phrases(text) })}
        onLeave={onLeave}
      />
      <ChatLimitRow cents={cents} save={save} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 p-1.5">
        <Button type="button" variant="outline" size="sm" className="justify-self-end" disabled={busy} onClick={() => void run(async () => setPreview(await previewSimulatedVoice(voice)))}>
          <BusyLabel busy={busy} doing="Writing…">
            Preview
          </BusyLabel>
        </Button>
        {preview ? (
          <div className="grid gap-2 text-sm" aria-live="polite">
            {!preview.hasKey ? (
              <p className="text-muted-foreground">Add the Anthropic key on Settings → AI first. These are the fixed lines the rooms use without one.</p>
            ) : null}
            <p className="text-muted-foreground">As {preview.speaker}, sent to no room:</p>
            <ul className="grid gap-2">
              {preview.lines.map((row) => (
                <li key={row.kind} className="grid gap-0.5 border-b pb-2 last:border-b-0 last:pb-0">
                  <span className="text-xs text-muted-foreground">
                    {row.label}
                    {row.source === "fixed" && preview.hasKey ? " · fixed line, the written one failed the checks" : ""}
                  </span>
                  <span>{row.line ?? "Nothing passed the checks."}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </MenuBand>
  )
}

/** The daily limit, typed in dollars and stored in cents. */
function ChatLimitRow({ cents, save }: { cents: number; save: SettingSave }) {
  const [draft, setDraft] = React.useState((cents / 100).toFixed(2))
  const typed = dollarsToCents(draft)
  const problem = typed === null || typed < 0 || typed > SIMULATED_CHAT_CAP_MAX ? `Type an amount from $0 to ${dollars(SIMULATED_CHAT_CAP_MAX)}.` : null
  const id = React.useId()
  return (
    <BoxRow
      icon={<CircleDollarSignIcon />}
      label="Chat limit a day"
      value={dollars(cents)}
      onOpenChange={(open) => {
        if (open && !problem) setDraft((cents / 100).toFixed(2))
      }}
      onLeave={() => save.flush("simulated.chatCap")}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel
          htmlFor={id}
          hint="The most the room chat spends on AI lines between midnight and midnight UTC. Over it, every line is a fixed one until midnight. Preview is not counted."
        >
          Chat limit a day, dollars
        </FieldLabel>
        <Input
          id={id}
          inputMode="decimal"
          value={draft}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          onChange={(event) => {
            setDraft(event.target.value)
            const centsPerDay = dollarsToCents(event.target.value)
            if (centsPerDay !== null && centsPerDay >= 0 && centsPerDay <= SIMULATED_CHAT_CAP_MAX) save.soon("simulated.chatCap", { centsPerDay })
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") save.flush("simulated.chatCap")
          }}
        />
        {problem ? <InlineError id={`${id}-problem`}>Not saved. {problem}</InlineError> : null}
      </div>
    </BoxRow>
  )
}

/**
 * Pixabay links, one per line, each handed to one made-up member and shared at
 * once, so "Shared by members" never looks empty. An action, not a setting.
 */
function ShareBand() {
  const [text, setText] = React.useState("")
  const [problem, setProblem] = React.useState<string | null>(null)
  const [refused, setRefused] = React.useState<{ line: number; reason: string }[]>([])
  const [run, busy] = useAsyncAction(getSimulatedErrorMessage)
  const give = () => {
    const links = text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
    if (!links.length) return setProblem("Paste at least one Pixabay link, one per line.")
    void run(async () => {
      const result = await giveMadeUpMembersSharedFiles(links)
      setRefused(result.refused)
      if (result.added) setText("")
      else showErrorToast("None of those links could be used.")
    })
  }
  return (
    <MenuBand
      storageId="pomodoro-made-up-shares"
      icon={<GiftIcon />}
      title="Give them files to share"
      tip="Pixabay pictures and videos, free to use, each given to a made-up member and shared under their name. Up to 10 links at a time."
      form
    >
      <CheckedField label="Pixabay links, one per line" problem={problem}>
        {(field) => (
          <Textarea
            {...field}
            value={text}
            disabled={busy}
            placeholder="https://pixabay.com/videos/rain-window-…"
            onChange={(event) => {
              setText(event.target.value)
              setProblem(null)
              setRefused([])
            }}
          />
        )}
      </CheckedField>
      {refused.length ? (
        <InlineError>
          <ul className="grid gap-1">
            {refused.map((line) => (
              <li key={line.line}>
                Line {line.line} {line.reason}.
              </li>
            ))}
          </ul>
        </InlineError>
      ) : null}
      <Button type="button" variant="outline" size="sm" className="justify-self-end" disabled={busy} onClick={give}>
        <BusyLabel busy={busy} doing="Giving them out…">
          Give them files
        </BusyLabel>
      </Button>
    </MenuBand>
  )
}
