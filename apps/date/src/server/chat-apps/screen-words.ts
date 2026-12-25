import type { ChatApp, StopReason } from "@/lib/dating/options"
import type { AppScreens } from "@/server/tinder/app-screens"
import { allWords, findNode, type NodeMatch, type ScreenRead } from "@/server/tinder/screen"
import { CHAT_CHROME_LINES } from "@/server/tinder/screen-words"
import type { StopScreen } from "@/server/tinder/stop-screens"

/**
 * How each chat app's screens look (task "features/12", part 5), as
 * `src/server/facebook/screen-words.ts` has for Facebook Dating. Written on
 * 24 Dec 2026 from how the apps are known to label themselves, before any
 * phone read one: the first real run of each app is the proof, and a label
 * that is wrong is changed here.
 */

const r = (pattern: string) => new RegExp(pattern, "im")

/** Matches nothing, for the parts of a dating app a chat app has none of. */
const NOTHING: NodeMatch = {}

type ChatAppWords = {
  packageName: string
  messageInput: NodeMatch
  send: NodeMatch
  chatMenu: NodeMatch
  /** What the app says about a number or username nobody has there. */
  notOnApp: readonly RegExp[]
  /** A question on the way into a chat, such as "Continue to chat". */
  goOn?: NodeMatch
  /** Their picture at the top of a chat. */
  headerPhoto?: NodeMatch
  search?: { open: NodeMatch; box: NodeMatch }
  block: { menu: NodeMatch; confirm: NodeMatch }
  /** A message held under the finger: its Delete, the choice that deletes it for both, and the confirm. Left out where the app can't. */
  takeBack?: { remove: NodeMatch; forBoth?: NodeMatch; confirm?: NodeMatch }
  /** The heart in the row a held message shows. Left out where the app has no reactions. */
  heart?: NodeMatch
  /** The app's line under our message once they read it. */
  seen?: RegExp
  /** The first message waits until they accept it. */
  waitsForAccept?: RegExp
  /** The app's own lines inside a chat, beside the times and dates every app has. */
  chrome: readonly RegExp[]
  stops: Partial<Record<Extract<StopReason, "not_signed_in" | "banned" | "restricted" | "update_required" | "verification">, readonly RegExp[]>>
}

const HEART: NodeMatch = { text: [/^\u2764\ufe0f?$/], desc: [/^\u2764\ufe0f?$/, r("^(red )?heart$"), r("^love$"), r("^react with (a )?(red )?(heart|\u2764)")] }

export const CHAT_WORDS: Record<ChatApp, ChatAppWords> = {
  whatsapp: {
    packageName: "com.whatsapp",
    messageInput: { res: ["com.whatsapp:id/entry"], hint: [r("^(type a )?message$")] },
    send: { res: ["com.whatsapp:id/send"], desc: [r("^send$")] },
    chatMenu: { desc: [r("^more options$")] },
    notOnApp: [r("(isn'?t|is not) on whatsapp"), r("phone number shared via url is invalid")],
    goOn: { text: [r("^(continue to chat|message)$")] },
    headerPhoto: { res: ["com.whatsapp:id/conversation_contact_photo"] },
    search: { open: { desc: [r("^search$")] }, box: { hint: [r("^(search|ask meta ai or search)")] } },
    block: { menu: { text: [r("^block( contact)?$")] }, confirm: { text: [r("^block$")] } },
    takeBack: { remove: { desc: [r("^delete$")], text: [r("^delete$")] }, forBoth: { text: [r("^delete for everyone$")] } },
    heart: HEART,
    seen: r("^(read|seen)( .+)?$"),
    chrome: [r("^messages and calls are end-to-end encrypted"), r("^\\d+ unread messages?$"), r("^(read|delivered|sent|pending)$"), r("^tap to (learn more|update settings)"), r("^this (business|account) "), r("^you (blocked|unblocked) this contact")],
    stops: {
      not_signed_in: [r("^welcome to whatsapp$"), r("^agree and continue$"), r("^(enter|verify) your phone number$"), r("you'?re logged out"), r("phone number is no longer registered")],
      banned: [r("(account|number) (is|was|has been) banned"), r("no longer allowed to use whatsapp"), r("can'?t use whatsapp")],
      restricted: [r("(account|you'?re) (is |has been )?(temporarily )?restricted"), r("can'?t start new chats")],
      update_required: [r("^update whatsapp$"), r("version of whatsapp (has )?(expired|became out of date)")],
      verification: [r("enter your two-step verification pin")],
    },
  },
  zalo: {
    packageName: "com.zing.zalo",
    messageInput: { hint: [r("^(message|tin nhắn|nhập tin nhắn)")] },
    send: { desc: [r("^(send|gửi)$")], text: [r("^(send|gửi)$")] },
    chatMenu: { desc: [r("^(options|more|menu|tùy chọn|chat options)$")] },
    notOnApp: [r("(not registered|isn'?t registered|not using zalo|does not exist|doesn'?t exist)"), r("(chưa đăng ký|không tồn tại|không tìm thấy)")],
    goOn: { text: [r("^(message|chat|nhắn tin)$")] },
    search: { open: { desc: [r("^(search|tìm kiếm)$")] }, box: { hint: [r("^(search|tìm kiếm)")] } },
    block: { menu: { text: [r("^(block( messages)?|manage blocking|chặn( tin nhắn)?|quản lý chặn)$")] }, confirm: { text: [r("^(block|yes|chặn|có|đồng ý)$")] } },
    takeBack: { remove: { text: [r("^(recall|undo|thu hồi)$")], desc: [r("^(recall|thu hồi)$")] } },
    heart: HEART,
    seen: r("^(seen|đã xem)( .+)?$"),
    chrome: [r("^(seen|received|sent|đã xem|đã nhận|đã gửi)( .+)?$"), r("^(say hi|gửi lời chào)")],
    stops: {
      not_signed_in: [r("^(log ?in|đăng nhập)$[\\s\\S]*^(register|sign up|create (new )?account|đăng ký|tạo tài khoản mới)$"), r("logged out|đăng xuất khỏi thiết bị")],
      banned: [r("account (is|has been) (locked|disabled|banned)"), r("tài khoản .{0,30}bị khóa")],
      restricted: [r("account (is|has been) restricted"), r("tài khoản .{0,30}bị hạn chế")],
      update_required: [r("(update zalo|new version (is )?required|cập nhật zalo)")],
    },
  },
  viber: {
    packageName: "com.viber.voip",
    messageInput: { res: ["com.viber.voip:id/send_text"], hint: [r("^(type a |write a )?message")] },
    send: { res: ["com.viber.voip:id/btn_send"], desc: [r("^send( message)?$")] },
    chatMenu: { desc: [r("^(more options|more|chat info|menu)$")] },
    notOnApp: [r("(isn'?t|is not|not) (on|using|a) viber"), r("doesn'?t have viber"), r("not a viber (user|number)")],
    goOn: { text: [r("^(message|free message|open chat)$")] },
    search: { open: { desc: [r("^search$")] }, box: { hint: [r("^search")] } },
    block: { menu: { text: [r("^block( this)?( contact| number)?$")] }, confirm: { text: [r("^(block|ok|yes)$")] } },
    takeBack: { remove: { text: [r("^delete$")], desc: [r("^delete$")] }, forBoth: { text: [r("^delete for everyone$")] } },
    heart: HEART,
    seen: r("^seen( .+)?$"),
    chrome: [r("^(seen|delivered|sent)( .+)?$"), r("^messages sent (by participants )?in this (chat|conversation) are (end-to-end )?encrypted"), r("^this (contact|number) is not in your contact list")],
    stops: {
      not_signed_in: [r("^welcome to viber$"), r("^enter your phone number$"), r("viber (was|has been|is) deactivated")],
      banned: [r("(account|number) (is|was|has been) (blocked|banned)")],
      update_required: [r("^update viber$"), r("version of viber is (no longer|out)")],
      verification: [r("enter (your )?(viber )?pin")],
    },
  },
  text: {
    // Google's own app. Another one is the phone's to name (`smsPackage`), and its labels are tried as these.
    packageName: "com.google.android.apps.messaging",
    messageInput: { hint: [r("^(text|rcs|sms|mms)( or rcs)? message"), r("^(type a )?message$"), r("^send a (text|message)")], res: ["com.google.android.apps.messaging:id/compose_message_text"] },
    send: { desc: [r("^send( (sms|mms|rcs|message|end-to-end encrypted message|encrypted message))*$")] },
    chatMenu: { desc: [r("^more options$"), r("^more conversation options$")] },
    notOnApp: [r("^invalid (recipient|number)")],
    search: { open: { desc: [r("^search( messages)?$")] }, box: { hint: [r("^search")] } },
    block: { menu: { text: [r("^block( & report spam| and report spam| number)?$")] }, confirm: { text: [r("^(ok|block)$")] } },
    chrome: [r("^texting with "), r("^chatting with "), r("^(sms|mms|rcs|unread|now)$"), r("^\\d+ min(ute)?s?( ago)?$"), r("^(sent|delivered|read|not sent)([.,] .*)?$"), r("^(sms|mms) • ")],
    stops: {},
  },
  instagram: {
    packageName: "com.instagram.android",
    messageInput: { hint: [r("^message")], res: ["com.instagram.android:id/row_thread_composer_edittext"] },
    send: { text: [r("^send$")], desc: [r("^send$")] },
    chatMenu: { desc: [r("^(details|thread details|chat details|more options)$")] },
    notOnApp: [r("user not found"), r("(page|link) (isn'?t|is not) available"), r("sorry, this page")],
    goOn: { text: [r("^message$")] },
    search: { open: { desc: [r("^search$")], hint: [r("^search")] }, box: { hint: [r("^search")] } },
    block: { menu: { text: [r("^block$")] }, confirm: { text: [r("^block( .+)?$")] } },
    takeBack: { remove: { text: [r("^unsend$")], desc: [r("^unsend$")] }, confirm: { text: [r("^unsend$")] } },
    heart: HEART,
    seen: r("^seen( .+)?$"),
    waitsForAccept: r("^(invite sent|message request sent|request sent|you can send more messages (after|once)|.+ (needs to|has to|must) accept)"),
    chrome: [r("^(seen|sent|delivered)( .+)?$"), r("^(view profile|instagram|new messages?)$"), r("^you (don'?t )?follow (each other|.+)$"), r("^you can send more messages")],
    stops: {
      not_signed_in: [r("^(log in|i already have an account)$[\\s\\S]*^(create new account|forgot password\\?)$"), r("you'?ve been logged out")],
      banned: [r("(we )?(suspended|disabled) your account"), r("your account has been (disabled|suspended)")],
      restricted: [r("^(action blocked|try again later|we limit how often)")],
      update_required: [r("^update instagram$"), r("update (to|for) the latest version")],
      verification: [r("(confirm it'?s you|help us confirm|enter the (security|confirmation) code|suspicious login)")],
    },
  },
  telegram: {
    packageName: "org.telegram.messenger",
    messageInput: { hint: [r("^message$")] },
    send: { desc: [r("^send$")] },
    chatMenu: { desc: [r("^more options$")] },
    notOnApp: [r("(username|user).{0,40}(not (found|occupied|exist)|doesn'?t (seem to )?exist)")],
    goOn: { text: [r("^(send message|message|start)$")] },
    search: { open: { desc: [r("^search$")] }, box: { hint: [r("^search")] } },
    block: { menu: { text: [r("^block( user)?$")] }, confirm: { text: [r("^block( user)?$")] } },
    takeBack: { remove: { text: [r("^delete$")], desc: [r("^delete$")] }, forBoth: { text: [r("^also delete for .+$")] }, confirm: { text: [r("^delete$")] } },
    heart: HEART,
    seen: r("^(seen|read)( .+)?$"),
    chrome: [r("^(seen|read|sent)$"), r("^unread messages$"), r("^no messages here yet")],
    stops: {
      not_signed_in: [r("^start messaging$"), r("^your phone( number)?$")],
      banned: [r("(number|account) (is|was|has been) banned")],
      restricted: [r("only send messages to mutual contacts"), r("account (is|was) limited")],
      update_required: [r("^update telegram$")],
      verification: [r("^(two-step verification|your password)$")],
    },
  },
}

/**
 * The stop screen this is, or null. Never while a chat or the list of chats is
 * on the screen: both hold what people write, and "my account was banned" in a
 * message is not the app saying so. The words of the screen are not kept, for
 * the same reason.
 */
function chatStopScreen(words: ChatAppWords, packageName: string) {
  return (screen: ScreenRead): StopScreen | null => {
    if (screen.package !== packageName || findNode(screen, words.messageInput) || (words.search && findNode(screen, words.search.open))) return null
    const shown = allWords(screen)
    const found = Object.entries(words.stops).find(([, patterns]) => patterns.some((pattern) => pattern.test(shown)))
    return found ? { reason: found[0] as StopReason, words: "" } : null
  }
}

/** A chat app's screens for the walk kit and the chat parser. `packageName` is the phone's own texting app for Text. */
export function chatAppScreens(app: ChatApp, name: string, packageName = CHAT_WORDS[app].packageName): AppScreens {
  const words = CHAT_WORDS[app]
  return {
    appName: name,
    packageName,
    words: {
      like: NOTHING,
      dismissOffer: NOTHING,
      tabChat: NOTHING,
      newMatchesHeading: NOTHING,
      messagesHeading: NOTHING,
      messageInput: words.messageInput,
      send: words.send,
      chatMenu: words.chatMenu,
      chatProfile: NOTHING,
      unmatch: NOTHING,
      confirmUnmatch: NOTHING,
    },
    buttons: {
      message_box: { name: "Message box", match: words.messageInput },
      send: { name: "Send button", match: words.send },
      chat_menu: { name: "Conversation menu", match: words.chatMenu },
    },
    chromeLines: words.chrome,
    chatChromeLines: [...CHAT_CHROME_LINES, ...words.chrome],
    stopScreen: chatStopScreen(words, packageName),
    arrive: async (_kit, seen) => seen,
    private: true,
    seenLine: words.seen,
  }
}
