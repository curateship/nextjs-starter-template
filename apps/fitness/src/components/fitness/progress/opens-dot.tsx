/**
 * A chart's dot that opens what it is from: its workout or its photo day
 * (Tyler, 1 Jan 2027, pick 65). The clear ring round it is easier to hit than
 * the dot. The chart hands in where it goes and its day's row.
 */
export function OpensDot({
  cx,
  cy,
  payload,
  value,
  fill,
  big = false,
  onOpen,
}: {
  cx?: number
  cy?: number
  payload?: Record<string, unknown>
  value?: unknown
  fill: string
  /** The one being pointed at. */
  big?: boolean
  onOpen: (row: Record<string, unknown>) => void
}) {
  // A day one of the compared lifts wasn't trained on has no dot of its own.
  if (cx === undefined || cy === undefined || !payload || value === null) return <g />
  return (
    <g className="cursor-pointer" onClick={() => onOpen(payload)}>
      <circle cx={cx} cy={cy} r={10} fill="transparent" />
      <circle cx={cx} cy={cy} r={big ? 5 : 3} fill={fill} stroke="var(--card)" strokeWidth={big ? 0 : 2} />
    </g>
  )
}
