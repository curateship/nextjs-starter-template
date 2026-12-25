import { TINDER_PACKAGE, type AppButton } from "@/lib/dating/options"

import { findNode, type NodeMatch, type ScreenRead } from "./screen"
import { CHAT_CHROME_LINES, READ_RECEIPT, TINDER_CHROME_LINES, TINDER_WORDS } from "./screen-words"
import { stopScreen, type StopScreen } from "./stop-screens"
import type { Seen, WalkKit } from "./walks/kit"

/**
 * How one dating app's screens look, for the walks that work on more than
 * one app: the walk kit, the chat walks and the parsers of a chat. Tinder's
 * is here; Facebook Dating's is `src/server/facebook/screen-words.ts` (task
 * "facebook/01"). Each app's own walks, such as reading a card, use its
 * words directly.
 */
export type AppScreens = {
  /** The app's name as the phone shows it, for "Facebook was not in front". */
  appName: string
  packageName: string
  /** The words the shared walks look for. */
  words: {
    /** The like button, which says the cards are in front and no offer is in the way. */
    like: NodeMatch
    /** An offer's way out, tapped without buying anything. */
    dismissOffer: NodeMatch
    tabChat: NodeMatch
    newMatchesHeading: NodeMatch
    messagesHeading: NodeMatch
    messageInput: NodeMatch
    send: NodeMatch
    chatMenu: NodeMatch
    /** From an open conversation to the person's profile. Their name at the top is tried after it. */
    chatProfile: NodeMatch
    unmatch: NodeMatch
    confirmUnmatch: NodeMatch
  }
  /** The buttons the check after an update looks for, each with its name on the dashboard. One that is missing can be taught by a click on its box. */
  buttons: Partial<Record<AppButton, { name: string; match: NodeMatch }>>
  /** Lines on a card, profile or chat list that are the app's own words, not the person's. */
  chromeLines: readonly RegExp[]
  /** Words in a chat that are the app's, not a message. */
  chatChromeLines: readonly RegExp[]
  /** A screen that stops the app until Resume, or null. */
  stopScreen: (screen: ScreenRead) => StopScreen | null
  /** From the app just opened to its dating screens. */
  arrive: (kit: WalkKit, seen: Seen) => Promise<Seen>
  /** Whether a screen is inside the dating part of the app. Left out for an app that is all dating. */
  inside?: (screen: ScreenRead) => boolean
  /** An empty screen on a second look means the app froze (Facebook draws slowly). */
  blankMeansFrozen?: boolean
  /**
   * Whether one whole line in an open chat is the app saying this person has
   * gone, so they unmatched (part 18 of "facebook/01"). Only a whole line of
   * the app's own words counts, never a message that happens to say so.
   */
  theyLeft?: (line: string, theirName: string) => boolean
  /**
   * An app that holds more than the member's leads (part 3 of "features/12"):
   * no picture of it, no words of it and no step's answer outlive the walk.
   */
  private?: true
  /** The app's own line under our newest message once they read it, such as "Seen 9:16 PM". */
  seenLine?: RegExp
}

/** Whether this screen is Tinder's card stack: the like and pass buttons are both on it. */
export function onDiscover(screen: ScreenRead): boolean {
  return Boolean(findNode(screen, TINDER_WORDS.like) && findNode(screen, TINDER_WORDS.pass))
}

export const TINDER_SCREENS: AppScreens = {
  appName: "Tinder",
  packageName: TINDER_PACKAGE,
  words: TINDER_WORDS,
  buttons: {
    like: { name: "Like button", match: TINDER_WORDS.like },
    pass: { name: "Pass button", match: TINDER_WORDS.pass },
    open_profile: { name: "Open profile button", match: TINDER_WORDS.openProfile },
    chat_tab: { name: "Chat tab", match: TINDER_WORDS.tabChat },
    chat_list: { name: "Chat list headings", match: TINDER_WORDS.messagesHeading },
    message_box: { name: "Message box", match: TINDER_WORDS.messageInput },
    send: { name: "Send button", match: TINDER_WORDS.send },
    chat_menu: { name: "Conversation menu", match: TINDER_WORDS.chatMenu },
  },
  chromeLines: TINDER_CHROME_LINES,
  chatChromeLines: CHAT_CHROME_LINES,
  stopScreen,
  // Tinder opens on its cards; an offer in the way is shut.
  arrive: (kit, seen) => kit.dismissOffers(seen),
  seenLine: READ_RECEIPT,
}
