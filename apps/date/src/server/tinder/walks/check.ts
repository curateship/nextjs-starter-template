import type { AppButton } from "@/lib/dating/options"

import { onDiscover } from "../app-screens"
import { allWords, findNode, type NodeMatch } from "../screen"
import { NOBODY_NEW, TINDER_WORDS } from "../screen-words"
import { StopScreenError, type MissingButton, type Seen, type WalkContext, type WalkKit } from "./kit"
import { readChatList } from "./parse"

/**
 * The check after the app updates (part 7 of "facebook/01-facebook-dating",
 * and part 1 of "features/04"): a read-only look at each screen the walks
 * use, confirming every button they need is still there. It never likes,
 * passes, sends or unmatches, and never touches a message box.
 *
 * All found, the version counts as checked and swiping carries on. Any
 * missing stops the profile until Resume, with the missing buttons named,
 * such as "Can't find: Send button", and the screen each was missing from, so
 * the member can click the right box there (part 32 of "features/10").
 * Resume runs the check again.
 */

/** Collects what is missing across the screens looked at; `finish` stops the profile when anything is. */
export function labelChecker(kit: WalkKit, version: string) {
  const missing: MissingButton[] = []
  return {
    look(seen: Seen, buttons: AppButton[]) {
      for (const button of buttons) {
        const known = kit.app.buttons[button]
        if (known && !findNode(seen.screen, known.match)) missing.push({ button, seen })
      }
    },
    /** A screen the check could not reach at all counts as its button missing. */
    unreached(button: AppButton, seen: Seen) {
      missing.push({ button, seen })
    },
    finish(checked: string[]): Record<string, unknown> {
      const names = Array.from(new Set(missing.map(({ button }) => kit.app.buttons[button]?.name ?? button)))
      if (names.length) throw new StopScreenError("app_changed", `Can't find: ${names.join(", ")}`, missing[0].seen.shot, missing)
      return { version, checked }
    },
  }
}

/**
 * A conversation or a full profile that a failed walk left open covers the
 * tabs, and none of the buttons looked for first are on it. Backs out of one
 * of those (`covers`) and of nothing else, three times at most: the keyboard,
 * then the screen itself.
 */
export async function backToTabs(kit: WalkKit, opened: Seen, tab: NodeMatch, covers: NodeMatch[]): Promise<Seen> {
  let seen = opened
  for (let tries = 0; tries < 3 && !kit.has(seen, tab) && covers.some((cover) => kit.has(seen, cover)); tries += 1) seen = await kit.back(700)
  return seen
}

export async function checkTinderLabels(_ctx: WalkContext, kit: WalkKit, input: Record<string, unknown>): Promise<Record<string, unknown>> {
  const version = typeof input.version === "string" ? input.version : ""
  const checker = labelChecker(kit, version)
  const checked: string[] = []

  // The cards, unless Tinder has nobody to show.
  let seen = await backToTabs(kit, await kit.openApp(), TINDER_WORDS.tabDiscover, [TINDER_WORDS.messageInput, TINDER_WORDS.send, TINDER_WORDS.chatMenu, TINDER_WORDS.closeProfile])
  const tab = kit.find(seen, TINDER_WORDS.tabDiscover)
  if (!onDiscover(seen.screen) && tab) seen = await kit.tap(tab, 1_000)
  if (!NOBODY_NEW.some((pattern) => pattern.test(allWords(seen.screen)))) {
    checker.look(seen, ["like", "pass", "open_profile"])
    checked.push("cards")
  }
  checker.look(seen, ["chat_tab"])

  // The chat list and, when there is one, a conversation. Its message box is only looked at.
  const chatTab = kit.find(seen, TINDER_WORDS.tabChat)
  if (chatTab) {
    const list = await kit.tap(chatTab, 1_000)
    if (!findNode(list.screen, TINDER_WORDS.messagesHeading) && !findNode(list.screen, TINDER_WORDS.newMatchesHeading)) checker.unreached("chat_list", list)
    checked.push("chat list")
    const row = readChatList(list.screen).find((item) => !item.isNew)
    if (row) {
      const chat = await kit.tap(row.node, 1_000)
      checker.look(chat, ["message_box", "send", "chat_menu"])
      checked.push("a conversation")
      await kit.back(700)
    }
  }
  return checker.finish(checked)
}
