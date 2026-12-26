import { z } from "zod"

const address = z.email()

/**
 * What is wrong with an address typed for a test copy, in plain words, or
 * null when it will do. The same check the server makes, said before sending
 * so a typo never comes back as a vague server error.
 */
export function testAddressProblem(value: string): string | null {
  const typed = value.trim()
  if (!typed) return "Type an address first."
  if (!address.safeParse(typed).success) return "That address doesn't look right."
  return null
}
