import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { SaveLine } from "@/components/project/save-line"
import { SavedField, wrongTime } from "@/components/project/settings-rows"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { saveMyReminders, type DailyCard } from "@/lib/api/project/daily-card"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { DAY_PART_LABEL, DAY_PARTS, type DayPart } from "@/lib/project/daily-card"
import { clockLabel } from "@/lib/project/days"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { useSaveLine } from "@/lib/project/use-save-line"

const FIRST_TIME = { morning: "10:00", afternoon: "15:00", night: "21:00" } as const

/**
 * When each Daily card routine's bell reminder goes out, under the switch for
 * the whole kind in My settings → Notifications (Tyler, 6 Nov 2026: "Move this
 * bell notif into settings bell notices", then his drawing of the tab with a
 * pill for each part). A pill that is on is drawn solid; pressing it opens its
 * switch and time. A switch or a time saves itself, and a refused save puts
 * the saved one back.
 */
export function RoutineReminderTimes({ reminders: saved }: { reminders: DailyCard["settings"]["reminders"] }) {
  const router = useRouter()
  const [draft, setDraft] = useSyncedDraft(saved)
  const [state, track] = useSaveLine()

  // The three are saved together, so each goes with the others as last sent.
  const latest = React.useRef(saved)
  React.useEffect(() => {
    latest.current = saved
  }, [saved])

  async function send(next: typeof saved) {
    const before = latest.current
    latest.current = next
    try {
      await saveMyReminders(next)
    } catch (error) {
      latest.current = before
      throw error
    }
    await router.invalidate()
  }
  async function flip(part: DayPart, on: boolean) {
    const next = { ...latest.current, [part]: on ? (saved[part] ?? FIRST_TIME[part]) : null }
    setDraft(next)
    if (!(await track(() => send(next)))) setDraft(saved)
  }

  return (
    <div className="grid gap-2" role="group" aria-label="Routine reminder times">
      <SaveLine state={state} className="empty:hidden" />
      <div className="flex flex-wrap gap-2">
        {DAY_PARTS.map((part) => {
          const time = draft[part]
          const switchId = `routine-reminder-${part}`
          return (
            <Popover
              key={part}
              onOpenChange={(open) => {
                // Leaving the box saves the time being typed in, as leaving the field would.
                if (!open && document.activeElement instanceof HTMLElement) document.activeElement.blur()
              }}
            >
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`${DAY_PART_LABEL[part]} reminder, ${time !== null ? `at ${clockLabel(time)}` : "off"}`}
                  className={cn(
                    "h-8 rounded-full border px-3 text-sm transition-colors hover:bg-muted",
                    time === null && "border-dashed text-muted-foreground/70",
                    focusRing
                  )}
                >
                  {DAY_PART_LABEL[part]}
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="grid w-56 gap-3">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor={switchId} className="font-normal">
                    {DAY_PART_LABEL[part]} reminder
                  </Label>
                  <Switch
                    id={switchId}
                    checked={time !== null}
                    onCheckedChange={(on) => void flip(part, on)}
                  />
                </div>
                {time !== null ? (
                  <SavedField
                    id={`${switchId}-time`}
                    label="Time"
                    type="time"
                    saved={saved[part] ?? time}
                    wrong={wrongTime}
                    onSave={(next) => send({ ...latest.current, [part]: next })}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">Off. No reminder for this part.</p>
                )}
              </PopoverContent>
            </Popover>
          )
        })}
      </div>
    </div>
  )
}
