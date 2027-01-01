import { isLightWeek } from "@/lib/fitness/schedule"
import { roundToStep } from "@/lib/fitness/weights"

type LightRules = {
  today: string
  program: { routineType: string }
  strength: { startDay: string; blockWeeks: number; lightWeekPercent: number }
  preferences: { stepKg: number }
}

/** The weight of a light week: the same share and rounding for a workout's sets and for what the Board says. */
export function lightWeight(weightKg: number, percent: number, stepKg: number) {
  return roundToStep(weightKg * (percent / 100), stepKg)
}

/** Whether this is a light week of the program's blocks. Calisthenics has none, since its moves count no weight. */
export function isLightNow(page: LightRules) {
  return page.program.routineType !== "calisthenics" && isLightWeek(page.today, page.strength.startDay, page.strength.blockWeeks)
}

/** What a usual weight is this week, or null when it is the same. Weight added to the body stays whole. */
export function lightWeekWeight(page: LightRules, weightKg: number, bodyweight: boolean): number | null {
  if (bodyweight || weightKg <= 0 || !isLightNow(page)) return null
  return lightWeight(weightKg, page.strength.lightWeekPercent, page.preferences.stepKg)
}
