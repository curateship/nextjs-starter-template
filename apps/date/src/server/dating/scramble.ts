import { createHmac } from "node:crypto"

import type { DatingMember } from "./members"

/**
 * A mark that says "this one again" and nothing else: a name or a number,
 * scrambled with the server's key and the member's own id, so it can't be read
 * back or matched with another member's (parts 14 and 61 of "features/12").
 */
export function scrambled(member: DatingMember, words: string): string {
  const secret = process.env.CUSTOM_SHELL_SECRET_ENCRYPTION_KEY
  if (!secret) throw new Error("ENCRYPTION_NOT_CONFIGURED")
  return createHmac("sha256", secret).update(`${member.userId}|${member.workspaceId}|${words.trim().toLowerCase()}`).digest("hex")
}
