import * as React from "react"
import {
  AlarmClockIcon,
  BanIcon,
  BotIcon,
  CalendarDaysIcon,
  CalendarSyncIcon,
  CoffeeIcon,
  DoorClosedIcon,
  GaugeIcon,
  ImageIcon,
  ImageUpIcon,
  KeyRoundIcon,
  LinkIcon,
  MailIcon,
  MessageSquareOffIcon,
  MessageSquareTextIcon,
  MusicIcon,
  RepeatIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  ShuffleIcon,
  SparklesIcon,
  TagsIcon,
  TargetIcon,
  TimerIcon,
  UserPlusIcon,
  UsersIcon,
  UsersRoundIcon,
} from "lucide-react"

import { useAppSettings, useAutoSave, useSettingSave, type SettingSave } from "@/components/pomodoro/flowfly/app-setting-saves"
import { MadeUpView } from "@/components/pomodoro/flowfly/made-up-settings"
import { SeasonsView } from "@/components/pomodoro/flowfly/seasons-settings"
import { BoxRow, NumberRow, PickRow, WordsRow } from "@/components/pomodoro/flowfly/setting-rows"
import { useShowLeftPanel } from "@/components/shared/three-panels"
import { MenuViewsContext } from "@/components/shared/notes/menu-views-context"
import { MenuBand, MenuSwitchRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { InlineError } from "@/components/ui/inline-error"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { getPixabayKeyErrorMessage, loadPixabayKeyStatus, savePixabayKey } from "@/lib/api/pomodoro/admin-pixabay"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import {
  BREAK_MESSAGE_MAX,
  PIXABAY_DAILY_LIMIT_MAX,
  POMODORO_SETTINGS_TABS,
  SHARE_DAILY_LIMIT_MAX,
  freeChoices,
  type AppSettingValue,
} from "@/lib/pomodoro/app-settings"

/**
 * The app's own settings, in Flowfly's left ⋮ since 1 Jan 2027, where they had
 * been eleven pages under Settings (Tyler: "move settings from settings page
 * into 3 panels dashboard 3 dot dropdown where appropriate"). A single field
 * changes on its row, three or more that belong together fold under a heading,
 * and only Seasons and Made-up members open a view. Everything saves itself.
 * See `workspace/docs/admin-settings.md`.
 */

const pickedOrNone = (value: string) => (value === "none" ? null : value)

/** Which setting the ⋮ was opened on, from a link such as `/admin/flowfly?settings=pomodoro-seasons`. */
type SettingsAsk = string | null

/** Opens the ⋮ at Settings when the address asks for one. Drawn inside the frame, so a phone brings the left panel up first. */
export function OpenAskedSettings({ asked, open }: { asked: string | undefined; open: (asked: string) => void }) {
  const showLeft = useShowLeftPanel()
  const latest = React.useRef({ showLeft, open })
  React.useEffect(() => {
    latest.current = { showLeft, open }
  })
  React.useEffect(() => {
    if (!asked) return
    latest.current.showLeft?.()
    latest.current.open(asked)
  }, [asked])
  return null
}

/** The single rows. */
export function FlowflySettings({ ask }: { ask: SettingsAsk }) {
  const { loaded, error, retry } = useAppSettings()
  const save = useSettingSave()
  const show = React.useContext(MenuViewsContext)?.show
  const ready = loaded !== null
  React.useEffect(() => {
    if (ready && (ask === POMODORO_SETTINGS_TABS.seasons || ask === POMODORO_SETTINGS_TABS.madeUpMembers)) show?.(ask)
  }, [ask, ready, show])
  if (error) return <ErrorRow message={error} onRetry={retry} />
  if (!loaded) return <LoadingRow label="Loading Flowfly's settings…" className="px-1.5 py-2" />
  const { settings, catalog } = loaded
  const pauses = settings["safety.pause"]
  const breaks = settings["break.look"]
  const seasons = settings["media.seasons"]
  const madeUp = settings["simulated.accounts"]
  return (
    <>
      <MenuSwitchRow
        id="Pause new rooms"
        icon={<ShieldAlertIcon />}
        label="Pause new rooms"
        tip={'For a spam wave. Opening or booking a room says "New rooms are paused for a little while." Rooms already open carry on. It works at once and stays on until you turn it off.'}
        on={pauses.newRooms}
        onChange={(newRooms) => void save.now("safety.pause", { ...pauses, newRooms })}
      />
      <MenuSwitchRow
        id="Pause all chat"
        icon={<MessageSquareOffIcon />}
        label="Pause all chat"
        tip={'For a spam wave. Every room\'s message box says "Chat is paused for a little while." and nothing can be sent. It works at once and stays on until you turn it off.'}
        on={pauses.chat}
        onChange={(chat) => void save.now("safety.pause", { ...pauses, chat })}
      />
      <PickRow
        icon={<CoffeeIcon />}
        label="Break background"
        tip="Replaces everybody's own background while a short or long break is on, on the timer and in rooms. Only free, Live backgrounds, because guests take breaks too."
        options={freeChoices(catalog, "background", "None: everybody keeps their own background")}
        selected={breaks.background ?? "none"}
        onPick={(value) => void save.now("break.look", { ...breaks, background: pickedOrNone(value) })}
      />
      <WordsRow
        icon={<MessageSquareTextIcon />}
        label="Break message"
        tip={`Encouragement or a tip, shown on the break card under the heading. Line breaks are kept. Empty shows nothing. At most ${BREAK_MESSAGE_MAX} characters.`}
        shown={breaks.message.trim() || null}
        value={breaks.message}
        placeholder="You're doing great. Drink some water before the next round."
        refusal={breakMessageRefusal}
        onChange={(message) => {
          const refusal = breakMessageRefusal(message)
          if (refusal) save.refuse("break.look", refusal)
          else save.soon("break.look", { ...breaks, message })
        }}
        onLeave={() => save.flush("break.look")}
      />
      <MenuSwitchRow
        id="Notion timer"
        icon={<TimerIcon />}
        label="Notion timer"
        tip="The timer people paste into a Notion embed block, at /embed/timer on this site. Off, every Notion page holding it shows one line saying the timer is turned off, with a link to the full site. It always runs as a guest, so its focuses never reach anybody's Stats."
        on={settings["embed.notionTimer"]}
        onChange={(on) => void save.now("embed.notionTimer", on)}
      />
      <MenuSwitchRow
        id="AI generation"
        icon={<SparklesIcon />}
        label="AI generation"
        tip="AI backgrounds and sounds, the Pro perk on My uploads. Off, nobody sees them, admins included. The plans page and Settings → Plan leave them out, My uploads has no generator, and nobody can make one or buy AI credits. Files already made stay where they are."
        on={settings["ai.generation"]}
        onChange={(on) => void save.now("ai.generation", on)}
      />
      <PixabayKeyRow asked={ask === POMODORO_SETTINGS_TABS.pixabay} />
      <MenuViewRow
        id={POMODORO_SETTINGS_TABS.seasons}
        icon={<CalendarDaysIcon />}
        label="Seasons"
        value={seasons.length || "None"}
        empty={!seasons.length}
        view={(leave) => <SeasonsView seasons={seasons} catalog={catalog} save={save} onLeave={leave} />}
      />
      <MenuViewRow
        id={POMODORO_SETTINGS_TABS.madeUpMembers}
        icon={<BotIcon />}
        label="Made-up members"
        value={madeUp.paused ? "Paused" : madeUp.target}
        empty={madeUp.paused}
        view={(leave) => <MadeUpView settings={settings} save={save} onLeave={leave} />}
      />
    </>
  )
}

const breakMessageRefusal = (message: string) =>
  message.length > BREAK_MESSAGE_MAX ? `The message can be at most ${BREAK_MESSAGE_MAX} characters, and this is ${message.length}.` : null

/** The groups of three or more, each folding under its own heading. */
export function FlowflySettingGroups({ ask }: { ask: SettingsAsk }) {
  // The rows above say that they are loading, or why they could not be read.
  const { loaded } = useAppSettings()
  const save = useSettingSave()
  if (!loaded) return null
  const { settings, catalog } = loaded
  const defaults = settings["media.defaults"]
  const sharing = settings["sharing.rules"]
  return (
    <>
      <MenuBand
        storageId="pomodoro-media-defaults"
        icon={<ImageIcon />}
        title="Backgrounds and sounds"
        tip="What guests, and members who never picked their own, see and hear."
        openWhen={ask === POMODORO_SETTINGS_TABS.media}
      >
        <MenuSwitchRow
          id="Shuffle"
          icon={<ShuffleIcon />}
          label="Shuffle"
          tip="For guests, and members who haven't picked their own. A new sound and background come each time the sound ends, from the free ones for guests. Off, they get the two defaults below."
          on={settings["media.shuffleUnset"]}
          onChange={(on) => void save.now("media.shuffleUnset", on)}
        />
        <PickRow
          icon={<MusicIcon />}
          label="Default sound"
          tip="Only free, Live sounds, because guests get it too."
          options={freeChoices(catalog, "sound", "None: a random one for guests, silence for members")}
          selected={defaults.sound ?? "none"}
          onPick={(value) => void save.now("media.defaults", { ...defaults, sound: pickedOrNone(value) })}
        />
        <PickRow
          icon={<ImageIcon />}
          label="Default background"
          tip="Also what anybody gets when the background they picked is made a Draft or deleted."
          options={freeChoices(catalog, "background", "None: a random one for guests, Lofi girl for members")}
          selected={defaults.background ?? "none"}
          onPick={(value) => void save.now("media.defaults", { ...defaults, background: pickedOrNone(value) })}
        />
      </MenuBand>
      <MenuBand
        storageId="pomodoro-member-uploads"
        icon={<ImageUpIcon />}
        title="Uploads and sharing"
        tip="What members upload, and what stops a shared file reaching strangers before anybody has looked at it."
      >
        <MenuSwitchRow
          id="Check first shares"
          icon={<ShieldCheckIcon />}
          label="Check first shares"
          tip={'A member\'s first shared file waits in Needs you until an admin approves it. After one approval, that member\'s shares go straight out. Off, every share goes out at once.'}
          on={sharing.approveFirst}
          onChange={(approveFirst) => void save.now("sharing.rules", { ...sharing, approveFirst })}
        />
        <NumberRow
          icon={<GaugeIcon />}
          label="Shares a day"
          name="Files one account may share a day"
          value={sharing.dailyLimit}
          min={1}
          max={SHARE_DAILY_LIMIT_MAX}
          onChange={(dailyLimit) => save.soon("sharing.rules", { ...sharing, dailyLimit })}
          onLeave={() => save.flush("sharing.rules")}
        />
        <MenuSwitchRow
          id="AI names and tags"
          icon={<TagsIcon />}
          label="AI names and tags"
          tip="Suggests a name and tags in the upload window. One small call per file from its file name, a fraction of a cent each, shown on the AI usage page as pomodoro upload labels. Needs the Anthropic key in Settings → AI."
          on={settings["uploads.aiLabels"]}
          onChange={(on) => void save.now("uploads.aiLabels", on)}
        />
        <NumberRow
          icon={<LinkIcon />}
          label="Pixabay links a day"
          name="Pixabay links one member may import a day"
          tip="Members paste Pixabay picture and video links in the upload window. Every import uses the site's one Pixabay key."
          value={settings["uploads.pixabayDailyLimit"]}
          min={1}
          max={PIXABAY_DAILY_LIMIT_MAX}
          onChange={(limit) => save.soon("uploads.pixabayDailyLimit", limit)}
          onLeave={() => save.flush("uploads.pixabayDailyLimit")}
        />
      </MenuBand>
      <RoomRows limits={settings["rooms.limits"]} save={save} openWhen={ask === POMODORO_SETTINGS_TABS.rooms} />
      <ChatRows
        words={settings["chat.blockedWords"]}
        speed={settings["chat.speed"].messagesPerMinute}
        save={save}
        openWhen={ask === POMODORO_SETTINGS_TABS.chat}
      />
      <NewAccountRows timer={settings["timer.newAccount"]} save={save} openWhen={ask === POMODORO_SETTINGS_TABS.newAccounts} />
    </>
  )
}

function RoomRows({ limits, save, openWhen }: { limits: AppSettingValue<"rooms.limits">; save: SettingSave; openWhen: boolean }) {
  const change = (patch: Partial<typeof limits>) => save.soon("rooms.limits", { ...limits, ...patch })
  const onLeave = () => save.flush("rooms.limits")
  return (
    <MenuBand
      storageId="pomodoro-room-limits"
      icon={<DoorClosedIcon />}
      title="Rooms"
      tip="How big a room can get, and how much one host can set up. Lowering a limit never takes anybody out of a room; it only refuses the next one."
      openWhen={openWhen}
    >
      <MenuSwitchRow
        id="Limit room size"
        icon={<UsersIcon />}
        label="Limit room size"
        tip={'Off, a room holds any number of people. The host can always come back into their own room. Someone turned away is told "This room is full."'}
        on={limits.maxPeople !== null}
        onChange={(on) => void save.now("rooms.limits", { ...limits, maxPeople: on ? 20 : null })}
      />
      {limits.maxPeople !== null ? (
        <NumberRow icon={<UsersRoundIcon />} label="People in a room" value={limits.maxPeople} min={2} max={500} onChange={(maxPeople) => change({ maxPeople })} onLeave={onLeave} />
      ) : null}
      <NumberRow
        icon={<CalendarSyncIcon />}
        label="Weekly rooms a host"
        value={limits.maxRepeatsPerHost}
        min={1}
        max={50}
        onChange={(maxRepeatsPerHost) => change({ maxRepeatsPerHost })}
        onLeave={onLeave}
      />
      <NumberRow
        icon={<MailIcon />}
        label="Invites a room"
        value={limits.maxInvitesPerRoom}
        min={1}
        max={200}
        onChange={(maxInvitesPerRoom) => change({ maxInvitesPerRoom })}
        onLeave={onLeave}
      />
    </MenuBand>
  )
}

/** The words as stored: one per line, lower case, no repeats. */
const blockedWords = (text: string) => [
  ...new Set(
    text
      .split("\n")
      .map((word) => word.trim().toLowerCase())
      .filter(Boolean)
  ),
]

function blockedWordsRefusal(text: string) {
  const words = blockedWords(text)
  if (words.some((word) => word.length > 40)) return "A blocked word can be at most 40 letters."
  if (words.length > 300) return "The list holds at most 300 words."
  return null
}

const WORD_RULES = [
  { value: "hold", label: "Held for review: only the writer sees it until an admin lets it through", short: "Held" },
  { value: "replace", label: "Sent, with the word turned into stars", short: "Starred" },
]

function ChatRows({
  words,
  speed,
  save,
  openWhen,
}: {
  words: AppSettingValue<"chat.blockedWords">
  speed: number
  save: SettingSave
  openWhen: boolean
}) {
  return (
    <MenuBand
      storageId="pomodoro-chat"
      icon={<MessageSquareTextIcon />}
      title="Room chat"
      tip="Words a message may not carry, and how fast one person may write."
      openWhen={openWhen}
    >
      <WordsRow
        icon={<BanIcon />}
        label="Blocked words"
        tip={'One per line. Whole words only, ignoring case, so "class" is never caught by "ass". Empty means no filter.'}
        shown={words.words.length ? `${words.words.length} ${plural(words.words.length, "word")}` : null}
        value={words.words.join("\n")}
        refusal={blockedWordsRefusal}
        onChange={(text) => {
          const refusal = blockedWordsRefusal(text)
          if (refusal) save.refuse("chat.blockedWords", refusal)
          else save.soon("chat.blockedWords", { ...words, words: blockedWords(text) })
        }}
        onLeave={() => save.flush("chat.blockedWords")}
      />
      <PickRow
        icon={<ShieldCheckIcon />}
        label="A message with one"
        options={WORD_RULES}
        selected={words.rule}
        onPick={(rule) => void save.now("chat.blockedWords", { ...words, rule: rule as typeof words.rule })}
      />
      <NumberRow
        icon={<GaugeIcon />}
        label="Messages a minute"
        name="Messages a minute, per person, in one room"
        value={speed}
        min={1}
        max={120}
        onChange={(messagesPerMinute) => save.soon("chat.speed", { messagesPerMinute })}
        onLeave={() => save.flush("chat.speed")}
      />
    </MenuBand>
  )
}

function NewAccountRows({ timer, save, openWhen }: { timer: AppSettingValue<"timer.newAccount">; save: SettingSave; openWhen: boolean }) {
  const field = (key: keyof typeof timer) => ({
    value: timer[key],
    min: 1,
    onChange: (value: number) => save.soon("timer.newAccount", { ...timer, [key]: value }),
    onLeave: () => save.flush("timer.newAccount"),
  })
  const minutes = (key: keyof typeof timer) => `${timer[key]} min`
  const sessions = (key: keyof typeof timer) => `${timer[key]} ${plural(timer[key], "session")}`
  return (
    <MenuBand
      storageId="pomodoro-new-account-timer"
      icon={<UserPlusIcon />}
      title="New accounts"
      tip="The timer a new account and a guest start with. Existing members keep their own settings."
      openWhen={openWhen}
    >
      <NumberRow icon={<AlarmClockIcon />} label="Focus" name="Focus, minutes" shown={minutes("focusMinutes")} max={90} {...field("focusMinutes")} />
      <NumberRow icon={<CoffeeIcon />} label="Short break" name="Short break, minutes" shown={minutes("shortBreakMinutes")} max={30} {...field("shortBreakMinutes")} />
      <NumberRow icon={<CoffeeIcon />} label="Long break" name="Long break, minutes" shown={minutes("longBreakMinutes")} max={60} {...field("longBreakMinutes")} />
      <NumberRow
        icon={<RepeatIcon />}
        label="Long break after"
        name="Sessions before a long break"
        shown={sessions("sessionsBeforeLongBreak")}
        max={8}
        {...field("sessionsBeforeLongBreak")}
        min={2}
      />
      <NumberRow icon={<TargetIcon />} label="Daily goal" name="Daily goal, sessions" shown={sessions("dailyGoalSessions")} max={20} {...field("dailyGoalSessions")} />
    </MenuBand>
  )
}

const PIXABAY_KEY_PATTERN = /^[\x21-\x7e]{10,100}$/

/**
 * The Pixabay API key that Import from Pixabay uses. It never reaches the
 * browser: this reads only whether one is saved and its last four characters.
 * A pasted key saves itself once it looks like one. Removing it asks first.
 */
function PixabayKeyRow({ asked }: { asked: boolean }) {
  const status = useLoad(loadPixabayKeyStatus, getPixabayKeyErrorMessage, { remember: "pomodoro-pixabay-key" })
  const [open, setOpen] = React.useState(asked)
  const [draft, setDraft] = React.useState("")
  const [problem, setProblem] = React.useState<string | null>(null)
  const [removing, setRemoving] = React.useState(false)
  const [remove, removeBusy] = useAsyncAction(getPixabayKeyErrorMessage)
  const save = useAutoSave(getPixabayKeyErrorMessage)
  const keyId = React.useId()
  const key = status.data

  // `typed` rides in as an argument: the waiting save stores exactly what was
  // typed when it was set going, and clears the box only if it still says so.
  const store = (typed: string) => async () => {
    status.setData(await savePixabayKey(typed.trim()))
    setDraft((current) => (current === typed ? "" : current))
  }
  /** Half a key is not sent. Leaving the box says what is wrong with it. */
  const finish = () => {
    if (draft.trim() && !PIXABAY_KEY_PATTERN.test(draft.trim())) {
      setProblem("That does not look like a Pixabay key. Copy the whole key from pixabay.com/api/docs, with no spaces.")
      return
    }
    save.flush("pixabay")
  }

  return (
    <BoxRow
      icon={<KeyRoundIcon />}
      label="Pixabay key"
      value={key ? (key.configured ? key.maskedTail ?? "Saved" : key.unreadable ? "Paste it again" : "None") : status.error ? "Couldn't load" : "Loading…"}
      empty={!key?.configured}
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setRemoving(false)
      }}
      onLeave={() => save.flush("pixabay")}
    >
      {status.error && !key ? (
        <ErrorRow message={status.error} onRetry={status.retry} />
      ) : !key ? (
        <LoadingRow label="Loading the Pixabay key…" />
      ) : removing ? (
        <>
          <div className="grid gap-1 text-sm">
            <p className="font-semibold">Remove the Pixabay key?</p>
            <p className="text-muted-foreground">
              Import from Pixabay stops fetching pictures and videos until a key is saved again. Links already importing are refused with that reason.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" disabled={removeBusy} onClick={() => setRemoving(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={removeBusy}
              onClick={() =>
                void remove(async () => {
                  status.setData(await savePixabayKey(null))
                  setRemoving(false)
                })
              }
            >
              Remove key
            </Button>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <FieldLabel
            htmlFor={keyId}
            hint="What Import from Pixabay uses to copy pictures and videos onto Backgrounds. A free one comes with a Pixabay account at pixabay.com/api/docs. Music links need no key. It is scrambled before it is stored, and only its last four characters are ever shown again."
          >
            Pixabay API key
          </FieldLabel>
          <Input
            id={keyId}
            type="password"
            autoComplete="off"
            placeholder={key.configured ? "Paste a new key to replace it" : "Paste the key to save it"}
            value={draft}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${keyId}-problem` : undefined}
            onChange={(event) => {
              const typed = event.target.value
              setProblem(null)
              setDraft(typed)
              if (PIXABAY_KEY_PATTERN.test(typed.trim())) save.soon("pixabay", store(typed))
              else save.cancel("pixabay")
            }}
            onBlur={finish}
            onKeyDown={(event) => {
              if (event.key === "Enter") finish()
            }}
          />
          {problem ? <InlineError id={`${keyId}-problem`}>{problem}</InlineError> : null}
          {key.unreadable ? (
            <InlineError>
              The saved key can no longer be read, because the server's secret storage key changed or went missing. Paste the key again.
            </InlineError>
          ) : null}
          {key.configured || key.unreadable ? (
            <Button type="button" variant="outline" size="sm" className="justify-self-end" onClick={() => setRemoving(true)}>
              Remove
            </Button>
          ) : null}
        </div>
      )}
    </BoxRow>
  )
}
