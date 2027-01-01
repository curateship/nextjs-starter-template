import type { Equipment, Movement, Muscle } from "@/lib/fitness/exercise-catalog"

type Swappable = {
  id: string
  name: string
  muscles: Muscle[]
  equipment: Equipment[]
  movement: Movement
  avoided: boolean
}

/**
 * Exercises that can stand in for `original`: they work the same main muscle,
 * need only equipment the person has (when they said what they have), and are
 * not on their pain list. Same movement first, then by name. Day, the Board and the live
 * workout all offer these first (Tyler, 1 Jan 2027, pick 87).
 */
export function standIns<Exercise extends Swappable>(
  all: readonly Exercise[],
  original: Pick<Swappable, "id" | "muscles" | "movement">,
  equipmentOnHand: readonly string[]
): Exercise[] {
  const main = original.muscles[0]
  if (!main) return []
  const have = new Set<string>(equipmentOnHand)
  return all
    .filter(
      (exercise) =>
        exercise.id !== original.id &&
        exercise.muscles[0] === main &&
        !exercise.avoided &&
        (have.size === 0 || exercise.equipment.every((item) => item === "bodyweight" || have.has(item)))
    )
    .sort(
      (a, b) =>
        Number(a.movement !== original.movement) - Number(b.movement !== original.movement) || a.name.localeCompare(b.name)
    )
}
