import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { ANY_APPS, type AnyApp, type ChatApp } from "@/lib/dating/options"
import { chatAppOrderShape, datingRulesShape, datingYouShape, daysOffShape, moveAtScoreShape, pauseSwipingShape, spendCapShape, type DatingMemberSettings, type DatingRules, type DatingYou } from "@/lib/dating/settings"
import { listAccounts, listChatAccounts, ownApp } from "@/server/dating/accounts"
import { markDaysOff } from "@/server/dating/days-off"
import { requestMember } from "@/server/dating/members"
import { readMemberSettings, rulesByAccount, saveDatingRules, saveDatingYou, saveMoving, savePauseSwiping, saveSpendCap } from "@/server/dating/settings"
import { inWords } from "@/server/dating/words"
import { userGet, userPost } from "@/server/guards"

/**
 * The Dating settings, read once per page: You, the AI spend cap and how leads
 * move to a chat app, typed once for every app, and each app's own Rules. Each
 * is saved apart, so a change to one never writes over another.
 */

/** Everything the left ⋮'s Settings and You tabs show of Dating's own. `rules` has an entry for each app set up. */
export type DatingSettingsRead = { you: DatingMemberSettings; rules: Partial<Record<AnyApp, DatingRules>> }

const loadFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<DatingSettingsRead> =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      const [you, accounts, chatAccounts, rules] = await Promise.all([readMemberSettings(member), listAccounts(member), listChatAccounts(member), rulesByAccount(member)])
      return { you, rules: Object.fromEntries([...accounts, ...chatAccounts].map((account) => [account.app, rules.get(account.id)])) }
    })
  )

export function loadDatingSettings() {
  return loadFn()
}

const saveYouFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(datingYouShape)
  .handler(async ({ data, context }): Promise<DatingYou> => inWords(async () => saveDatingYou(await requestMember(context.user.id), data)))

/** Saves You, for every app. */
export function saveDatingYouNow(values: DatingYou) {
  return saveYouFn({ data: datingYouShape.parse(values) })
}

const saveCapFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ dollars: spendCapShape }))
  .handler(async ({ data, context }) => inWords(async () => saveSpendCap(await requestMember(context.user.id), data.dollars)))

/** Saves the one monthly cap on AI spend. */
export function saveSpendCapNow(dollars: number) {
  return saveCapFn({ data: { dollars } })
}

const savePauseFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ leads: pauseSwipingShape }))
  .handler(async ({ data, context }) => inWords(async () => savePauseSwiping(await requestMember(context.user.id), data.leads)))

/** Saves how many waiting leads hold the swiping, or null for no limit. */
export function savePauseSwipingNow(leads: number | null) {
  return savePauseFn({ data: { leads } })
}

const markDaysFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ days: daysOffShape.min(1).max(7), off: z.boolean() }))
  .handler(async ({ data, context }): Promise<string[]> => inWords(async () => markDaysOff(await requestMember(context.user.id), data.days, data.off)))

/** Marks a day or a week as not free, or as free again. Returns every day that is off. */
export function markDaysOffNow(days: string[], off: boolean) {
  return markDaysFn({ data: { days, off } })
}

const saveMovingFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ chatAppOrder: chatAppOrderShape, moveAtScore: moveAtScoreShape }))
  .handler(async ({ data, context }) => inWords(async () => saveMoving(await requestMember(context.user.id), data)))

/** Saves the order of the chat apps and Move at score. */
export function saveMovingNow(values: { chatAppOrder: ChatApp[]; moveAtScore: number }) {
  return saveMovingFn({ data: values })
}

const saveRulesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ app: z.enum(ANY_APPS), rules: datingRulesShape }))
  .handler(async ({ data, context }): Promise<DatingRules> =>
    inWords(async () => saveDatingRules(await ownApp(await requestMember(context.user.id), data.app), data.rules))
  )

/** Saves one app's Rules, a chat app's too. */
export function saveDatingRulesNow(app: AnyApp, rules: DatingRules) {
  return saveRulesFn({ data: { app, rules } })
}
