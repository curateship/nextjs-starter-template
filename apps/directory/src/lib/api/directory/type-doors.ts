import { z } from "zod"

import { bulkIdsInput } from "@/lib/api/bulk-change-input"
import { LISTING_TYPE_COLORS } from "@/lib/directory/listing-types"

import { describeAuthError } from "../error-message"

/**
 * What the lists of types say yes to: listing types, job types, post types
 * and property types. Place types and People's roles have more to them, so
 * their doors check their own.
 */

export const typeIdInput = z.object({ id: z.string().min(1).max(36) })

export const typeOrderInput = z.object({ ids: bulkIdsInput })

export const newTypeInput = (nameMax: number) =>
  z.object({ name: z.string().min(1).max(nameMax), color: z.enum(LISTING_TYPE_COLORS) })

export const typePatchInput = (nameMax: number) => typeIdInput.extend({ patch: newTypeInput(nameMax).partial() })

/** The server's refusals are already sentences, so they pass through. */
export function getTypeErrorMessage(error: unknown) {
  const message = typeof error === "string" ? error : error instanceof Error ? error.message : ""
  return describeAuthError(message) ?? (message || "That could not be done. Please try again.")
}
