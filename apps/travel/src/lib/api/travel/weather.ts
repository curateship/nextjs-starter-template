import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { id } from "@/lib/travel/rules"
import { userGet } from "@/server/guards"
import type { TripWeather } from "@/lib/travel/weather"
import { loadTripOutlook } from "@/server/travel/trip-outlook"
import { loadTripWeather } from "@/server/travel/weather"

const weatherFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ tripId: id, again: z.boolean().optional() }))
  .handler(async ({ data, context }): Promise<TripWeather> => {
    // The outlook is an extra: if it fails, the forecast still shows.
    const [forecast, outlook] = await Promise.all([
      loadTripWeather(context.user.id, data.tripId),
      loadTripOutlook(context.user.id, data.tripId, undefined, undefined, data.again).catch(() => ({
        typical: [],
        holidays: [],
        gaps: { weather: true, holidays: true },
      })),
    ])
    return { ...outlook, forecast: forecast.days, gaps: { ...outlook.gaps, weather: forecast.failed || outlook.gaps.weather } }
  })

/**
 * Each trip day's forecast in the next 14 days, what later days are usually
 * like (More Travel features part 7) and the public holidays (part 8). Empty
 * lists when there's none to show, with `gaps` for what couldn't be read.
 * `again` is Try again.
 */
export function loadWeather(tripId: string, again = false) {
  return weatherFn({ data: { tripId, again } })
}
