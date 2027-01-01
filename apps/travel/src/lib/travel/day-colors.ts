import { readTypeColor, type TypeColor } from "@/lib/travel/activity-types"
import type { Repeat } from "@/lib/travel/repeats"

/** One colour per day, so a day's pins read as a group on the Map tab and in a note's Map block. Repeats after eight days. */
export const DAY_COLORS = ["#2563eb", "#16a34a", "#ea580c", "#9333ea", "#db2777", "#0d9488", "#ca8a04", "#dc2626"]

/** The colour of a place still in Ideas, on no day. */
export const IDEAS_COLOR = "#6b7280"

/** A pin in a type's colour, dark enough for the white on it. Grey is a repeat's own, whose one pin is for all its days. */
const PIN_COLOR: Record<TypeColor, string> = {
  slate: "#475569",
  red: "#dc2626",
  orange: "#ea580c",
  amber: "#ca8a04",
  green: "#16a34a",
  teal: "#0d9488",
  blue: "#2563eb",
  violet: "#7c3aed",
  pink: "#db2777",
}

/** A pin in the colour of a type, on the map of Places. Grey for one with no type. */
export const typePinColor = (type: { color: TypeColor } | null | undefined) => PIN_COLOR[type?.color ?? "slate"]

/** A repeat's pin, in the colour it was given (Travel features 9, part 132). */
export const repeatPinColor = ({ color }: Pick<Repeat, "color">) => PIN_COLOR[readTypeColor(color ?? "slate")]
