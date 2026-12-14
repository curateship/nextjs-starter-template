import type { RedditAccountRow } from "@/lib/api/social/reddit-accounts"

import { numberAppForNetwork } from "./options"

/**
 * Whether an account gets the Get a number box: a throwaway in use, on a
 * browser profile or a Wi-Fi phone, on a network numbers are bought for
 * (Numbers task, part 3). An important account, and one on a SIM phone, has a
 * real SIM. An account that already has a number always shows it.
 */
export function showsNumberCard(row: RedditAccountRow): boolean {
  if (row.numberId) return true
  if (row.importance !== "throwaway" || row.retiredAt || !numberAppForNetwork(row.platform)) return false
  if (row.phone) return row.phone.connection === "wifi"
  return Boolean(row.profile)
}
