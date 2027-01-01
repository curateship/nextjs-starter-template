import type { WeightUnit } from "@/lib/fitness/weights"

/**
 * Heights and tape measurements. Every one is stored in centimetres; someone
 * who uses pounds reads and types feet and inches (Tyler, 1 Jan 2027, pick 45).
 */

const CM_PER_INCH = 2.54

/** A height is feet and inches; round a waist or an arm, inches alone. */
export type LengthKind = "height" | "girth"

/** "cm" or "in": what a girth is counted in for this person. */
export const lengthUnit = (unit: WeightUnit) => (unit === "kg" ? "cm" : "in")

const tenth = (value: number) => String(Math.round(value * 10) / 10)

/** The number a girth shows, for a chart or a box: centimetres, or inches. */
export const girthNumber = (cm: number, unit: WeightUnit) =>
  Math.round((unit === "kg" ? cm : cm / CM_PER_INCH) * 10) / 10

/** "172 cm" or 5′ 8″; "81.5 cm" or "32.1 in". */
export function formatLength(cm: number, unit: WeightUnit, kind: LengthKind = "girth") {
  return unit === "lb" && kind === "height" ? feetWords(cm) : `${tenth(girthNumber(cm, unit))} ${lengthUnit(unit)}`
}

function feetWords(cm: number) {
  const inches = Math.round(cm / CM_PER_INCH)
  return `${Math.floor(inches / 12)}′ ${inches % 12}″`
}

/** What the box holds: the unit sits beside it, except in a height in feet. */
export function lengthForBox(cm: number, unit: WeightUnit, kind: LengthKind) {
  return unit === "lb" && kind === "height" ? feetWords(cm) : tenth(girthNumber(cm, unit))
}

/** Reads a typed length as centimetres: 5′ 8″, 5'8, "5 8", "5 ft 8 in", 68 inches, or plain centimetres. Null when it isn't one. */
export function readLength(text: string, unit: WeightUnit, kind: LengthKind): number | null {
  const clean = text.trim().replace(",", ".")
  if (unit === "lb" && kind === "height") {
    const parts = clean.match(/\d+(\.\d+)?/g)?.map(Number) ?? []
    if (parts.length === 2 && parts[1] < 12) return (parts[0] * 12 + parts[1]) * CM_PER_INCH
    // One number under 10 is feet, and above it inches.
    if (parts.length === 1) return (parts[0] < 10 ? parts[0] * 12 : parts[0]) * CM_PER_INCH
    return null
  }
  const value = Number(clean)
  if (clean === "" || !Number.isFinite(value)) return null
  return unit === "kg" ? value : value * CM_PER_INCH
}

/** One step of − and +: a centimetre, an inch for a height, or half an inch round the body. */
export const lengthStepCm = (unit: WeightUnit, kind: LengthKind) =>
  unit === "kg" ? 1 : kind === "height" ? CM_PER_INCH : CM_PER_INCH / 2
