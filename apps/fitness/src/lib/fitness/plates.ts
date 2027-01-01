import { toKg, type WeightUnit } from "@/lib/fitness/weights"

/**
 * Which plates go on each side of the bar, and the warm-up sets before a heavy
 * one. Nobody should be doing sums with a loaded bar in front of them.
 */

type PlateLoad = {
  /** Plates for one side, heaviest first. */
  perSide: number[]
  /** What the bar weighs once loaded with them. */
  loadedKg: number
  /** True when the plates on hand cannot make the asked weight exactly. */
  short: boolean
}

/**
 * The plates for one side of the bar. 100 kg on a 20 kg bar is 40 kg a side:
 * 25 + 15. With plates missing, it loads the nearest weight under the target
 * and says so.
 */
export function platesFor(
  targetKg: number,
  barKg: number,
  platesKg: readonly number[]
): PlateLoad {
  const sorted = [...platesKg].filter((plate) => plate > 0).sort((a, b) => b - a)
  let perSideLeft = (targetKg - barKg) / 2
  const perSide: number[] = []
  if (perSideLeft <= 0) {
    return { perSide, loadedKg: barKg, short: targetKg < barKg - 1e-9 }
  }
  for (const plate of sorted) {
    while (perSideLeft + 1e-9 >= plate) {
      perSide.push(plate)
      perSideLeft -= plate
    }
  }
  const loadedKg = barKg + perSide.reduce((sum, plate) => sum + plate, 0) * 2
  return { perSide, loadedKg, short: Math.abs(loadedKg - targetKg) > 1e-6 }
}

type WarmUpSet = { weightKg: number; reps: number }

/**
 * A simple ramp before the first working set: the empty bar for 10, then 40%,
 * 60% and 80% of the working weight for 5, 3 and 2. Each step is rounded down
 * to what the plates can load, and a step that lands on the one before it, or
 * on the working weight, is left out.
 */
export function warmUpSets(
  workingKg: number,
  barKg: number,
  platesKg: readonly number[]
): WarmUpSet[] {
  if (workingKg <= barKg) return []
  const ramp: WarmUpSet[] = [{ weightKg: barKg, reps: 10 }]
  for (const [share, reps] of [
    [0.4, 5],
    [0.6, 3],
    [0.8, 2],
  ] as const) {
    const { loadedKg } = platesFor(workingKg * share, barKg, platesKg)
    const last = ramp[ramp.length - 1]
    if (loadedKg > last.weightKg + 1e-6 && loadedKg < workingKg - 1e-6) {
      ramp.push({ weightKg: loadedKg, reps })
    }
  }
  return ramp
}

/** The plates most gyms have, heaviest first, in their own unit. Kilogram and pound plates are different plates. */
export const USUAL_PLATES: Record<WeightUnit, readonly number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25, 0.5],
  lb: [45, 35, 25, 10, 5, 2.5, 1.25],
}

/** What a gym in each unit starts from: the bar, the smallest jump and the plates. */
const USUAL_GEAR: Record<WeightUnit, { bar: number; step: number; plates: readonly number[] }> = {
  kg: { bar: 20, step: 2.5, plates: [25, 20, 15, 10, 5, 2.5, 1.25] },
  lb: { bar: 45, step: 5, plates: [45, 35, 25, 10, 5, 2.5] },
}

/** Two weights that are the same plate. A pound plate kept in kilograms is never an exact number. */
const same = (a: number, b: number) => Math.abs(a - b) < 0.01

/** Whether a plate of this unit is among these, which are in kilograms. */
export const hasPlate = (platesKg: readonly number[], plate: number, unit: WeightUnit) =>
  platesKg.some((kg) => same(kg, toKg(plate, unit)))

/** The ones that are not among the usual of this unit, such as a 7.5 kg plate. */
export const unusualPlates = (platesKg: readonly number[], unit: WeightUnit) =>
  platesKg.filter((kg) => !USUAL_PLATES[unit].some((plate) => same(kg, toKg(plate, unit))))

type Gear = { unit: WeightUnit; barKg: number; stepKg: number; platesKg: number[] }

/**
 * Moves somebody to kilograms or pounds. A 20 kg bar becomes a 45 lb one, and
 * the same for the jump and the plates, since a gym has one or the other.
 * Anything that isn't the usual for the old unit was typed on purpose and stays.
 */
export function inUnit(gear: Gear, unit: WeightUnit): Partial<Gear> {
  if (gear.unit === unit) return {}
  const old = USUAL_GEAR[gear.unit]
  const next = USUAL_GEAR[unit]
  return {
    unit,
    ...(same(gear.barKg, toKg(old.bar, gear.unit)) ? { barKg: toKg(next.bar, unit) } : {}),
    ...(same(gear.stepKg, toKg(old.step, gear.unit)) ? { stepKg: toKg(next.step, unit) } : {}),
    ...(unusualPlates(gear.platesKg, gear.unit).length === 0 ? { platesKg: next.plates.map((plate) => toKg(plate, unit)) } : {}),
  }
}
