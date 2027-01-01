import { CalendarHeartIcon, CalendarPlusIcon, ClockIcon, GaugeIcon, HeartIcon, MessageCircleIcon, SmartphoneIcon, TargetIcon } from "lucide-react"

import { MenuBand } from "@/components/shared/notes/menu-views"
import { Button } from "@/components/ui/button"
import { NumberField } from "@/components/ui/number-field"
import { FACEBOOK_PACE, type DatingApp } from "@/lib/dating/options"
import { hourWindowsOverlap, replyWaitWords, swipeWindows, swipeWindowWords, type DatingRules } from "@/lib/dating/settings"
import { plural } from "@/lib/format/plural"

import { AskedRowContext, FieldRow, HoursPick, LimitField, MessageLimitRows, ReplyRows } from "./settings-rows"
import type { DatingSettingsStore } from "./use-dating-settings"

/** The rows Overview's Change buttons open. */
export const LIKE_AT_ROW = "date-rules like-at"
export const SWIPING_HOURS_ROW = "date-rules hours-1"
const SWIPING_ROWS: readonly (string | null)[] = [LIKE_AT_ROW, SWIPING_HOURS_ROW]

/** "4 messages", for the two rows about asking for a date. Their boxes say that it is each. */
function messagesWords(count: number): string {
  return `${count} ${plural(count, "message")}`
}

/** A dating app's rules, in its own view: how the AI swipes and replies there, and the limits that keep the account looking like one person with a phone. */
export function AppRules({
  app,
  values,
  set,
  commit,
  openPair,
  row,
  onRowOpened,
}: {
  app: DatingApp
  values: DatingRules
  set: (patch: Partial<DatingRules>, at?: "now" | "soon") => void
  commit: () => void
  openPair: DatingSettingsStore["openPair"]
  /** One of its rows, to open at once. */
  row: string | null
  onRowOpened: () => void
}) {
  const facebook = app === "facebook"
  const windows = swipeWindows(values)
  const keep = (slot: 1 | 2, start: number | null, end: number | null) => set(slot === 1 ? { scheduleStart: start, scheduleEnd: end } : { scheduleStart2: start, scheduleEnd2: end }, "now")
  /** One hour of the first or the second window. Picking one when its window is empty fills the other. */
  const pickHour = (slot: 1 | 2, side: "start" | "end", hour: number) => {
    const now = windows.find((window) => window.slot === slot)
    if (now) return side === "start" ? keep(slot, hour, now.end) : keep(slot, now.start, hour)
    // Three hours away, or as many as leave the other window alone.
    const other = windows.find((window) => window.slot !== slot)
    const lengths = [3, 2, 1].map((hours) => (side === "start" ? { start: hour, end: (hour + hours) % 24 } : { start: (hour + 24 - hours) % 24, end: hour }))
    const fits = lengths.find((window) => !other || !hourWindowsOverlap(window, other)) ?? lengths[0]
    keep(slot, fits.start, fits.end)
  }
  /** One window as one row, with its start and end in the box it opens. */
  const windowRow = (slot: 1 | 2, label: string, none: string) => {
    const window = windows.find((item) => item.slot === slot)
    return (
      <FieldRow
        id={slot === 1 ? SWIPING_HOURS_ROW : "date-rules hours-2"}
        icon={<ClockIcon />}
        label={label}
        value={window ? swipeWindowWords([window]) : none}
        empty={!window}
        tip="The same hours run every day, on the phone's own clock."
        footer={
          window ? (
            <Button type="button" variant="outline" size="sm" onClick={() => keep(slot, null, null)}>
              Delete these hours
            </Button>
          ) : undefined
        }
      >
        <HoursPick id={`date-hours-${slot}`} hours={window ?? null} onPick={(side, hour) => pickHour(slot, side, hour)} />
        {window ? null : <p className="text-xs text-muted-foreground">Pick one and the other is filled in.</p>}
      </FieldRow>
    )
  }
  const wait = replyWaitWords(values.replyDelayMin, values.replyDelayMax)
  return (
    <AskedRowContext.Provider value={{ row, onOpened: onRowOpened }}>
      <MenuBand
        storageId="date-rules-swiping"
        icon={<HeartIcon />}
        title="Swiping"
        tip={
          windows.length
            ? `Swiping runs by itself from ${swipeWindowWords(windows)} every day, on the phone's own clock. It starts up to 20 minutes in, at another minute each day, and takes two breaks of 2 to 5 minutes an hour. Stop inside those hours holds it until they next start.`
            : "No schedule: swiping runs when you click Start swiping."
        }
        openWhen={SWIPING_ROWS.includes(row)}
      >
        <FieldRow
          id={LIKE_AT_ROW}
          icon={<TargetIcon />}
          label="Like at"
          title="Like when the score is this or more"
          value={`${values.likeAbove} or more`}
          tip="A card scoring 95 or more gets a Super Like instead, at most one a day."
        >
          <NumberField
            id="date-like-above"
            label="Like when the score is this or more"
            labelClassName="sr-only"
            value={values.likeAbove}
            min={0}
            max={100}
            onChange={(value) => set({ likeAbove: value })}
            onCommit={commit}
          />
        </FieldRow>
        {windowRow(1, "Swiping hours", "No schedule")}
        {windowRow(2, "Second hours", "None")}
      </MenuBand>
      <MenuBand
        storageId="date-rules-replies"
        icon={<MessageCircleIcon />}
        title="Replies"
        tip={
          values.automate
            ? values.replyPace === "theirs"
              ? `The AI sends its replies without waiting for you, about as long after theirs as they take to answer you, and always ${wait} after. A new chat gets a random wait between the two.`
              : `The AI sends its replies without waiting for you, ${wait} after theirs.`
            : "You click Send on each reply."
        }
      >
        <ReplyRows id="date" values={values} set={set} commit={commit} openPair={openPair} />
        <FieldRow
          id="date-rules date-after"
          icon={<CalendarPlusIcon />}
          label="Suggest a date at"
          title="Suggest a date at this many messages each"
          value={messagesWords(values.dateAfter)}
          tip="From here on the AI suggests meeting when the chat is going well."
        >
          <NumberField
            id="date-date-after"
            label="Suggest a date at this many messages each"
            labelClassName="sr-only"
            value={values.dateAfter}
            min={1}
            max={30}
            onChange={(value) => set({ dateAfter: value })}
            onCommit={commit}
          />
        </FieldRow>
        <FieldRow
          id="date-rules date-now"
          icon={<CalendarHeartIcon />}
          label="Ask now at"
          title="Ask now at this many messages each"
          value={messagesWords(values.dateNowAt)}
          tip="With no date suggested yet, the AI suggests one in its next message."
        >
          <NumberField
            id="date-date-now"
            label="Ask now at this many messages each"
            labelClassName="sr-only"
            value={values.dateNowAt}
            min={1}
            max={30}
            onChange={(value) => set({ dateNowAt: value })}
            onCommit={commit}
          />
        </FieldRow>
      </MenuBand>
      <MenuBand
        storageId="date-rules-limits"
        icon={<SmartphoneIcon />}
        title="Limits"
        tip={
          facebook
            ? `On Facebook Dating never more than ${FACEBOOK_PACE.swipesPerDay} swipes a day and ${FACEBOOK_PACE.swipesPerHour} an hour, because a ban there loses the whole Facebook account.`
            : "Swipes are kept 4 to 9 seconds apart."
        }
      >
        <FieldRow id="date-rules swipes-hour" icon={<GaugeIcon />} label="Swipes an hour" value={String(values.swipesPerHour)}>
          <NumberField
            id="date-swipes-hour"
            label="Swipes an hour"
            labelClassName="sr-only"
            value={values.swipesPerHour}
            min={1}
            max={facebook ? FACEBOOK_PACE.swipesPerHour : 300}
            onChange={(value) => set({ swipesPerHour: value })}
            onCommit={commit}
          />
        </FieldRow>
        <FieldRow
          id="date-rules swipes-day"
          icon={<GaugeIcon />}
          label="Swipes a day"
          value={String(values.swipesPerDay)}
          tip="Counted from midnight on the phone's own clock. At this number swiping stops until midnight."
        >
          <NumberField
            id="date-swipes-day"
            label="Swipes a day"
            labelClassName="sr-only"
            value={values.swipesPerDay}
            min={1}
            max={facebook ? FACEBOOK_PACE.swipesPerDay : 2_000}
            onChange={(value) => set({ swipesPerDay: value })}
            onCommit={commit}
          />
        </FieldRow>
        <FieldRow
          id="date-rules likes-day"
          icon={<HeartIcon />}
          label="Likes a day"
          value={values.likesPerDay === null ? "No limit" : String(values.likesPerDay)}
          empty={values.likesPerDay === null}
          tip="Likes and Super Likes since midnight on the phone's own clock. At this number the AI stops swiping until midnight. Your own Like on a card still goes through."
        >
          <LimitField id="date-likes-day" label="Likes a day" max={2_000} value={values.likesPerDay} onChange={(likesPerDay) => set({ likesPerDay })} onCommit={commit} />
        </FieldRow>
        <MessageLimitRows id="date" values={values} set={set} commit={commit} />
      </MenuBand>
    </AskedRowContext.Provider>
  )
}
