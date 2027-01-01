/**
 * Every length of focus, on Flowfly and the member pages: "2h 5m", "45m", "0m"
 * (Tyler's polish picks, 1 Jan 2027). It stays in hours, "26h 5m", because days
 * read as calendar days rather than time focused. Under a minute it is seconds.
 */
export function formatFocusTime(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds))
  if (whole > 0 && whole < 60) return `${whole}s`
  const hours = Math.floor(whole / 3_600)
  const minutes = Math.floor((whole % 3_600) / 60)
  if (!hours) return `${minutes}m`
  return minutes ? `${hours.toLocaleString()}h ${minutes}m` : `${hours.toLocaleString()}h`
}
