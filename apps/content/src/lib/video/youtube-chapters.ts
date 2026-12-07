/**
 * How a timestamp's time is written (timestamps.md). Insert in the
 * Description (Tools panel) types it. The file keeps its old name.
 */

/** "0:00", "1:35" or "1:02:03", in whole seconds rounded down, as YouTube reads them. */
export function chapterTime(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = String(total % 60).padStart(2, "0")
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`
}
