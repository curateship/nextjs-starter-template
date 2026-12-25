import { sha256Hex } from "@/server/phone/signing"

/**
 * A whole number from 0 to `most`, drawn from words rather than rolled, so
 * every pass that asks about the same day or hour gets the same one. In a
 * file of its own, so a test can say what is drawn.
 */
export function draw(words: string, most: number): number {
  return Number.parseInt(sha256Hex(words).slice(0, 8), 16) % (most + 1)
}
