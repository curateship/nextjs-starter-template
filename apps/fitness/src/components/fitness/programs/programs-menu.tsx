import * as React from "react"
import { BellIcon, CalendarSyncIcon, CopyIcon, DumbbellIcon, FlameIcon, RefreshCwIcon, UserPlusIcon, UsersIcon, VenusAndMarsIcon } from "lucide-react"

import { useAutoSave } from "@/components/fitness/program/program-data"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { UnitsFields } from "@/components/fitness/settings/units-fields"
import { SettingsSwitchRow } from "@/components/settings/settings-switch-row"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuChoiceRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { changeMyCoach, type MyCoach } from "@/lib/api/fitness/coaching"
import { loadOwnUnits, saveMyUnits } from "@/lib/api/fitness/pages"
import { changeCalendarFeed, loadCalendarFeed, loadFitnessSettings, saveFitnessSetting } from "@/lib/api/fitness/profile"
import type { AppSettingKey, AppSettingValue, FitnessAppSettings, OwnUnits } from "@/lib/fitness/app-settings"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Fitness's settings, in the Settings tab of the Programs dashboard's left ⋮
 * (Tyler, 1 Jan 2027, Part 22). They were four tabs under Settings, App
 * settings. Every change saves itself.
 *
 * - **Everybody:** their own calendar feed, their coaches when they have one,
 *   and their own units and plates.
 * - **The site admin alone:** warm-ups, the sex lifts are compared by, what a
 *   new account starts with, and the reminders. The server refuses anybody else.
 */

/** The one-line rows: each opens its own view or drops its few choices. */
export function ProgramsSettingsRows({
  coaches,
  isAdmin,
  onChanged,
}: {
  coaches: readonly MyCoach[]
  isAdmin: boolean
  onChanged: () => Promise<unknown>
}) {
  const linked = coaches.filter((coach) => coach.accepted)
  return (
    <>
      <CalendarFeedRow />
      {linked.length ? (
        <MenuViewRow
          id="fitness-coaches"
          icon={<UsersIcon />}
          label="My coaches"
          value={linked.length}
          view={(leave) => <CoachesView coaches={linked} onLeave={leave} />}
        />
      ) : null}
      <MyUnitsRow onChanged={onChanged} />
      {isAdmin ? <AdminRows /> : null}
    </>
  )
}

function Reading({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return error ? <ErrorRow message={error} onRetry={onRetry} /> : <LoadingRow label="Loading…" />
}

function MyUnitsRow({ onChanged }: { onChanged: () => Promise<unknown> }) {
  const read = useLoad(loadOwnUnits, getFitnessErrorMessage, { remember: "fitness-own-units" })
  const save = useAutoSave()
  const change = (next: Partial<OwnUnits>) => {
    const before = read.data
    if (!before) return
    read.setData((was) => was && { ...was, ...next })
    void save.now("units", () => saveMyUnits(next)).then((saved) => {
      // A refused save shows what is really kept.
      if (saved) void onChanged()
      else read.retry()
    })
  }
  return (
    <MenuViewRow
      id="fitness-my-units"
      icon={<DumbbellIcon />}
      label="Units and plates"
      value={read.data?.unit}
      view={(leave) => (
        <DropdownView title="Units and plates" tip="Yours alone. Nobody else's numbers move." onLeave={leave}>
          {read.data ? <UnitsFields units={read.data} onChange={change} /> : <Reading error={read.error} onRetry={read.retry} />}
        </DropdownView>
      )}
    />
  )
}

/** The app-wide answers. Only what changed is sent, so two quick changes never undo each other. */
function useAppSettings() {
  const read = useLoad(loadFitnessSettings, getFitnessErrorMessage, { remember: "fitness-app-settings" })
  const save = useAutoSave()
  function change<K extends AppSettingKey>(key: K, next: Partial<AppSettingValue<K>>) {
    if (!read.data) return
    read.setData((was) => was && ({ ...was, [key]: { ...was[key], ...next } } as FitnessAppSettings))
    void save.now(key, () => saveFitnessSetting(key, next)).then((saved) => (saved ? undefined : read.retry()))
  }
  return { ...read, change }
}

const ON_OFF = [
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
]
const SEXES = [
  { value: "none", label: "None" },
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
]

/** What counts for everybody on the site, for its admin. */
function AdminRows() {
  const settings = useAppSettings()
  const { data, change } = settings
  const reading = <Reading error={settings.error} onRetry={settings.retry} />
  return (
    <>
      {data ? (
        <>
          <MenuChoiceRow
            id="fitness-warm-ups"
            icon={<FlameIcon />}
            label="Warm-up sets"
            tip="For everybody on the site. Before each heavy exercise: the empty bar for 10, then 40, 60 and 80 out of 100 of the working weight. They never count toward records."
            value={data.workouts.warmupsOn ? "On" : "Off"}
            options={ON_OFF}
            selected={data.workouts.warmupsOn ? "on" : "off"}
            onPick={(next) => change("workouts", { warmupsOn: next === "on" })}
          />
          <MenuChoiceRow
            id="fitness-sex"
            icon={<VenusAndMarsIcon />}
            label="Sex"
            tip="For everybody on the site. Only used to compare an exercise with others of the same size and sex. None hides those comparisons."
            value={SEXES.find((each) => each.value === (data.workouts.sex ?? "none"))?.label}
            empty={!data.workouts.sex}
            options={SEXES}
            selected={data.workouts.sex ?? "none"}
            onPick={(next) => change("workouts", { sex: next === "none" ? null : (next as "male" | "female") })}
          />
        </>
      ) : null}
      <MenuViewRow
        id="fitness-new-accounts"
        icon={<UserPlusIcon />}
        label="New accounts"
        view={(leave) => (
          <DropdownView title="New accounts" tip="What somebody starts with the first time they open Fitness. Nobody who is already here changes." onLeave={leave}>
            {data ? (
              <UnitsFields
                units={{ ...data.units, weeklyGoal: data.workouts.weeklyGoal }}
                onChange={({ weeklyGoal, ...units }) => {
                  if (weeklyGoal !== undefined) change("workouts", { weeklyGoal })
                  if (Object.keys(units).length) change("units", units)
                }}
              />
            ) : (
              reading
            )}
          </DropdownView>
        )}
      />
      <MenuViewRow
        id="fitness-site-reminders"
        icon={<BellIcon />}
        label="Reminders"
        value={data ? (remindersGoOut(data.reminders) ? "On" : "Off") : null}
        empty={data ? !remindersGoOut(data.reminders) : true}
        view={(leave) => (
          <DropdownView title="Reminders" tip="For everybody on the site. Each person gets them on their own clock." onLeave={leave}>
            {data ? <ReminderFields reminders={data.reminders} onChange={(next) => change("reminders", next)} /> : reading}
          </DropdownView>
        )}
      />
    </>
  )
}

type Reminders = AppSettingValue<"reminders">

const remindersGoOut = (reminders: Reminders) =>
  reminders.remindersOn || reminders.nudgeOn || reminders.checkInOn || reminders.photoReminderOn

function ReminderFields({ reminders, onChange }: { reminders: Reminders; onChange: (change: Partial<Reminders>) => void }) {
  const id = React.useId()
  const [time, setTime] = React.useState(reminders.time)
  function commitTime() {
    if (time === reminders.time) return
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return showErrorToast("Pick a time of day, such as 07:00.")
    onChange({ time })
  }
  return (
    <>
      <SettingsSwitchRow id={`${id}-on`} checked={reminders.remindersOn} onCheckedChange={(remindersOn) => onChange({ remindersOn })} label="On workout days" />
      <SettingsSwitchRow
        id={`${id}-nudge`}
        checked={reminders.nudgeOn}
        onCheckedChange={(nudgeOn) => onChange({ nudgeOn })}
        label="The day after a missed workout"
        hint="One nudge per missed workout, never one a day after it."
      />
      <SettingsSwitchRow
        id={`${id}-check-in`}
        checked={reminders.checkInOn}
        onCheckedChange={(checkInOn) => onChange({ checkInOn })}
        label="Weekly check-in, with a coach"
        hint="On Sundays: bodyweight, sleep, stress, how training felt and a note to the coach."
      />
      <SettingsSwitchRow
        id={`${id}-photo`}
        checked={reminders.photoReminderOn}
        onCheckedChange={(photoReminderOn) => onChange({ photoReminderOn })}
        label="When a photo day is due"
        hint="Four weeks after their last photo day, once, until they save the next one."
      />
      <div className="grid grid-cols-2 items-end gap-3">
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${id}-time`}>Send at</FieldLabel>
          <Input
            id={`${id}-time`}
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            onBlur={commitTime}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return
              event.preventDefault()
              commitTime()
            }}
          />
        </div>
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${id}-channel`}>Send it by</FieldLabel>
          <Select value={reminders.channel} onValueChange={(channel) => onChange({ channel: channel as Reminders["channel"] })}>
            <SelectTrigger id={`${id}-channel`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="bell">The bell</SelectItem>
              <SelectItem value="email">Email</SelectItem>
              <SelectItem value="both">Both</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </>
  )
}

/** The signed-in person's own calendar feed. The address carries their own secret, so nobody else ever sees it. */
function CalendarFeedRow() {
  const read = useLoad(loadCalendarFeed, getFitnessErrorMessage, { remember: "fitness-calendar-feed" })
  const url = read.data?.url
  const [run, busy] = useAsyncAction(getFitnessErrorMessage)
  const change = (action: "reset" | "off") => void run(async () => read.setData(await changeCalendarFeed(action)))
  const addressId = React.useId()

  async function copy() {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      showErrorToast("The address couldn't be copied. Select it and copy it by hand.")
    }
  }

  return (
    <MenuViewRow
      id="fitness-calendar-feed"
      icon={<CalendarSyncIcon />}
      label="Calendar feed"
      value={read.data ? (url ? "On" : "Off") : null}
      empty={!url}
      view={(leave) => (
        <DropdownView
          title="Calendar feed"
          tip="Your planned workouts in Google Calendar or Apple Calendar. It only goes one way: moving an event there doesn't move the workout. The address is yours alone."
          // The buttons are in the grey footer, as in every dropdown (Tyler, 1 Jan 2027).
          footer={
            !read.data ? undefined : url ? (
              <>
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => change("off")}>
                  Turn off
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => change("reset")}>
                  <RefreshCwIcon />
                  New address
                </Button>
              </>
            ) : (
              <Button type="button" size="sm" disabled={busy} onClick={() => change("reset")}>
                Turn on
              </Button>
            )
          }
          onLeave={leave}
        >
          {!read.data ? (
            <Reading error={read.error} onRetry={read.retry} />
          ) : url ? (
            <div className="grid gap-2">
              <FieldLabel htmlFor={addressId} hint="Paste it into Google Calendar, Other calendars, From URL.">
                Your address
              </FieldLabel>
              <div className="flex gap-2">
                <Input id={addressId} readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
                <Button type="button" variant="outline" size="icon" aria-label="Copy the address" onClick={() => void copy()}>
                  <CopyIcon />
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">The feed is off.</p>
          )}
        </DropdownView>
      )}
    />
  )
}

/** Who coaches the person: whether each may see their photos, and Remove (pick 103). */
function CoachesView({ coaches, onLeave }: { coaches: readonly MyCoach[]; onLeave: () => void }) {
  const [act, busy] = useProgramAction()
  const [removing, setRemoving] = React.useState<string | null>(null)
  return (
    <DropdownView title="My coaches" onLeave={onLeave}>
      <ul className="grid gap-4">
        {coaches.map((coach) => (
          <li key={coach.coachId} className="grid gap-2">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-medium">{coach.name}</span>
              <span className="relative shrink-0">
                <Button type="button" variant="ghost" size="sm" className="text-destructive" disabled={busy} onClick={() => setRemoving(coach.coachId)}>
                  Remove
                </Button>
                <QuestionDropdown
                  open={removing === coach.coachId}
                  onOpenChange={(open) => (open ? undefined : setRemoving(null))}
                  title={`Remove ${coach.name}?`}
                  description="They stop seeing your programs, workouts and photos straight away. They can ask again later."
                  confirmLabel="Remove coach"
                  destructive
                  loading={busy}
                  onConfirm={() => void act(() => changeMyCoach({ action: "remove", coachId: coach.coachId })).then((done) => (done ? setRemoving(null) : undefined))}
                />
              </span>
            </div>
            <SettingsSwitchRow
              id={`coach-photos-${coach.coachId}`}
              checked={coach.photosAllowed}
              disabled={busy}
              onCheckedChange={(allowed) => void act(() => changeMyCoach({ action: "photos", coachId: coach.coachId, allowed }))}
              label="Let them see my before and after photos"
            />
          </li>
        ))}
      </ul>
    </DropdownView>
  )
}
