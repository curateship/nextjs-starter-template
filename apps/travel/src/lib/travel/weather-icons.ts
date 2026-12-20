import {
  CloudDrizzleIcon,
  CloudFogIcon,
  CloudIcon,
  CloudLightningIcon,
  CloudRainIcon,
  CloudSunIcon,
  SnowflakeIcon,
  SunIcon,
  type LucideIcon,
} from "lucide-react"

import type { WeatherKind } from "@/lib/travel/weather"

/** Each kind of weather's icon: a day's heading line and the Weather row in an activity's details. */
export const WEATHER_ICON: Record<WeatherKind, LucideIcon> = {
  clear: SunIcon,
  "partly-cloudy": CloudSunIcon,
  cloudy: CloudIcon,
  fog: CloudFogIcon,
  drizzle: CloudDrizzleIcon,
  rain: CloudRainIcon,
  snow: SnowflakeIcon,
  storm: CloudLightningIcon,
}
