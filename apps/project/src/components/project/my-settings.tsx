import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { BriefcaseIcon, ClockIcon, CloudSunIcon, GlobeIcon, SunriseIcon } from "lucide-react"

import { MyNoticeSwitches } from "@/components/project/my-notice-switches"
import { LEFT_MENU_WIDTH } from "@/components/project/project-menu"
import { SavedField, SettingsBoxRow, wrongTime } from "@/components/project/settings-rows"
import { TimeZoneSelect, ZoneChoices } from "@/components/project/time-zone-select"
import { type CoverEverywhere, CoverViewRow, LockRow } from "@/components/shared/notes/page-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { saveMyCheckinTime, type CheckinClock } from "@/lib/api/project/checkins"
import { saveMyCity, saveMyHours } from "@/lib/api/project/daily-card"
import { saveMemberTitle } from "@/lib/api/project/team-running"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { DAILY_LIMITS, DAY_PART_LABEL, DAY_PARTS, type DayHours, type DayPart, hoursInOrder } from "@/lib/project/daily-card"
import { clockLabel } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS } from "@/lib/project/rules"
import { useTeamId } from "@/lib/project/team-scope"
import { useZoneRows } from "@/lib/project/zone-rows"

/** Runs a save, and draws the dashboard again once it is in. */
function useAgain() {
  const router = useRouter()
  const [run, busy] = useAsyncAction(getProjectErrorMessage)
  const again = async (work: () => Promise<unknown>) => {
    const ok = await run(work)
    if (ok) await router.invalidate()
    return ok
  }
  return { again, busy }
}

/**
 * My settings on My dashboard, for the site admin and for everyone else, behind
 * the ⋮ in the left panel's header (Tyler, 6 Nov 2026: "it needs to be replaced
 * with a 3 vertical icon"). Two tabs since 1 Jan 2027: Settings has the page's
 * cover, the dashboard's own rows and Lock blocks at the foot, and
 * Notifications the bell notices I get (Tyler: "Notification should have its
 * own tab").
 */
export function MySettingsMenu({
  page,
  everywhere,
  rows,
  notices,
}: {
  /** My own page on the left: its cover and its lock. */
  page: {
    cover: { url: string | null; images: string[] }
    locked: boolean
    saveCover: (cover: { coverUrl: string; coverImages: string[] }) => Promise<unknown>
    saveLock: (locked: boolean) => Promise<unknown>
  }
  /** Puts the cover on every other dashboard too, for whoever may. */
  everywhere?: CoverEverywhere
  rows: React.ReactNode
  notices: React.ComponentProps<typeof MyNoticeSwitches>
}) {
  const { again, busy } = useAgain()
  return (
    <TabbedMenu
      flat
      label="My settings"
      align="start"
      width={LEFT_MENU_WIDTH}
      tabs={[
        {
          value: "settings",
          label: "Settings",
          content: (
            <div className="grid p-1.5">
              <CoverViewRow
                cover={{
                  ...page.cover,
                  busy,
                  set: ({ url, images }) => void again(() => page.saveCover({ coverUrl: url ?? "", coverImages: images })),
                }}
                everywhere={everywhere}
              />
              {rows}
            </div>
          ),
          footer: <LockRow locked={page.locked} busy={busy} onLock={(locked) => void again(() => page.saveLock(locked))} />,
        },
        {
          value: "notifications",
          label: "Notifications",
          content: (
            <div className="p-3">
              <MyNoticeSwitches {...notices} />
            </div>
          ),
        },
      ]}
    />
  )
}

/** My job title, which shows beside my name wherever the team sees it. */
export function JobTitleRow({ title }: { title: string | null }) {
  const teamId = useTeamId()
  const { again } = useAgain()
  return (
    <SettingsBoxRow icon={<BriefcaseIcon />} label="Job title" empty={!title} value={title || "None"}>
      <SavedField
        id="my-job-title"
        label="Job title"
        hint="Shown beside your name to the rest of the team."
        saved={title ?? ""}
        maxLength={LIMITS.memberTitle}
        placeholder="Copywriter, Designer…"
        onSave={(next) => again(() => saveMemberTitle({ title: next || null }, teamId))}
      />
    </SettingsBoxRow>
  )
}

const TEAM_ZONE = "team"

/**
 * My own check-in time and time zone, for hours that differ from the team's.
 * Left alone, both follow the team's.
 */
export function CheckinTimeRow({ clock }: { clock: CheckinClock }) {
  const { again, busy } = useAgain()
  const save = (patch: Parameters<typeof saveMyCheckinTime>[0]) => again(() => saveMyCheckinTime(patch))
  const teamZone = clock.teamZone.replaceAll("_", " ")
  const pinned = React.useMemo(() => [{ value: TEAM_ZONE, label: `The team's (${teamZone})` }], [teamZone])
  return (
    <SettingsBoxRow
      icon={<ClockIcon />}
      label="Check-in time"
      value={`${clockLabel(clock.time)}, ${clock.zone.split("/").pop()!.replaceAll("_", " ")}`}
    >
      <SavedField
        id="my-checkin-time"
        label="My check-in time"
        hint={`The team checks in at ${clockLabel(clock.teamTime)}, ${teamZone} time. The reminder in the bell follows yours.`}
        type="time"
        className="w-36"
        saved={clock.time}
        wrong={wrongTime}
        // The team's own time goes back to following the team.
        onSave={(time) => save({ checkinTime: time === clock.teamTime ? null : time })}
      />
      <div className="grid gap-2">
        <FieldLabel htmlFor="my-checkin-zone">My time zone</FieldLabel>
        <TimeZoneSelect
          id="my-checkin-zone"
          value={clock.ownZone ?? TEAM_ZONE}
          pinned={pinned}
          teamZone={clock.teamZone}
          disabled={busy}
          onChange={(value) => void save({ timeZone: value === TEAM_ZONE ? null : value })}
        />
      </div>
      {clock.ownTime || clock.ownZone ? (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          disabled={busy}
          onClick={() => void save({ checkinTime: null, timeZone: null })}
        >
          Use the team's time
        </Button>
      ) : null}
    </SettingsBoxRow>
  )
}

/**
 * The city the Daily card's weather comes from (Tyler, 29 Oct 2026: "Type a
 * city in My settings"). The browser never asks where the person is. It saves
 * once it is left, as the weather service names it; emptied, the sky follows
 * the clock alone.
 */
export function CityRow({ city }: { city: string | null }) {
  const { again } = useAgain()
  return (
    <SettingsBoxRow icon={<CloudSunIcon />} label="City" empty={!city} value={city ?? "None"}>
      <SavedField
        whenLeft
        id="daily-city"
        label="City for the weather"
        hint="The Daily card's sky shows the weather there."
        saved={city ?? ""}
        maxLength={DAILY_LIMITS.city}
        placeholder="Toronto"
        onSave={(next) => again(() => saveMyCity(next))}
      />
    </SettingsBoxRow>
  )
}

/**
 * Saves when one part of my day starts. The three go together, so each is sent
 * with the others as last sent, or a second change made during the first
 * one's save would put it back.
 */
export function useSaveHours(hours: DayHours) {
  const { again } = useAgain()
  const sent = React.useRef(hours)
  React.useEffect(() => {
    sent.current = hours
  }, [hours])
  return {
    wrong: (part: DayPart) => (time: string) =>
      wrongTime(time) ??
      (hoursInOrder({ ...hours, [part]: time }) ? null : "Morning starts before afternoon, and afternoon before night."),
    save: (part: DayPart) => (time: string) => {
      const before = sent.current
      sent.current = { ...before, [part]: time }
      return again(() => saveMyHours(sent.current)).then((ok) => {
        if (!ok) sent.current = { ...sent.current, [part]: before[part] }
        return ok
      })
    },
  }
}

/** When my morning, afternoon and night start, which the Daily card follows. */
export function HoursRow({ hours }: { hours: DayHours }) {
  const { wrong, save } = useSaveHours(hours)
  return (
    <SettingsBoxRow icon={<SunriseIcon />} label="Your hours" value={DAY_PARTS.map((part) => clockLabel(hours[part])).join(" · ")}>
      {DAY_PARTS.map((part) => (
        <SavedField
          key={part}
          id={`daily-hours-${part}`}
          label={`${DAY_PART_LABEL[part]} starts`}
          type="time"
          className="w-36"
          saved={hours[part]}
          wrong={wrong(part)}
          onSave={save(part)}
        />
      ))}
    </SettingsBoxRow>
  )
}

/** My own zone, a row that opens straight onto the zones with a search box over them. A pick saves at once. */
export function ZoneRow({ zone, save }: { zone: string; save: (zone: string) => Promise<unknown> }) {
  const { again } = useAgain()
  const rows = useZoneRows(zone)
  return (
    <SettingsBoxRow list icon={<GlobeIcon />} label="Time zone" value={zone.replaceAll("_", " ")}>
      {(close) => (
        <div className="w-72 max-w-full">
          <ZoneChoices
            rows={rows}
            value={zone}
            onPick={(next) => {
              close()
              if (next !== zone) void again(() => save(next))
            }}
          />
        </div>
      )}
    </SettingsBoxRow>
  )
}
