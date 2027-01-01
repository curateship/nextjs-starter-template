import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { id } from "@/lib/travel/rules"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { userPost } from "@/server/guards"
import { addPlaceTips, addRepeatPlaceTips, addSavedPlaceTips } from "@/server/travel/place-tips"

async function limitTips(userId: string) {
  try {
    await enforceRateLimit(`travel-place-tips:${userId}`, { maxAttempts: 30, windowSeconds: 10 * 60 })
  } catch (error) {
    if (error instanceof Error && error.message.includes("RATE_LIMITED")) throw new Error(TRAVEL_ERRORS.tooManySearches)
    throw error
  }
}

const addSavedTipsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ savedPlaceId: id }))
  .handler(async ({ data, context }) => {
    await limitTips(context.user.id)
    return addSavedPlaceTips(context.user.id, data)
  })

const addTipsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityId: id }))
  .handler(async ({ data, context }) => {
    await limitTips(context.user.id)
    return addPlaceTips(context.user.id, data)
  })

const addRepeatTipsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ repeatId: id }))
  .handler(async ({ data, context }) => {
    await limitTips(context.user.id)
    return addRepeatPlaceTips(context.user.id, data)
  })

/** The same for a repeat, in the notes it has on every day. */
export function addRepeatTips(repeatId: string) {
  return addRepeatTipsFn({ data: { repeatId } })
}

/** The same for a saved place. Answers with its notes, the tips after what was there. */
export function addSavedTips(savedPlaceId: string) {
  return addSavedTipsFn({ data: { savedPlaceId } })
}

/** Asks the AI for 3 to 5 tips and adds them to the end of the card's notes (More Travel features part 5). */
export function addTips(activityId: string) {
  return addTipsFn({ data: { activityId } })
}
