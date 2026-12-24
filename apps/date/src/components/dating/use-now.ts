import * as React from "react"

/** The time, moving on while the page is open: a date turns past, today's mark moves at midnight, a code runs out. */
export function useNow(everyMs: number): Date {
  const [now, setNow] = React.useState(() => new Date())
  React.useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}
