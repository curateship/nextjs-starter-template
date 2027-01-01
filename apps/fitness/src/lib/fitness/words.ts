import { countWords, rangeWords, type SetMeasure } from "@/lib/fitness/calisthenics"
import { formatWeight, type WeightUnit } from "@/lib/fitness/weights"

/**
 * How sets, rests and plans are written, in one place (Tyler, 1 Jan 2027,
 * pick 9): "33 kg × 4", "1:30" for a rest, and "None" when there is nothing.
 * No dashboard writes its own.
 */

export const NONE = "None"

type SetFigures = { weightKg: number | null; reps: number | null }

/**
 * "30 kg × 6". On a bodyweight exercise, the weight added: "+10 kg × 12", or
 * "Bodyweight × 12" with none. A Calisthenics move counts no weight: "10
 * reps", or "30 seconds" for a hold.
 */
export function setWords(set: SetFigures, unit: WeightUnit, bodyweight = false, measure: SetMeasure = "load") {
  const reps = set.reps ?? 0
  if (measure !== "load") return countWords(reps, measure)
  const weightKg = set.weightKg ?? 0
  if (bodyweight && weightKg === 0) return `Bodyweight × ${reps}`
  return `${bodyweight ? "+" : ""}${formatWeight(weightKg, unit)} × ${reps}`
}

/** "1:30", "3:00", "0:45", or "None". */
export function restWords(seconds: number) {
  if (seconds <= 0) return NONE
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

type Plan = {
  sets: number
  reps: number
  repsMin: number | null
  repsMax: number | null
  /** Left out where weights never show, as on a shared page. */
  weightKg?: number
}

/** What a day asks for: "4 × 8 at 60 kg", "3 × 8 to 12 reps", "3 × 30 seconds". */
export function planWords(plan: Plan, unit: WeightUnit, bodyweight = false, measure: SetMeasure = "load") {
  if (plan.repsMin !== null && plan.repsMax !== null && plan.repsMin !== plan.repsMax) {
    return `${plan.sets} × ${rangeWords(plan.repsMin, plan.repsMax, measure)}`
  }
  if (measure !== "load") return `${plan.sets} × ${countWords(plan.reps, measure)}`
  const weight = plan.weightKg ? ` at ${bodyweight ? "+" : ""}${formatWeight(plan.weightKg, unit)}` : ""
  return `${plan.sets} × ${plan.reps}${weight}`
}
