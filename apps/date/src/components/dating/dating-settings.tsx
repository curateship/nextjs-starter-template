import * as React from "react"
import { CalendarPlusIcon, CalendarX2Icon, Loader2Icon, MessageCircleIcon, PlusIcon, XIcon } from "lucide-react"

import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { PickGroup, PickMenuRow, PickRow, RowButton } from "@/components/shared/notes/pick-rows"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { NumberField } from "@/components/ui/number-field"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { disconnectGoogleCalendar, dropLearned, learnFromAgain, loadGoogleCalendar, loadLearnedMessages, type CalendarConnection, type LearnedMessage } from "@/lib/api/dating/chats"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { loadDatingSettings, saveDatingRulesNow, saveDatingYouNow, saveMovingNow, savePauseSwipingNow, saveSpendCapNow, type DatingSettingsRead } from "@/lib/api/dating/settings"
import { AFTERNOON_DAYS, clockWords } from "@/lib/dating/date-slots"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, FACEBOOK_PACE, isChatApp, type AnyApp, type ChatApp, type DatingApp } from "@/lib/dating/options"
import { hourWords } from "@/lib/dating/phone-clock"
import {
  DATING_STYLES,
  DATING_STYLE_WORDS,
  datingRulesProblem,
  datingYouProblem,
  hourWindowsOverlap,
  knownPeopleText,
  MAX_BUSY_TIMES,
  MAX_EXAMPLES,
  MAX_NEVER_WORDS,
  MAX_USUAL_PLACES,
  parseKnownPeople,
  parseLines,
  swipeWindows,
  swipeWindowWords,
  WEEK_FROM_MONDAY,
  WEEKDAY_WORDS,
  type BusyTime,
  type DatingMemberSettings,
  type DatingRules,
  type DatingStyle,
  type DatingYou,
  type ReadLines,
} from "@/lib/dating/settings"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

import { ChatAppsTab } from "./chat-apps-tab"
import { GroupNote, HOURS, MessageLimitRows, PairBox, ReplyRows, shortWords, SwitchRow } from "./settings-rows"
import { TryVoiceDialog } from "./try-voice-dialog"
import { useOnClose } from "./use-on-close"

/**
 * The Dating settings, as tabs of the left page's ⋮ (task
 * "features/07-three-panel-design", Tyler, 18 Nov 2026: "THe left panel cog
 * needs to be changed to a 3 dot dropdown and the modal needs to be a
 * dropdown with the new dropdown ui"). You is typed once and used on every
 * app, the AI spend cap is one across them all, and each app has Rules of its
 * own (Tyler, 23 Dec 2026: "You once, Rules per app").
 *
 * Every field is a grouped row, as every settings ⋮ in the design is: a short
 * list of choices drops from its row, and a typed value opens a small box.
 * Every change saves by itself: typing 700ms after the last key or when the
 * box closes, a switch or a pick at once. Two numbers that have to fit each
 * other are checked when their box closes. The page header says Saving…, Saved
 * or Not saved. Tyler's choices of 17 Oct 2026 are the defaults.
 */

/** Typing waits this long after the last key, the same as the shell's own Settings. */
const SAVE_DELAY_MS = 700

/** What the Rules tab shows under the cap: a dating app's own, or the chat apps'. A chat app's name opens it at that app. */
export type RulesTab = AnyApp | "chat-apps"

/** What is saved by itself: You, the cap, Pause swiping at, the chat apps' order with Move at score, or one app's Rules. */
type Part = "you" | "cap" | "pause" | "moving" | AnyApp

/** The boxes with one entry a line, where a line can be wrong. */
type TypedList = "knownPeople" | "neverWords" | "usualPlaces"

function partProblem(part: Part, values: DatingSettingsRead): string | null {
  if (part === "cap" || part === "pause" || part === "moving") return null
  if (part === "you") return datingYouProblem(values.you)
  const rules = values.rules[part]
  return rules ? datingRulesProblem(rules) : null
}

async function savePart(part: Part, values: DatingSettingsRead): Promise<unknown> {
  if (part === "you") return saveDatingYouNow(values.you)
  if (part === "cap") return saveSpendCapNow(values.you.spendCapDollars)
  if (part === "pause") return savePauseSwipingNow(values.you.pauseSwipingAt)
  if (part === "moving") return saveMovingNow({ chatAppOrder: values.you.chatAppOrder, moveAtScore: values.you.moveAtScore })
  const rules = values.rules[part]
  return rules ? saveDatingRulesNow(part, rules) : undefined
}

/**
 * The Dating settings, held by the left panel for as long as the dashboard
 * shows, so moving between the ⋮'s tabs draws at once. Each opening of a tab
 * reads them again behind what is drawn, since an answer to the AI's question
 * is added to About me from a chat; a change made meanwhile wins. You, the
 * cap and each app's Rules are saved apart, each after its own wait, and a
 * save still waiting when the dashboard is left goes then.
 */
export function useDatingSettings() {
  const [values, setValues] = React.useState<DatingSettingsRead | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const setSaveStatus = useReportedSaveStatus()
  const latest = React.useRef<DatingSettingsRead | null>(null)
  const waiting = React.useRef(new Map<Part, ReturnType<typeof setTimeout>>())
  /** What is changed here and not saved yet: waiting, on its way, or refused. A read never writes over it. */
  const unsaved = React.useRef(new Set<Part>())
  /** Goes up with every change, so a read knows one was made while it was on its way. */
  const changes = React.useRef(0)
  /** A box with two numbers that have to fit each other is open, and what did not fit yet when it was to be saved. */
  const pairOpen = React.useRef(false)
  const unfit = React.useRef(new Set<Part>())
  const [typedLists, setTypedLists] = React.useState<Partial<Record<TypedList, string>>>({})

  const read = React.useCallback(() => {
    if (unsaved.current.size) return
    const before = changes.current
    setError(null)
    loadDatingSettings().then(
      (next) => {
        if (changes.current !== before) return
        latest.current = next
        setValues(next)
      },
      (failure: unknown) => {
        if (!latest.current) setError(datingErrorMessage(failure))
      }
    )
  }, [])

  React.useEffect(() => {
    const timers = waiting.current
    return () => {
      for (const [part, timer] of timers) {
        clearTimeout(timer)
        if (latest.current) void savePart(part, latest.current).catch(() => {})
      }
      timers.clear()
    }
  }, [])

  const save = React.useCallback(async (part: Part) => {
    clearTimeout(waiting.current.get(part))
    waiting.current.delete(part)
    unfit.current.delete(part)
    if (!latest.current) return
    const problem = partProblem(part, latest.current)
    if (problem && pairOpen.current) {
      unfit.current.add(part)
      return
    }
    if (problem) {
      setSaveStatus({ blocked: problem })
      showErrorToast(problem)
      return
    }
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      await savePart(part, latest.current)
      if (!waiting.current.has(part)) unsaved.current.delete(part)
      setSaveStatus("saved")
    } catch (failure) {
      const words = datingErrorMessage(failure)
      setSaveStatus({ blocked: words })
      showErrorToast(words)
    }
  }, [setSaveStatus])

  /** For the box of two numbers: they are left alone while it is open, and checked when it closes. */
  const openPair = React.useCallback(() => {
    pairOpen.current = true
    return () => {
      pairOpen.current = false
      for (const part of unfit.current) void save(part)
    }
  }, [save])

  function change(part: Part, next: DatingSettingsRead, at: "now" | "soon") {
    changes.current += 1
    unsaved.current.add(part)
    latest.current = next
    setValues(next)
    clearTimeout(waiting.current.get(part))
    if (at === "now") void save(part)
    else waiting.current.set(part, setTimeout(() => void save(part), SAVE_DELAY_MS))
  }

  return {
    values,
    error,
    read,
    setYou: (patch: Partial<DatingYou>, at: "now" | "soon" = "soon") => {
      if (latest.current) change("you", { ...latest.current, you: { ...latest.current.you, ...patch } }, at)
    },
    setCap: (spendCapDollars: number) => {
      if (latest.current) change("cap", { ...latest.current, you: { ...latest.current.you, spendCapDollars } }, "soon")
    },
    setPause: (pauseSwipingAt: number | null) => {
      if (latest.current) change("pause", { ...latest.current, you: { ...latest.current.you, pauseSwipingAt } }, "soon")
    },
    setMoving: (patch: Partial<Pick<DatingMemberSettings, "chatAppOrder" | "moveAtScore">>, at: "now" | "soon" = "soon") => {
      if (latest.current) change("moving", { ...latest.current, you: { ...latest.current.you, ...patch } }, at)
    },
    setRules: (app: AnyApp, patch: Partial<DatingRules>, at: "now" | "soon" = "soon") => {
      const rules = latest.current?.rules[app]
      if (latest.current && rules) change(app, { ...latest.current, rules: { ...latest.current.rules, [app]: { ...rules, ...patch } } }, at)
    },
    /** A field was left: what waits is saved now. */
    commit: () => {
      for (const part of [...waiting.current.keys()]) void save(part)
    },
    openPair,
    /** What was typed in a box of lines and is still wrong, kept for as long as the dashboard shows. */
    typedList: (list: TypedList) => ({
      held: typedLists[list],
      onHold: (text: string | undefined) => setTypedLists((now) => (now[list] === text ? now : { ...now, [list]: text })),
    }),
  }
}

export type DatingSettingsStore = ReturnType<typeof useDatingSettings>

/** Reads the settings again as a tab that shows them opens. */
function useReadOnOpen(read: () => void) {
  React.useEffect(() => read(), [read])
}

/** What a tab shows while the settings are read, or when they could not be. */
function Waiting({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return error ? <ErrorRow message={error} onRetry={onRetry} /> : <LoadingRow label="Reading your Dating settings" />
}

/**
 * The You tab: what the AI is told about the member, the voice it writes in,
 * and who they are looking for. Typed once, for every app.
 */
export function DatingYouTab({ store }: { store: DatingSettingsStore }) {
  const { error, read, setYou, commit, typedList } = store
  const [trying, setTrying] = React.useState(false)
  useReadOnOpen(read)
  const values = store.values?.you
  if (!values) return <Waiting error={error} onRetry={read} />
  const examples = Array.from({ length: MAX_EXAMPLES }, (_, index) => values.examples[index] ?? "")
  const written = examples.filter((example) => example.trim()).length
  return (
    <div className="grid gap-3 p-3">
      <PickGroup title="About you" after={<GroupNote>Typed once and used on every app. The AI uses only these facts about you, and never makes one up.</GroupNote>}>
        <PickRow label="About me" {...shortWords(values.aboutMe)}>
          <div className="grid gap-2">
            <FieldLabel htmlFor="date-about-me" hint="Your job, where you live, what you like doing. Answers to the AI's questions are added here too.">
              About me
            </FieldLabel>
            <Textarea id="date-about-me" rows={4} value={values.aboutMe} onChange={(event) => setYou({ aboutMe: event.target.value })} onBlur={commit} />
          </div>
        </PickRow>
        <PickRow label="Example messages" value={written ? `${written} of ${MAX_EXAMPLES}` : "None"} empty={!written}>
          <div className="grid gap-2">
            <FieldLabel htmlFor="date-example-0" hint="Three to five messages you have sent, as you wrote them. The AI matches their length, capitals and emoji.">
              Your example messages
            </FieldLabel>
            {examples.map((example, index) => (
              <Textarea
                key={index}
                id={`date-example-${index}`}
                rows={1}
                aria-label={`Example message ${index + 1}`}
                value={example}
                onChange={(event) => {
                  const next = [...examples]
                  next[index] = event.target.value
                  setYou({ examples: next })
                }}
                onBlur={commit}
              />
            ))}
          </div>
        </PickRow>
        <SwitchRow
          id="date-learn-from-sends"
          label="Learn from my last 10 sends"
          checked={values.learnFromSends}
          onCheckedChange={(on) => setYou({ learnFromSends: on }, "now")}
        />
        {values.learnFromSends ? <LearnedFromRow /> : null}
        <PickMenuRow
          label="Style"
          value={DATING_STYLE_WORDS[values.style]}
          options={DATING_STYLES.map((style) => ({ value: style, label: DATING_STYLE_WORDS[style] }))}
          selected={values.style}
          onPick={(style) => setYou({ style: style as DatingStyle }, "now")}
        />
        <PickRow label="Words the AI never uses" {...shortWords(values.neverWords.join(", "))}>
          <ListField
            id="date-never-words"
            label="Words the AI never uses"
            hint={`One a line, ${MAX_NEVER_WORDS} at most, a word or a few together. A draft that still holds one is written again.`}
            placeholder="haha"
            saved={values.neverWords.join("\n")}
            {...typedList("neverWords")}
            parse={(text) => parseLines(text, { max: MAX_NEVER_WORDS, longest: 60, what: "words or phrases" })}
            onChange={(neverWords) => setYou({ neverWords })}
            onCommit={commit}
          />
        </PickRow>
        <SwitchRow
          id="date-look-at-photos"
          label="The AI looks at photos they send"
          checked={values.lookAtPhotos}
          onCheckedChange={(on) => setYou({ lookAtPhotos: on }, "now")}
        />
        <RowButton label="Try your voice" value={<MessageCircleIcon className="size-4" aria-hidden />} open={trying} onClick={() => setTrying(true)} />
      </PickGroup>
      <TryVoiceDialog open={trying} onClose={() => setTrying(false)} />
      <PickGroup title="Busy hours" after={<GroupNote>Inside these hours an automatic reply waits twice as long as it would have.</GroupNote>}>
        <BusyTimesRows times={values.busyTimes} onChange={(busyTimes) => setYou({ busyTimes }, "now")} />
      </PickGroup>
      <PickGroup
        title="Dates"
        after={<GroupNote>Once they said yes to a date, the AI offers two of these times and one of your places, and other times twice at most when they can't make it. A draft that names a day always waits for your Send, and only you set the time.</GroupNote>}
      >
        <PickRow label="Free evenings" value={values.freeEvenings.length === 7 ? "Every evening" : dayNames(values.freeEvenings)} empty={!values.freeEvenings.length}>
          <DayTicks id="date-evening" label="Evenings you are free" days={WEEK_FROM_MONDAY} ticked={values.freeEvenings} onChange={(freeEvenings) => setYou({ freeEvenings }, "now")} />
        </PickRow>
        <TimeRow
          id="date-usual-evening"
          label="Usual evening time"
          hint="The AI offers an evening with this time. Empty, it says the evening alone."
          value={values.usualEveningTime}
          onOpen={store.openPair}
          onChange={(usualEveningTime, at) => setYou({ usualEveningTime }, at)}
        />
        <PickRow label="Free afternoons" value={dayNames(values.freeAfternoons)} empty={!values.freeAfternoons.length}>
          <DayTicks id="date-afternoon" label="Afternoons you are free" days={AFTERNOON_DAYS} ticked={values.freeAfternoons} onChange={(freeAfternoons) => setYou({ freeAfternoons }, "now")} />
        </PickRow>
        <TimeRow
          id="date-usual-afternoon"
          label="Usual afternoon time"
          hint="The AI offers an afternoon with this time. Empty, it says the afternoon alone."
          value={values.usualAfternoonTime}
          onOpen={store.openPair}
          onChange={(usualAfternoonTime, at) => setYou({ usualAfternoonTime }, at)}
        />
        <PickRow label="Usual places" {...shortWords(values.usualPlaces.join(", "))}>
          <ListField
            id="date-usual-places"
            label="Usual places"
            hint={`One a line, ${MAX_USUAL_PLACES} at most: the name, a comma, then a few words about it. The AI picks the one that suits what they told you, and all of them are there to pick when you set a date's time.`}
            placeholder="Bar Lucca, wine, quiet"
            saved={values.usualPlaces.join("\n")}
            {...typedList("usualPlaces")}
            parse={(text) => parseLines(text, { max: MAX_USUAL_PLACES, longest: 120, what: "places" })}
            onChange={(usualPlaces) => setYou({ usualPlaces })}
            onCommit={commit}
          />
        </PickRow>
        <PickRow label="Dates a week" value={values.datesPerWeek === null ? "No limit" : String(values.datesPerWeek)} empty={values.datesPerWeek === null}>
          <LimitField
            id="date-dates-week"
            label="Dates a week"
            hint="With this many dates set in the next 7 days, the AI suggests no new one. A yes already given goes on."
            max={14}
            value={values.datesPerWeek}
            onChange={(datesPerWeek) => setYou({ datesPerWeek })}
            onCommit={commit}
          />
        </PickRow>
      </PickGroup>
      <PickGroup
        title="Who you are looking for"
        after={
          <GroupNote>
            {values.lookingFor.trim() ? null : <span className="text-destructive">Swiping can't start while Looking for is empty. </span>}
            The AI scores each card out of 100 against this, and a card outside the ages is always passed. The phone copies the ages and distance into each app's own settings.
          </GroupNote>
        }
      >
        <PickRow label="Looking for" {...shortWords(values.lookingFor)}>
          <div className="grid gap-2">
            <FieldLabel htmlFor="date-looking-for">Looking for</FieldLabel>
            <Textarea id="date-looking-for" rows={4} value={values.lookingFor} onChange={(event) => setYou({ lookingFor: event.target.value })} onBlur={commit} />
          </div>
        </PickRow>
        <PickRow label="Dealbreakers" {...shortWords(values.dealbreakers)}>
          <div className="grid gap-2">
            <FieldLabel htmlFor="date-dealbreakers" hint="A card that clearly hits one of these is always passed, whatever its score.">
              Dealbreakers
            </FieldLabel>
            <Textarea id="date-dealbreakers" rows={4} value={values.dealbreakers} onChange={(event) => setYou({ dealbreakers: event.target.value })} onBlur={commit} />
          </div>
        </PickRow>
        <PickRow label="Ages" value={`${values.ageMin} to ${values.ageMax}`}>
          <PairBox onOpen={store.openPair}>
            <NumberField id="date-age-min" label="Youngest" value={values.ageMin} min={18} max={99} onChange={(value) => setYou({ ageMin: value })} onCommit={commit} />
            <NumberField id="date-age-max" label="Oldest" value={values.ageMax} min={18} max={99} onChange={(value) => setYou({ ageMax: value })} onCommit={commit} />
          </PairBox>
        </PickRow>
        <PickRow label="Furthest away" value={`${values.maxDistanceKm} km`}>
          <NumberField
            id="date-max-distance"
            label="Furthest away, in km"
            value={values.maxDistanceKm}
            min={2}
            max={160}
            onChange={(value) => setYou({ maxDistanceKm: value })}
            onCommit={commit}
          />
        </PickRow>
        <PickRow
          label="People I know"
          value={values.knownPeople.length ? `${values.knownPeople.length} ${values.knownPeople.length === 1 ? "person" : "people"}` : "None"}
          empty={!values.knownPeople.length}
        >
          <ListField
            id="date-known-people"
            label="People I know"
            hint="One a line, a name and an age, such as Sarah, 31. A card with that name and age is passed without the AI reading it. Names match whatever their capitals or accents."
            placeholder="Sarah, 31"
            saved={knownPeopleText(values.knownPeople)}
            {...typedList("knownPeople")}
            parse={parseKnownPeople}
            onChange={(knownPeople) => setYou({ knownPeople })}
            onCommit={commit}
          />
        </PickRow>
      </PickGroup>
    </div>
  )
}

/**
 * The Rules tab: the one monthly AI cap, then each dating app's own Rules,
 * picked by its name at the top of them, with Chat apps beside them (Part 9
 * of "features/12").
 */
export function DatingRulesTab({
  store,
  data,
  tab,
  onTab,
  onChanged,
}: {
  store: DatingSettingsStore
  data: DatingDashboard
  /** What shows under the cap. */
  tab: RulesTab
  onTab: (tab: RulesTab) => void
  /** A chat app was set up or tested, so the dashboard reads again. */
  onChanged: () => void
}) {
  const { values, error, read, setCap, commit } = store
  useReadOnOpen(read)
  if (!values) return <Waiting error={error} onRetry={read} />
  const apps = data.apps.map((item) => item.app)
  const chatApps = tab === "chat-apps" || isChatApp(tab)
  const app: DatingApp | undefined = chatApps ? undefined : apps.find((item) => item === tab)
  const rules = app ? values.rules[app] : undefined
  return (
    <div className="grid gap-3 p-3">
      <PickGroup
        title="AI spend"
        after={
          <GroupNote>One cap for every app. Once this month's AI spend reaches it, the AI stops and swiping stops, until the 1st or until the cap is raised.</GroupNote>
        }
      >
        <PickRow label="Monthly cap" value={`$${values.you.spendCapDollars}`}>
          <NumberField id="date-spend-cap" label="Monthly cap, in dollars" value={values.you.spendCapDollars} min={0} max={1_000} onChange={setCap} onCommit={commit} />
        </PickRow>
      </PickGroup>
      <PickGroup title="Waiting leads" after={<GroupNote>One number for every app. While this many leads need you no app swipes, and swiping goes on once there is one fewer. Chats are still read and answered.</GroupNote>}>
        <PickRow label="Pause swiping at" value={leadsWaiting(values.you.pauseSwipingAt)} empty={values.you.pauseSwipingAt === null}>
          <LimitField
            id="date-pause-swiping"
            label="Pause swiping at"
            hint="Leads that need you, counted across every app. A Like you click yourself still goes through."
            max={500}
            value={values.you.pauseSwipingAt}
            onChange={store.setPause}
            onCommit={commit}
          />
        </PickRow>
      </PickGroup>
      <Tabs value={chatApps ? "chat-apps" : tab} onValueChange={(next) => onTab(next as RulesTab)}>
        <TabsList aria-label="Whose Rules">
          {apps.map((item) => (
            <TabsTrigger key={item} value={item}>
              {appName(item)}
            </TabsTrigger>
          ))}
          <TabsTrigger value="chat-apps">Chat apps</TabsTrigger>
        </TabsList>
      </Tabs>
      {chatApps ? <ChatAppsTab data={data} store={store} open={isChatApp(tab) ? tab : null} onOpen={(next: ChatApp | null) => onTab(next ?? "chat-apps")} onChanged={onChanged} /> : null}
      {app && rules ? (
        // Keyed by the app, so an open box of one app's never holds the other's number.
        <AppRules key={app} app={app} values={rules} set={(patch, at) => store.setRules(app, patch, at)} commit={commit} openPair={store.openPair} />
      ) : null}
    </div>
  )
}

/** One app's Rules: how the AI swipes and replies there, and the limits that keep the account looking like one person with a phone. */
function AppRules({
  app,
  values,
  set,
  commit,
  openPair,
}: {
  app: DatingApp
  values: DatingRules
  set: (patch: Partial<DatingRules>, at?: "now" | "soon") => void
  commit: () => void
  openPair: DatingSettingsStore["openPair"]
}) {
  const facebook = app === "facebook"
  const windows = swipeWindows(values)
  /** One hour of the first or the second window. Picking one when its window is empty fills the other. */
  const pickHour = (slot: 1 | 2, side: "start" | "end", picked: string) => {
    const keep = (start: number | null, end: number | null) => set(slot === 1 ? { scheduleStart: start, scheduleEnd: end } : { scheduleStart2: start, scheduleEnd2: end }, "now")
    if (picked === "none") return keep(null, null)
    const hour = Number(picked)
    const now = windows.find((window) => window.slot === slot)
    const start = side === "start" ? hour : now?.start
    const end = side === "end" ? hour : now?.end
    if (start !== undefined && end !== undefined) return keep(start, end)
    // Three hours away, or as many as leave the other window alone.
    const other = windows.find((window) => window.slot !== slot)
    const lengths = [3, 2, 1].map((hours) => (side === "start" ? { start: hour, end: (hour + hours) % 24 } : { start: (hour + 24 - hours) % 24, end: hour }))
    const fits = lengths.find((window) => !other || !hourWindowsOverlap(window, other)) ?? lengths[0]
    keep(fits.start, fits.end)
  }
  /** One window as one row, with its start and end in the box it opens. */
  const windowRow = (slot: 1 | 2, label: string, none: string) => {
    const window = windows.find((item) => item.slot === slot)
    const hour = (side: "start" | "end", name: string) => (
      <div className="grid gap-2">
        <Label htmlFor={`date-hours-${slot}-${side}`}>{name}</Label>
        <Select value={window ? String(window[side]) : ""} onValueChange={(picked) => pickHour(slot, side, picked)}>
          <SelectTrigger id={`date-hours-${slot}-${side}`} className="w-full">
            <SelectValue placeholder="Pick an hour" />
          </SelectTrigger>
          <SelectContent>
            {HOURS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    )
    return (
      <PickRow label={label} value={window ? swipeWindowWords([window]) : none} empty={!window}>
        <div className="grid grid-cols-2 gap-3">
          {hour("start", "Start")}
          {hour("end", "End")}
        </div>
        {window ? (
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => pickHour(slot, "start", "none")}>
            Clear these hours
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">Pick one and the other is filled in. The same hours run every day.</p>
        )}
      </PickRow>
    )
  }
  return (
    <>
      <PickGroup
        title="Swiping"
        after={
          <GroupNote>
            {windows.length
              ? `Swiping runs by itself from ${swipeWindowWords(windows)} every day, on the phone's own clock. It starts up to 20 minutes in, at another minute each day, and takes two breaks of 2 to 5 minutes an hour. Stop inside those hours holds it until they next start.`
              : "No schedule: swiping runs when you click Start swiping."}
          </GroupNote>
        }
      >
        <PickRow label="Like at" value={`${values.likeAbove} or more`}>
          <NumberField
            id="date-like-above"
            label="Like when the score is this or more"
            hint="A card scoring 95 or more gets a Super Like instead, at most one a day."
            value={values.likeAbove}
            min={0}
            max={100}
            onChange={(value) => set({ likeAbove: value })}
            onCommit={commit}
          />
        </PickRow>
        {windowRow(1, "Swiping hours", "No schedule")}
        {windowRow(2, "Second swiping hours", "No second time")}
      </PickGroup>
      <PickGroup
        title="Replies"
        after={
          <GroupNote>
            {values.automate
              ? values.replyPace === "theirs"
                ? `The AI sends its replies without waiting for you, about as long after theirs as they take to answer you, and always ${values.replyDelayMin} to ${values.replyDelayMax} minutes after. A new chat gets a random wait between the two.`
                : `The AI sends its replies without waiting for you, ${values.replyDelayMin} to ${values.replyDelayMax} minutes after theirs.`
              : "You click Send on each reply."}
          </GroupNote>
        }
      >
        <ReplyRows id="date" values={values} set={set} commit={commit} openPair={openPair} />
        <PickRow label="Suggest a date after" value={messagesEach(values.dateAfter)}>
          <NumberField
            id="date-date-after"
            label="Suggest a date after this many messages each"
            hint="From here on the AI suggests meeting when the chat is going well."
            value={values.dateAfter}
            min={1}
            max={30}
            onChange={(value) => set({ dateAfter: value })}
            onCommit={commit}
          />
        </PickRow>
        <PickRow label="Ask now at" value={messagesEach(values.dateNowAt)}>
          <NumberField
            id="date-date-now"
            label="Ask now at this many messages each"
            hint="With no date suggested yet, the AI suggests one in its next message."
            value={values.dateNowAt}
            min={1}
            max={30}
            onChange={(value) => set({ dateNowAt: value })}
            onCommit={commit}
          />
        </PickRow>
      </PickGroup>
      <PickGroup
        title="Limits"
        after={
          <GroupNote>
            {values.quietStart === values.quietEnd
              ? "No quiet hours: the phone may work at any hour."
              : `Nothing happens on the phone from ${hourWords(values.quietStart)} to ${hourWords(values.quietEnd)}, on the phone's own clock.`}{" "}
            {facebook
              ? `On Facebook Dating never more than ${FACEBOOK_PACE.swipesPerDay} swipes a day and ${FACEBOOK_PACE.swipesPerHour} an hour, because a ban there loses the whole Facebook account.`
              : "Swipes are kept 4 to 9 seconds apart."}
          </GroupNote>
        }
      >
        <PickRow label="Swipes an hour" value={String(values.swipesPerHour)}>
          <NumberField
            id="date-swipes-hour"
            label="Swipes an hour"
            value={values.swipesPerHour}
            min={1}
            max={facebook ? FACEBOOK_PACE.swipesPerHour : 300}
            onChange={(value) => set({ swipesPerHour: value })}
            onCommit={commit}
          />
        </PickRow>
        <PickRow label="Swipes a day" value={String(values.swipesPerDay)}>
          <NumberField
            id="date-swipes-day"
            label="Swipes a day"
            hint="Counted from midnight on the phone's own clock. At this number swiping stops until midnight."
            value={values.swipesPerDay}
            min={1}
            max={facebook ? FACEBOOK_PACE.swipesPerDay : 2_000}
            onChange={(value) => set({ swipesPerDay: value })}
            onCommit={commit}
          />
        </PickRow>
        <PickRow label="Likes a day" value={values.likesPerDay === null ? "No limit" : String(values.likesPerDay)} empty={values.likesPerDay === null}>
          <LimitField
            id="date-likes-day"
            label="Likes a day"
            hint="Likes and Super Likes since midnight on the phone's own clock. At this number the AI stops swiping until midnight. Your own Like on a card still goes through."
            max={2_000}
            value={values.likesPerDay}
            onChange={(likesPerDay) => set({ likesPerDay })}
            onCommit={commit}
          />
        </PickRow>
        <MessageLimitRows id="date" values={values} set={set} commit={commit} />
      </PickGroup>
    </>
  )
}

/**
 * Google Calendar in the General tab, one for every app's dates, and one way
 * (part 15 of "features/01-chats-and-replies"): Date adds, moves and removes
 * its own event for each date with a time, and never reads the calendar.
 * Connect goes to Google and back; Disconnect asks first.
 */
export function GoogleCalendarGroup() {
  const [google, setGoogle] = React.useState<CalendarConnection | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [confirming, setConfirming] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [reloads, setReloads] = React.useState(0)

  React.useEffect(() => {
    let live = true
    loadGoogleCalendar().then(
      (next) => live && setGoogle(next),
      (failure: unknown) => live && setError(datingErrorMessage(failure))
    )
    return () => {
      live = false
    }
  }, [reloads])

  let row: React.ReactNode
  let note: React.ReactNode = "Each date you give a time goes into your Google Calendar too. Date never reads your calendar."
  if (!google) {
    row = error ? (
      <ErrorRow message={error} onRetry={() => setReloads((count) => count + 1)} />
    ) : (
      <RowButton label="Google Calendar" value="Checking…" empty disabled open={false} />
    )
  } else if (google.connected) {
    // Connected: the row's box says as whom and holds Disconnect, which asks first.
    row = (
      <PickRow label="Google Calendar" value={google.email || "Connected"}>
        <p className="text-sm">Connected{google.email ? ` as ${google.email}` : ""}.</p>
        <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setConfirming(true)}>
          <CalendarX2Icon /> Disconnect
        </Button>
      </PickRow>
    )
    if (google.lastError) note = <span className="text-destructive">Last time Google refused: {google.lastError}</span>
  } else if (google.available) {
    row = (
      <a href="/api/dating/google-calendar" className={cn("flex min-h-11 items-center gap-3 px-3 py-2 text-sm hover:bg-muted", focusRingInset)}>
        <span className="shrink-0 text-muted-foreground">Google Calendar</span>
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
          <CalendarPlusIcon className="size-4" aria-hidden /> Connect
        </span>
      </a>
    )
  } else {
    row = <RowButton label="Google Calendar" value="Not set up" empty disabled open={false} />
    note =
      // How to set it up is in workspace/docs/chats/dates-and-calendar.md, not on screen.
      "Not set up on this site yet."
  }

  return (
    <>
      <PickGroup title="Calendar" after={<GroupNote>{note}</GroupNote>}>
        {row}
      </PickGroup>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Disconnect Google Calendar?"
        description="Date stops adding dates to it. Events already there stay in your calendar."
        confirmLabel="Disconnect"
        loading={busy}
        onConfirm={() => {
          setBusy(true)
          dismissErrorToast()
          disconnectGoogleCalendar()
            .then(async () => {
              setConfirming(false)
              setGoogle(await loadGoogleCalendar())
            })
            .catch((failure: unknown) => showErrorToast(datingErrorMessage(failure)))
            .finally(() => setBusy(false))
        }}
      />
    </>
  )
}

/** Days to tick, one a line. */
function DayTicks({ id, label, days, ticked, onChange }: { id: string; label: string; days: readonly number[]; ticked: readonly number[]; onChange: (days: number[]) => void }) {
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-3 text-sm font-medium">{label}</legend>
      {days.map((day) => (
        <Label key={day} htmlFor={`${id}-${day}`} className="font-normal">
          <Checkbox id={`${id}-${day}`} checked={ticked.includes(day)} onCheckedChange={(on) => onChange(days.filter((item) => (item === day ? on === true : ticked.includes(item))))} />
          {WEEKDAY_WORDS[day]}
        </Label>
      ))}
    </fieldset>
  )
}

/** One time of day or none. A half-typed one is only checked when the box closes, as two numbers are. */
function TimeRow({
  id,
  label,
  hint,
  value,
  onOpen,
  onChange,
}: {
  id: string
  label: string
  hint: string
  value: string
  onOpen: DatingSettingsStore["openPair"]
  onChange: (time: string, at: "now" | "soon") => void
}) {
  return (
    <PickRow label={label} value={value ? clockWords(value) : "None"} empty={!value}>
      <PairBox onOpen={onOpen}>
        <div className="col-span-2 grid gap-2">
          <FieldLabel htmlFor={id} hint={hint}>
            {label}
          </FieldLabel>
          <Input id={id} type="time" value={value} onChange={(event) => onChange(event.target.value, "soon")} />
        </div>
      </PairBox>
      {value ? (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChange("", "now")}>
          Clear this time
        </Button>
      ) : null}
    </PickRow>
  )
}

/** "4 messages each", for the two rows about asking for a date. */
function messagesEach(count: number): string {
  return `${count} ${count === 1 ? "message" : "messages"} each`
}

/** "10 leads waiting", for Pause swiping at. */
function leadsWaiting(count: number | null): string {
  return count === null ? "No limit" : `${count} ${count === 1 ? "lead" : "leads"} waiting`
}

/** "Monday to Friday", "Every day", or the days by name. */
function dayRangeWords(days: readonly number[]): string {
  if (days.length === 7) return "Every day"
  if (days.length === 5 && !days.includes(0) && !days.includes(6)) return "Monday to Friday"
  return dayNames(days)
}

/** "Thu, Sat", from Monday on. */
function dayNames(days: readonly number[]): string {
  return (
    WEEK_FROM_MONDAY.filter((day) => days.includes(day))
      .map((day) => WEEKDAY_WORDS[day].slice(0, 3))
      .join(", ") || "None"
  )
}

/** Likes a day, Dates a week and Pause swiping at: a number, or left empty for no limit, which all three start as (Tyler, 24 Dec 2026: "No limit until I set one"). */
function LimitField({
  id,
  label,
  hint,
  max,
  value,
  onChange,
  onCommit,
}: {
  id: string
  label: string
  hint: string
  max: number
  value: number | null
  onChange: (value: number | null) => void
  onCommit: () => void
}) {
  const [text, setText] = React.useState(value === null ? "" : String(value))
  const read = (typed: string): number | null | undefined => {
    if (!typed.trim()) return null
    const count = Number(typed)
    return Number.isInteger(count) && count >= 1 && count <= max ? count : undefined
  }
  const wrong = read(text) === undefined
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={text}
        placeholder="No limit"
        aria-invalid={wrong || undefined}
        onChange={(event) => {
          setText(event.target.value)
          const next = read(event.target.value)
          if (next !== undefined) onChange(next)
        }}
        onBlur={() => {
          if (wrong) showErrorToast(`Enter a whole number from 1 to ${max} for ${label}, or leave it empty for no limit. The last valid value is still in use.`)
          else onCommit()
        }}
      />
    </div>
  )
}

/**
 * The messages the AI learns the member's voice from now, under the switch
 * that lets it (part 9 of "features/10"): each with who it went to and a × to
 * drop it. The next message takes its place at the end, and "Deleted" with Undo
 * stands where it was until the tab closes.
 */
function LearnedFromRow() {
  const [messages, setMessages] = React.useState<LearnedMessage[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [dropped, setDropped] = React.useState<Array<{ message: LearnedMessage; at: number }>>([])
  const [busy, setBusy] = React.useState<string | null>(null)
  const read = React.useCallback(
    () =>
      loadLearnedMessages().then(
        (next) => {
          setMessages(next)
          setError(null)
        },
        (failure: unknown) => setError(datingErrorMessage(failure))
      ),
    []
  )
  React.useEffect(() => void read(), [read])

  async function change(id: string, work: () => Promise<unknown>, after: () => void) {
    setBusy(id)
    dismissErrorToast()
    try {
      await work()
      after()
      await read()
    } catch (failure) {
      showErrorToast(datingErrorMessage(failure))
    } finally {
      setBusy(null)
    }
  }

  const count = messages?.length ?? 0
  const rows = (messages ?? []).filter((message) => !dropped.some((gone) => gone.message.id === message.id)).map((message) => ({ message, gone: false }))
  for (const { message, at } of dropped) rows.splice(at, 0, { message, gone: true })
  return (
    <PickRow label="Learned from" value={messages ? (count ? `${count} ${count === 1 ? "message" : "messages"}` : "None yet") : error ? "Not read" : "Reading…"} empty={!count}>
      {error ? (
        <ErrorRow message={error} onRetry={() => void read()} />
      ) : !messages ? (
        <LoadingRow label="Reading your messages" />
      ) : rows.length ? (
        <>
          <p className="text-sm text-muted-foreground">Your own words, sent lately. Drop one that doesn't sound like you, and the next takes its place.</p>
          <ScrollArea viewportClassName="max-h-80">
            <ul className="grid divide-y rounded-lg border">
              {rows.map(({ message, gone }, at) =>
                gone ? (
                  <li key={message.id} className="flex items-center gap-2 py-1 pr-1 pl-3 text-sm text-muted-foreground">
                    <span className="min-w-0 flex-1 truncate">Deleted: {message.text}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-foreground"
                      aria-label={`Undo, and learn from "${message.text}" again`}
                      disabled={busy !== null}
                      onClick={() => void change(message.id, () => learnFromAgain(message.id), () => setDropped((now) => now.filter((each) => each.message.id !== message.id)))}
                    >
                      {busy === message.id ? <Loader2Icon className="animate-spin" /> : null}
                      Undo
                    </Button>
                  </li>
                ) : (
                  <li key={message.id} className="flex items-start gap-2 py-2 pr-1 pl-3">
                    <span className="grid min-w-0 flex-1 gap-0.5 text-sm">
                      <span className="break-words whitespace-pre-line">{message.text}</span>
                      <span className="text-xs text-muted-foreground">
                        To {message.theirName} on {appName(message.app)}
                      </span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Drop "${message.text}"`}
                      disabled={busy !== null}
                      onClick={() => void change(message.id, () => dropLearned(message.id), () => setDropped((now) => [...now, { message, at }].sort((a, b) => a.at - b.at)))}
                    >
                      {busy === message.id ? <Loader2Icon className="animate-spin" /> : <XIcon />}
                    </Button>
                  </li>
                )
              )}
            </ul>
          </ScrollArea>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Messages you type yourself, or change before you send, show here.</p>
      )}
    </PickRow>
  )
}

/** Busy hours under You (part 27 of "features/12"): a row for each, its days and hours in the box it opens, and Add under them. */
function BusyTimesRows({ times, onChange }: { times: BusyTime[]; onChange: (times: BusyTime[]) => void }) {
  const change = (index: number, patch: Partial<BusyTime>) => onChange(times.map((time, at) => (at === index ? { ...time, ...patch } : time)))
  return (
    <>
      {times.map((time, index) => (
        <PickRow key={index} label={dayRangeWords(time.days)} value={`${hourWords(time.start)} to ${hourWords(time.end)}`}>
          <fieldset className="grid gap-3">
            <legend className="mb-3 text-sm font-medium">Days</legend>
            {WEEK_FROM_MONDAY.map((day) => (
              <Label key={day} htmlFor={`date-busy-${index}-${day}`} className="font-normal">
                <Checkbox
                  id={`date-busy-${index}-${day}`}
                  checked={time.days.includes(day)}
                  onCheckedChange={(on) => {
                    const days = WEEK_FROM_MONDAY.filter((item) => (item === day ? on === true : time.days.includes(item)))
                    // The last day stays: Remove these hours is how a time goes.
                    if (days.length) change(index, { days })
                  }}
                />
                {WEEKDAY_WORDS[day]}
              </Label>
            ))}
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            {(["start", "end"] as const).map((side) => (
              <div key={side} className="grid gap-2">
                <Label htmlFor={`date-busy-${index}-${side}`}>{side === "start" ? "From" : "Until"}</Label>
                <Select value={String(time[side])} onValueChange={(hour) => change(index, { [side]: Number(hour) })}>
                  <SelectTrigger id={`date-busy-${index}-${side}`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {HOURS.filter((hour) => hour.value !== String(time[side === "start" ? "end" : "start"])).map((hour) => (
                      <SelectItem key={hour.value} value={hour.value}>
                        {hour.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChange(times.filter((_, at) => at !== index))}>
            Remove these hours
          </Button>
        </PickRow>
      ))}
      {times.length < MAX_BUSY_TIMES ? (
        <RowButton label="Add busy hours" value={<PlusIcon className="size-4" aria-hidden />} open={false} onClick={() => onChange([...times, { days: [1, 2, 3, 4, 5], start: 9, end: 17 }])} />
      ) : null}
    </>
  )
}

/**
 * A box of lines, one entry a line: People I know, Usual places and Words the
 * AI never uses. Typing saves by itself while every line is right. Once one is
 * not, nothing is saved until the box is left: then the right lines are, and
 * what was typed stays here with what is wrong with it, also after the row was
 * closed (part 12 of "features/13").
 */
function ListField<T>({
  id,
  label,
  hint,
  placeholder,
  saved,
  held,
  parse,
  onHold,
  onChange,
  onCommit,
}: {
  id: string
  label: string
  hint: string
  placeholder: string
  /** The saved list as this box shows it. */
  saved: string
  /** What was typed and left with a line still wrong in it. */
  held: string | undefined
  parse: (text: string) => ReadLines<T>
  onHold: (text: string | undefined) => void
  onChange: (kept: T[]) => void
  onCommit: () => void
}) {
  const [text, setText] = React.useState(held ?? saved)
  // A line still being typed is not wrong yet.
  const [typing, setTyping] = React.useState(false)
  // Beside the state, because leaving the field and closing the box can be one click.
  const unread = React.useRef(false)
  const { kept, problem } = parse(text)

  function leave() {
    if (!unread.current) return
    unread.current = false
    setTyping(false)
    if (problem) {
      onHold(text)
      if (JSON.stringify(kept) !== JSON.stringify(parse(saved).kept)) onChange(kept)
    }
    onCommit()
    if (problem) showErrorToast(problem)
  }
  useOnClose(leave)

  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <Textarea
        id={id}
        rows={4}
        value={text}
        aria-invalid={(!typing && problem !== null) || undefined}
        aria-describedby={!typing && problem ? `${id}-problem` : undefined}
        placeholder={placeholder}
        onChange={(event) => {
          setText(event.target.value)
          setTyping(true)
          unread.current = true
          const next = parse(event.target.value)
          if (next.problem) return
          onHold(undefined)
          onChange(next.kept)
        }}
        onBlur={leave}
      />
      {!typing && problem ? (
        <p id={`${id}-problem`} className="text-xs text-destructive">
          {problem}
          {kept.length ? " The other lines are saved." : ""}
        </p>
      ) : null}
    </div>
  )
}
