import type { SaveState } from "@/lib/hooks/use-auto-save"

/** How something that saves itself stands, in the words every Changes line uses. `stopped` is what stops the save. */
export function saveWords(state: SaveState, stopped?: string | null): string {
  if (typeof state === "object") return stopped || state.blocked
  if (state === "saved") return "Saved"
  return state === "failed" ? "Not saved, change something to try again" : "Saving…"
}
