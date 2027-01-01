import { z } from "zod"

/**
 * What the every-coin listener last said about itself, for Settings, Copy
 * trade. The engine writes it and the website reads it, so it goes through the
 * database.
 */
const count = z.number().min(0).catch(0)
const moment = z.number().nullable().catch(null)

const listenStateSchema = z.object({
  /** When this was written, or null when it never was. */
  at: moment,
  /** When listening began, which is what the averages are counted from. */
  startedAt: moment,
  /** When the line opened, or null while it is down. */
  openSince: moment,
  /** When any trade was last heard. */
  heardAt: moment,
  coins: count,
  /** Hosted markets Hyperliquid refused, which are asked for again. */
  unheard: count,
  trades: count,
  busiestSecond: count,
  /** Times the line had to be opened again. */
  drops: count,
  copied: count,
  followed: count,
  /** The whole trading engine's share of one processor core, listening included. */
  cpuPercent: count,
  /** The most memory the whole trading engine has used since listening began. */
  memoryMb: count,
  problem: z.string().nullable().catch(null),
})

export type ListenState = z.infer<typeof listenStateSchema>

export function readListenState(stored: unknown): ListenState {
  const parsed = listenStateSchema.safeParse(stored ?? {})
  return parsed.success ? parsed.data : listenStateSchema.parse({})
}

/** The engine writes every 15 seconds, so a minute of silence means it stopped. */
const FRESH_MS = 60_000

export type Hearing = "off" | "starting" | "hearing" | "down"

/** Whether trades are being heard right now, for every place that depends on it. */
export function hearingNow(
  listen: boolean,
  state: ListenState,
  now: number
): Hearing {
  if (!listen) return "off"
  if (state.at === null || now - state.at > FRESH_MS) return "starting"
  if (state.openSince !== null) return "hearing"
  // The first status is written before the line has had time to open.
  const justBegan = state.startedAt !== null && now - state.startedAt < FRESH_MS
  return justBegan && state.drops === 0 ? "starting" : "down"
}

/** The sentence under a copy or a filter that hears nothing, or null. */
export function hearingWords(hearing: Hearing): string | null {
  switch (hearing) {
    case "off":
      return "Listen to every coin is off in Copy trade's left ⋮, so no trades are heard."
    case "starting":
      return "Trade's engine is not listening yet. It starts within a minute while trading is on."
    case "down":
      return "The line to Hyperliquid is down. Trade is opening it again."
    case "hearing":
      return null
  }
}
