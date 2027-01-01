import { aiUnitCostCents } from "@/lib/ai/ai-models"
import { DEFAULT_IMAGE_MODEL } from "@/lib/video/asset-factories"
import { EXTRA_KIND_LABELS, EXTRA_KINDS, type ExtraKind } from "@/lib/video/extras"

/**
 * Assets: the actors and the extras they are dressed and placed with, one
 * page on the Projects dashboard and one tab of every project
 * (`workspace/docs/assets.md`; Tyler, 28 Nov 2026: "Merge actor to project.
 * Change "Actor" to "Assets""). Actors is the first kind and stays out of the
 * address; the others are `?asset=<kind>`.
 */
export const ASSET_KINDS = ["actors", ...EXTRA_KINDS] as const
export type AssetKind = (typeof ASSET_KINDS)[number]

/** The kinds the address names: every one but Actors, the default. */
export const NAMED_ASSET_KINDS = EXTRA_KINDS

export function assetKindLabel(kind: AssetKind): string {
  return kind === "actors" ? "Actors" : EXTRA_KIND_LABELS[kind].tab
}

/** What one of the kind is called in a sentence: "actor", "hair look". */
export function assetKindOne(kind: AssetKind): string {
  return kind === "actors" ? "actor" : EXTRA_KIND_LABELS[kind].one
}

/** The extra kind, or null for Actors. */
export function extraKindOf(kind: AssetKind): ExtraKind | null {
  return kind === "actors" ? null : kind
}

/** What one picture costs at the default model: a new actor, a new extra, or an extra drawn again. */
export const ASSET_DRAW_CENTS = aiUnitCostCents(DEFAULT_IMAGE_MODEL, 1)

/** What an actor can be, as Filter on Actors offers it. */
export const ACTOR_STATUSES = ["active", "inactive"] as const
export type ActorStatus = (typeof ACTOR_STATUSES)[number]
