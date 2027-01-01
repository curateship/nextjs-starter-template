import {
  CalendarCheckIcon,
  CalendarRangeIcon,
  ClipboardListIcon,
  FlameIcon,
  HandIcon,
  PlayIcon,
  TrophyIcon,
  UserXIcon,
  WeightIcon,
} from "lucide-react"

import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"

/**
 * The Programs dashboard's Overview widgets (Tyler, 1 Jan 2027, pick 31), in
 * the shell's grid. Each person arranges their own. The ids are saved, so
 * none is ever renamed.
 */
const WIDGETS = [
  { id: "needs-you", label: "Needs you", icon: HandIcon },
  { id: "today", label: "Today", icon: PlayIcon },
  { id: "this-week", label: "This week", icon: CalendarCheckIcon },
  { id: "streak", label: "Weeks in a row", icon: FlameIcon, tip: "Weeks at or above your weekly goal, one after another." },
  { id: "records", label: "Newest records", icon: TrophyIcon },
  { id: "bodyweight", label: "Bodyweight", icon: WeightIcon },
  { id: "four-weeks", label: "Last four weeks", icon: CalendarRangeIcon, tip: "Every finished workout of the last 28 days, over all your programs." },
  { id: "check-ins", label: "Your check-ins", icon: ClipboardListIcon },
] as const

const MISSED = { id: "clients-missed", label: "Clients who missed", icon: UserXIcon, tip: "Clients who missed a workout this week." } as const

export type ProgramsWidgetId = (typeof WIDGETS)[number]["id"] | typeof MISSED.id

export const PROGRAMS_WIDGET_IDS: readonly string[] = [...WIDGETS, MISSED].map((widget) => widget.id)

/** Only a coach has clients to miss a workout. */
export const programsWidgetOffer = (isCoach: boolean): WidgetOffer => ({ choices: isCoach ? [...WIDGETS, MISSED] : WIDGETS })

export const DEFAULT_PROGRAMS_WIDGETS: WidgetLayout = {
  top: { columns: 3, spots: ["needs-you", "today", "this-week"] },
  bottom: { columns: 4, spots: ["streak", "records", "bodyweight", "four-weeks"] },
}
