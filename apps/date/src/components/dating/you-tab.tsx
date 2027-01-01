import * as React from "react"
import {
  BanIcon,
  CakeIcon,
  CalendarHeartIcon,
  CalendarRangeIcon,
  ClockIcon,
  HeartIcon,
  ImageIcon,
  Loader2Icon,
  LockKeyholeIcon,
  MapPinIcon,
  MessageCircleIcon,
  MessageSquareQuoteIcon,
  MoonStarIcon,
  PaletteIcon,
  PlusIcon,
  QuoteIcon,
  RouteIcon,
  SearchIcon,
  SparklesIcon,
  SunIcon,
  UserIcon,
  UsersIcon,
  XIcon,
} from "lucide-react"

import { BoxProblem } from "@/components/shared/box-problem"
import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuBand, MenuChoiceRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { NumberField } from "@/components/ui/number-field"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { dropLearned, learnFromAgain, loadLearnedMessages, type LearnedMessage } from "@/lib/api/dating/chats"
import { AFTERNOON_DAYS } from "@/lib/dating/date-slots"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName } from "@/lib/dating/options"
import { hourWords } from "@/lib/dating/phone-clock"
import {
  DATING_STYLES,
  DATING_STYLE_WORDS,
  EVENING_FROM,
  knownPeopleText,
  MAX_BUSY_TIMES,
  MAX_EXAMPLE_LENGTH,
  MAX_EXAMPLES,
  MAX_NEVER_WORDS,
  MAX_USUAL_PLACES,
  MAX_YOU_LENGTH,
  parseKnownPeople,
  parseLines,
  WEEK_FROM_MONDAY,
  WEEKDAY_WORDS,
  type BusyTime,
  type DatingStyle,
  type ReadLines,
} from "@/lib/dating/settings"
import { plural } from "@/lib/format/plural"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

import { ActionRow, AskedRowContext, FieldRow, HoursPick, LimitField, NearlyFull, PairBox, PanelRow, RowWarning, shortWords, SwitchRow } from "./settings-rows"
import { timeChoices, timeWords } from "./time-pick"
import { TryVoice } from "./try-voice"
import type { DatingSettingsStore } from "./use-dating-settings"
import { useOnClose } from "./use-on-close"

/** Short enough for its row. The AI is told the whole of it, so those words stay as they are. */
const STYLE_ROW_WORDS: Record<DatingStyle, string> = { ...DATING_STYLE_WORDS, examples: "Like my examples" }

/** The rows something outside the ⋮ opens. */
export const ABOUT_ME_ROW = "date-you about-me"
export const LOOKING_FOR_ROW = "date-you looking-for"

/** Reads the settings again as a tab that shows them opens. */
export function useReadOnOpen(read: () => void) {
  React.useEffect(() => read(), [read])
}

/** What a tab shows while the settings are read, or when they could not be. */
export function SettingsWaiting({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return error ? <ErrorRow message={error} onRetry={onRetry} /> : <LoadingRow label="Reading your Dating settings" />
}

/**
 * The You tab of the left ⋮: what the AI is told about the member, the voice it
 * writes in, and who they are looking for. Typed once, for every app (Tyler,
 * 23 Dec 2026: "You once, Rules per app").
 */
export function DatingYouTab({ store, row, onRowOpened }: { store: DatingSettingsStore; /** One of its rows, to open at once. */ row: string | null; onRowOpened: () => void }) {
  const { error, read } = store
  useReadOnOpen(read)
  return store.values ? <YouBands store={store} values={store.values.you} row={row} onRowOpened={onRowOpened} /> : <SettingsWaiting error={error} onRetry={read} />
}

function YouBands({ store, values, row, onRowOpened }: { store: DatingSettingsStore; values: NonNullable<DatingSettingsStore["values"]>["you"]; row: string | null; onRowOpened: () => void }) {
  const { setYou, commit, typedList } = store
  const written = values.examples.filter((example) => example.trim()).length
  // The ones written and one empty box after them.
  const boxes = Math.min(MAX_EXAMPLES, values.examples.reduce((last, example, index) => (example.trim() ? index : last), -1) + 2)
  return (
    <AskedRowContext.Provider value={{ row, onOpened: onRowOpened }}>
      <MenuBand
        storageId="date-you-about"
        icon={<UserIcon />}
        title="About you"
        tip="Typed once and used on every app. The AI uses only these facts about you, and never makes one up."
        openWhen={row === ABOUT_ME_ROW}
      >
        <FieldRow id={ABOUT_ME_ROW} icon={<UserIcon />} label="About me" {...shortWords(values.aboutMe)} tip="Your job, where you live, what you like doing. Answers to the AI's questions are added here too.">
          <LongBox id="date-about-me" label="About me" value={values.aboutMe} onChange={(aboutMe) => setYou({ aboutMe })} onLeave={commit} />
        </FieldRow>
        <PanelRow
          id="date-you examples"
          icon={<MessageSquareQuoteIcon />}
          label="Example messages"
          value={written ? `${written} of ${MAX_EXAMPLES}` : "None"}
          empty={!written}
          tip="Three to five messages you have sent, as you wrote them. The AI matches their length, capitals and emoji."
        >
          {Array.from({ length: boxes }, (_, index) => values.examples[index] ?? "").map((example, index) => (
            <div key={index} className="grid gap-1">
              <Textarea
                rows={1}
                aria-label={`Example message ${index + 1}`}
                value={example}
                maxLength={MAX_EXAMPLE_LENGTH}
                onChange={(event) => {
                  const next = Array.from({ length: Math.max(values.examples.length, index + 1) }, (_, at) => values.examples[at] ?? "")
                  next[index] = event.target.value
                  setYou({ examples: next })
                }}
                onBlur={commit}
              />
              <NearlyFull value={example} max={MAX_EXAMPLE_LENGTH} />
            </div>
          ))}
        </PanelRow>
        <SwitchRow id="date-learn-from-sends" icon={<SparklesIcon />} label="Learn from my sends" tip="The last 10 messages you sent yourself, or changed before you sent them." checked={values.learnFromSends} onCheckedChange={(on) => setYou({ learnFromSends: on }, "now")} />
        {values.learnFromSends ? <LearnedFromRow /> : null}
        <MenuChoiceRow
          id="date-you style"
          icon={<PaletteIcon />}
          label="Style"
          value={STYLE_ROW_WORDS[values.style]}
          options={DATING_STYLES.map((style) => ({ value: style, label: STYLE_ROW_WORDS[style] }))}
          selected={values.style}
          onPick={(style) => setYou({ style: style as DatingStyle }, "now")}
        />
        <FieldRow
          id="date-you never-words"
          icon={<BanIcon />}
          label="Never say"
          title="Words the AI never uses"
          {...shortWords(values.neverWords.join(", "))}
          tip={`One a line, ${MAX_NEVER_WORDS} at most, a word or a few together. A draft that still holds one is written again.`}
        >
          <ListField
            id="date-never-words"
            label="Words the AI never uses"
            placeholder="haha"
            saved={values.neverWords.join("\n")}
            {...typedList("neverWords")}
            parse={(text) => parseLines(text, { max: MAX_NEVER_WORDS, longest: 60, what: "words or phrases" })}
            onChange={(neverWords) => setYou({ neverWords })}
            onCommit={commit}
          />
        </FieldRow>
        <SwitchRow id="date-look-at-photos" icon={<ImageIcon />} label="Look at their photos" tip="The AI looks at photos they send you." checked={values.lookAtPhotos} onCheckedChange={(on) => setYou({ lookAtPhotos: on }, "now")} />
        <MenuViewRow id="date-you try-voice" icon={<MessageCircleIcon />} label="Try your voice" view={(leave) => <TryVoice onLeave={leave} />} />
      </MenuBand>
      <MenuBand storageId="date-you-busy" icon={<ClockIcon />} title="Busy hours" tip="Inside these hours an automatic reply waits twice as long as it would have.">
        <BusyTimesRows times={values.busyTimes} onChange={(busyTimes) => setYou({ busyTimes }, "now")} />
      </MenuBand>
      <MenuBand
        storageId="date-you-dates"
        icon={<CalendarHeartIcon />}
        title="Dates"
        tip="Once they said yes to a date, the AI offers two of these times and one of your places, and other times twice at most when they can't make it. A draft that names a day always waits for your Send, and only you set the time."
      >
        <FieldRow id="date-you evenings" icon={<MoonStarIcon />} label="Free evenings" value={values.freeEvenings.length === 7 ? "Every evening" : dayNames(values.freeEvenings)} empty={!values.freeEvenings.length}>
          <DayTicks id="date-evening" label="Evenings you are free" days={WEEK_FROM_MONDAY} ticked={values.freeEvenings} onChange={(freeEvenings) => setYou({ freeEvenings }, "now")} />
        </FieldRow>
        <UsualTimeRow
          id="date-you evening-time"
          label="Usual evening time"
          tip="The AI offers an evening with this time. With none, it says the evening alone."
          value={values.usualEveningTime}
          from={EVENING_FROM}
          to={24}
          onPick={(usualEveningTime) => setYou({ usualEveningTime }, "now")}
        />
        <FieldRow id="date-you afternoons" icon={<SunIcon />} label="Free afternoons" value={dayNames(values.freeAfternoons)} empty={!values.freeAfternoons.length}>
          <DayTicks id="date-afternoon" label="Afternoons you are free" days={AFTERNOON_DAYS} ticked={values.freeAfternoons} onChange={(freeAfternoons) => setYou({ freeAfternoons }, "now")} />
        </FieldRow>
        <UsualTimeRow
          id="date-you afternoon-time"
          label="Usual afternoon time"
          tip="The AI offers an afternoon with this time. With none, it says the afternoon alone."
          value={values.usualAfternoonTime}
          from={10}
          to={EVENING_FROM}
          onPick={(usualAfternoonTime) => setYou({ usualAfternoonTime }, "now")}
        />
        <FieldRow
          id="date-you places"
          icon={<MapPinIcon />}
          label="Usual places"
          {...shortWords(values.usualPlaces.join(", "))}
          tip={`One a line, ${MAX_USUAL_PLACES} at most: the name, a comma, then a few words about it. The AI picks the one that suits what they told you, and all of them are there to pick when you set a date's time.`}
        >
          <ListField
            id="date-usual-places"
            label="Usual places"
            placeholder="Bar Lucca, wine, quiet"
            saved={values.usualPlaces.join("\n")}
            {...typedList("usualPlaces")}
            parse={(text) => parseLines(text, { max: MAX_USUAL_PLACES, longest: 120, what: "places" })}
            onChange={(usualPlaces) => setYou({ usualPlaces })}
            onCommit={commit}
          />
        </FieldRow>
        <FieldRow
          id="date-you dates-week"
          icon={<CalendarRangeIcon />}
          label="Dates a week"
          value={values.datesPerWeek === null ? "No limit" : String(values.datesPerWeek)}
          empty={values.datesPerWeek === null}
          tip="With this many dates set in the next 7 days, the AI suggests no new one. A yes already given goes on."
        >
          <LimitField id="date-dates-week" label="Dates a week" max={14} value={values.datesPerWeek} onChange={(datesPerWeek) => setYou({ datesPerWeek })} onCommit={commit} />
        </FieldRow>
      </MenuBand>
      <MenuBand
        storageId="date-you-looking"
        icon={<SearchIcon />}
        title="Who you are looking for"
        tip="The AI scores each card out of 100 against this, and a card outside the ages is always passed. The phone copies the ages and distance into each app's own settings."
        openWhen={row === LOOKING_FOR_ROW}
      >
        {values.lookingFor.trim() ? null : <RowWarning>Swiping can't start while Looking for is empty.</RowWarning>}
        <FieldRow id={LOOKING_FOR_ROW} icon={<HeartIcon />} label="Looking for" {...shortWords(values.lookingFor)}>
          <LongBox id="date-looking-for" label="Looking for" value={values.lookingFor} onChange={(lookingFor) => setYou({ lookingFor })} onLeave={commit} />
        </FieldRow>
        <FieldRow id="date-you dealbreakers" icon={<LockKeyholeIcon />} label="Dealbreakers" {...shortWords(values.dealbreakers)} tip="A card that clearly hits one of these is always passed, whatever its score.">
          <LongBox id="date-dealbreakers" label="Dealbreakers" value={values.dealbreakers} onChange={(dealbreakers) => setYou({ dealbreakers })} onLeave={commit} />
        </FieldRow>
        <FieldRow id="date-you ages" icon={<CakeIcon />} label="Ages" value={`${values.ageMin} to ${values.ageMax}`}>
          <PairBox onOpen={store.openPair}>
            <NumberField id="date-age-min" label="Youngest" value={values.ageMin} min={18} max={99} onChange={(value) => setYou({ ageMin: value })} onCommit={commit} />
            <NumberField id="date-age-max" label="Oldest" value={values.ageMax} min={18} max={99} onChange={(value) => setYou({ ageMax: value })} onCommit={commit} />
          </PairBox>
        </FieldRow>
        <FieldRow id="date-you distance" icon={<RouteIcon />} label="Furthest away" title="Furthest away, in km" value={`${values.maxDistanceKm} km`}>
          <NumberField
            id="date-max-distance"
            label="Furthest away, in km"
            labelClassName="sr-only"
            value={values.maxDistanceKm}
            min={2}
            max={160}
            onChange={(value) => setYou({ maxDistanceKm: value })}
            onCommit={commit}
          />
        </FieldRow>
        <FieldRow
          id="date-you people"
          icon={<UsersIcon />}
          label="People I know"
          value={values.knownPeople.length ? `${values.knownPeople.length} ${plural(values.knownPeople.length, "person", "people")}` : "None"}
          empty={!values.knownPeople.length}
          tip="One a line, a name and an age, such as Sarah, 31. A card with that name and age is passed without the AI reading it. Names match whatever their capitals or accents."
        >
          <ListField
            id="date-known-people"
            label="People I know"
            placeholder="Sarah, 31"
            saved={knownPeopleText(values.knownPeople)}
            {...typedList("knownPeople")}
            parse={parseKnownPeople}
            onChange={(knownPeople) => setYou({ knownPeople })}
            onCommit={commit}
          />
        </FieldRow>
      </MenuBand>
    </AskedRowContext.Provider>
  )
}

/** About me, Looking for and Dealbreakers: words as long as they need. */
function LongBox({ id, label, value, onChange, onLeave }: { id: string; label: string; value: string; onChange: (value: string) => void; onLeave: () => void }) {
  return (
    <div className="grid gap-1">
      <Textarea id={id} aria-label={label} rows={6} value={value} maxLength={MAX_YOU_LENGTH} onChange={(event) => onChange(event.target.value)} onBlur={onLeave} />
      <NearlyFull value={value} max={MAX_YOU_LENGTH} />
    </div>
  )
}

/** Days to tick, one a line. */
function DayTicks({ id, label, days, ticked, onChange }: { id: string; label: string; days: readonly number[]; ticked: readonly number[]; onChange: (days: number[]) => void }) {
  return (
    <fieldset className="grid gap-3">
      <legend className="sr-only">{label}</legend>
      {days.map((day) => (
        <Label key={day} htmlFor={`${id}-${day}`} className="font-normal">
          <Checkbox id={`${id}-${day}`} checked={ticked.includes(day)} onCheckedChange={(on) => onChange(days.filter((item) => (item === day ? on === true : ticked.includes(item))))} />
          {WEEKDAY_WORDS[day]}
        </Label>
      ))}
    </fieldset>
  )
}

const NO_TIME = "none"

/** One time of day or none. Only the times that fit are offered, so an evening never starts at noon. */
function UsualTimeRow({ id, label, tip, value, from, to, onPick }: { id: string; label: string; tip: string; value: string; from: number; to: number; onPick: (time: string) => void }) {
  return (
    <MenuChoiceRow
      id={id}
      icon={<ClockIcon />}
      label={label}
      tip={tip}
      value={value ? timeWords(value) : "None"}
      empty={!value}
      options={[{ value: NO_TIME, label: "None" }, ...timeChoices(value, from, to)]}
      selected={value || NO_TIME}
      onPick={(time) => onPick(time === NO_TIME ? "" : time)}
    />
  )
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

/** Busy hours (part 27 of "features/12"): a row for each, its days and hours in the box it opens, and Add under them, which opens the new one. */
function BusyTimesRows({ times, onChange }: { times: BusyTime[]; onChange: (times: BusyTime[]) => void }) {
  const views = React.useContext(MenuViewsContext)
  const rowId = (index: number) => `date-you busy ${index}`
  return (
    <>
      {times.map((time, index) => (
        <MenuViewRow
          key={index}
          id={rowId(index)}
          icon={<ClockIcon />}
          label={dayRangeWords(time.days)}
          value={`${hourWords(time.start)} to ${hourWords(time.end)}`}
          view={(leave) => (
            <BusyTimeView
              time={time}
              id={`date-busy-${index}`}
              onLeave={leave}
              onChange={(next) => onChange(times.map((each, at) => (at === index ? next : each)))}
              onDelete={() => {
                leave()
                onChange(times.filter((_, at) => at !== index))
              }}
            />
          )}
        />
      ))}
      {times.length < MAX_BUSY_TIMES ? (
        <ActionRow
          icon={<PlusIcon />}
          label="Add busy hours"
          onClick={() => {
            onChange([...times, { days: [1, 2, 3, 4, 5], start: 9, end: 17 }])
            views?.show(rowId(times.length))
          }}
        />
      ) : null}
    </>
  )
}

function BusyTimeView({ id, time, onLeave, onChange, onDelete }: { id: string; time: BusyTime; onLeave: () => void; onChange: (time: BusyTime) => void; onDelete: () => void }) {
  // The last day was clicked off, which a time can't be without.
  const [lastDay, setLastDay] = React.useState(false)
  return (
    <DropdownView
      title="Busy hours"
      onLeave={onLeave}
      footer={
        <Button type="button" variant="destructive" size="sm" onClick={onDelete}>
          Delete these hours
        </Button>
      }
    >
      <DayTicks
        id={id}
        label="Days"
        days={WEEK_FROM_MONDAY}
        ticked={time.days}
        onChange={(days) => {
          setLastDay(!days.length)
          if (days.length) onChange({ ...time, days })
        }}
      />
      <BoxProblem id={id} words={lastDay ? "Busy hours need at least one day. To take them off, click Delete these hours." : undefined} />
      <HoursPick id={id} hours={time} onPick={(side, hour) => onChange({ ...time, [side]: hour })} />
    </DropdownView>
  )
}

/**
 * The messages the AI learns the member's voice from now, under the switch
 * that lets it (part 9 of "features/10"): each with who it went to and a × to
 * delete it. The next message takes its place at the end, and "Deleted" with
 * Undo stands where it was until the tab closes.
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
    <PanelRow
      id="date-you learned"
      icon={<QuoteIcon />}
      label="Learned from"
      value={messages ? (count ? `${count} ${plural(count, "message")}` : "None yet") : error ? "Not read" : ""}
      empty={!count}
      tip="Your own words, sent lately. Delete one that doesn't sound like you, and the next takes its place."
    >
      {error ? (
        <ErrorRow message={error} onRetry={() => void read()} />
      ) : !messages ? (
        <LoadingRow label="Reading your messages" />
      ) : rows.length ? (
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
                    aria-label={`Delete "${message.text}"`}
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
      ) : (
        <p className="text-sm text-muted-foreground">Messages you type yourself, or change before you send, show here.</p>
      )}
    </PanelRow>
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
  // Something was typed in this opening of the box.
  const typed = React.useRef(false)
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
  }
  // The box is gone by then, so what is wrong has nowhere to stand but a toast.
  useOnClose(() => {
    if (typed.current && problem) showErrorToast(problem)
    leave()
  })

  const wrong = !typing && problem !== null
  return (
    <div className="grid gap-2">
      <Textarea
        id={id}
        aria-label={label}
        rows={4}
        value={text}
        aria-invalid={wrong || undefined}
        aria-describedby={wrong ? `${id}-problem` : undefined}
        placeholder={placeholder}
        onChange={(event) => {
          setText(event.target.value)
          setTyping(true)
          unread.current = true
          typed.current = true
          const next = parse(event.target.value)
          if (next.problem) return
          onHold(undefined)
          onChange(next.kept)
        }}
        onBlur={leave}
      />
      <BoxProblem id={id} words={wrong ? `${problem}${kept.length ? " The other lines are saved." : ""}` : undefined} />
    </div>
  )
}
