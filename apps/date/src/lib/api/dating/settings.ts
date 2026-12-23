import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { DATING_APPS, type DatingApp } from "@/lib/dating/options"
import { datingRulesShape, datingYouShape, spendCapShape, type DatingMemberSettings, type DatingRules, type DatingYou } from "@/lib/dating/settings"
import { listAccounts, ownApp } from "@/server/dating/accounts"
import { requestMember } from "@/server/dating/members"
import { readMemberSettings, rulesByAccount, saveDatingRules, saveDatingYou, saveSpendCap } from "@/server/dating/settings"
import { inWords } from "@/server/dating/words"
import { userGet, userPost } from "@/server/guards"

/**
 * The Dating settings, read once per page: You and the AI spend cap, typed
 * once for every app, and each app's own Rules. The three are saved apart, so
 * a change to one never writes over another.
 */

/** Everything the left ⋮'s You and Rules tabs show. `rules` has an entry for each app set up. */
export type DatingSettingsRead = { you: DatingMemberSettings; rules: Partial<Record<DatingApp, DatingRules>> }

const loadFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<DatingSettingsRead> =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      const [you, accounts, rules] = await Promise.all([readMemberSettings(member), listAccounts(member), rulesByAccount(member)])
      return { you, rules: Object.fromEntries(accounts.map((account) => [account.app, rules.get(account.id)])) }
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

const saveRulesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ app: z.enum(DATING_APPS), rules: datingRulesShape }))
  .handler(async ({ data, context }): Promise<DatingRules> =>
    inWords(async () => saveDatingRules(await ownApp(await requestMember(context.user.id), data.app), data.rules))
  )

/** Saves one app's Rules. */
export function saveDatingRulesNow(app: DatingApp, rules: DatingRules) {
  return saveRulesFn({ data: { app, rules } })
}
