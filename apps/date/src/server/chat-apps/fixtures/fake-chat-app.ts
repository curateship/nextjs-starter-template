import sharp from "sharp"

import { chatLink } from "@/lib/dating/chat-address"
import type { ChatApp, PhoneActionKind } from "@/lib/dating/options"
import type { PhoneAnswer } from "@/server/phone/actions"
import { build, HEIGHT, homeScreen, WIDTH, type BuiltScreen } from "@/server/tinder/fixtures/screens"
import type { ScreenNode } from "@/server/tinder/screen"

import { CHAT_WORDS } from "../screen-words"

/**
 * A pretend chat app on a pretend phone, for the walks of task "features/12".
 * Its labels follow the same guesses as `../screen-words.ts`, so a test here
 * proves what a walk does and not that a real app looks like this.
 *
 * The app opens on its list of chats, with people on it who are no leads,
 * because that is what the real one does and what no walk may keep.
 */

export type FakeBubble = { direction: "in" | "out"; text: string; photo?: boolean; reaction?: string }
export type FakeChat = { address: string; /** The top line of the chat. */ header: string; bubbles: FakeBubble[]; blocked?: boolean; seen?: string }

type Labels = { input: string; send: string; menu: string; block: string; confirmBlock: string; remove?: string; forBoth?: string; confirmRemove?: string; notOnApp: string; signedOut: string[] }

/** How each app labels what a walk needs. */
const LABELS: Record<ChatApp, Labels> = {
  whatsapp: { input: "Message", send: "Send", menu: "More options", block: "Block", confirmBlock: "Block", remove: "Delete", forBoth: "Delete for everyone", notOnApp: "The phone number +0 isn't on WhatsApp.", signedOut: ["Welcome to WhatsApp", "Agree and continue"] },
  zalo: { input: "Message", send: "Send", menu: "Options", block: "Block", confirmBlock: "Yes", remove: "Recall", notOnApp: "This phone number is not registered or not allowed to be searched", signedOut: ["Log in", "Register"] },
  viber: { input: "Type a message...", send: "Send", menu: "More options", block: "Block this contact", confirmBlock: "Block", remove: "Delete", forBoth: "Delete for everyone", notOnApp: "This number isn't on Viber", signedOut: ["Welcome to Viber"] },
  text: { input: "Text message", send: "Send SMS", menu: "More options", block: "Block & report spam", confirmBlock: "OK", notOnApp: "Invalid recipient", signedOut: [] },
  instagram: { input: "Message...", send: "Send", menu: "Details", block: "Block", confirmBlock: "Block", remove: "Unsend", confirmRemove: "Unsend", notOnApp: "User not found", signedOut: ["Log in", "Create new account"] },
  telegram: { input: "Message", send: "Send", menu: "More options", block: "Block user", confirmBlock: "Block user", remove: "Delete", forBoth: "Also delete for Noor", confirmRemove: "Delete", notOnApp: "Sorry, this user doesn't seem to exist.", signedOut: ["Start Messaging"] },
}

type Spec = Parameters<typeof build>[1][number]
type Where = "home" | "list" | "chat" | "menu" | "confirm" | "held" | "remove" | "not-on-app" | "signed-out" | "photo" | "search"

export class FakeChatApp {
  where: Where = "home"
  open: FakeChat | null = null
  typed = ""
  held: FakeBubble | null = null
  scroll = 0
  sent: string[] = []
  links: string[] = []
  contacts = new Set<string>()
  steps: Array<{ kind: PhoneActionKind; payload: Record<string, unknown> }> = []
  installed = true
  signedIn = true
  /** The link does nothing, so only the app's search finds the chat. */
  linkBroken = false
  /** Runs before a screen is read, for something to happen between two steps. */
  before: ((step: { kind: PhoneActionKind; payload: Record<string, unknown> }) => void) | null = null
  private tags = new Map<string, string>()
  private nodes: ScreenNode[] = []
  readonly packageName: string

  readonly app: ChatApp
  chats: FakeChat[]
  /** Off, a click on Block shows the chat again and no question. */
  asksBeforeBlocking = true
  /** Everybody else on the app's list, who is nobody's lead. */
  readonly others: Array<{ name: string; preview: string }>

  constructor(app: ChatApp, chats: FakeChat[], others: Array<{ name: string; preview: string }> = []) {
    this.app = app
    this.chats = chats
    this.others = others
    this.packageName = CHAT_WORDS[app].packageName
  }

  private screen(): BuiltScreen {
    const labels = LABELS[this.app]
    const own = (specs: Spec[]) => build(this.packageName, specs)
    const button = (text: string, index: number, tag: string): Spec => ({ text, click: true, bounds: [200, 700 + index * 160, 880, 820 + index * 160], tag })
    switch (this.where) {
      case "home":
        return homeScreen()
      case "signed-out":
        return own(labels.signedOut.map((text, index) => button(text, index, "")))
      case "not-on-app":
        return own([{ text: labels.notOnApp, bounds: [100, 1000, 980, 1100] }, button("OK", 3, "back")])
      case "list":
        return own([
          { desc: "Search", click: true, bounds: [900, 90, 1040, 190], tag: "search" },
          ...[...this.others, ...this.chats.map((chat) => ({ name: chat.header, preview: chat.bubbles.at(-1)?.text ?? "" }))].flatMap((row, index): Spec[] => [
            { text: row.name, click: true, bounds: [220, 300 + index * 200, 900, 370 + index * 200], tag: `row:${row.name}` },
            { text: row.preview, bounds: [220, 375 + index * 200, 900, 440 + index * 200] },
          ]),
        ])
      case "search":
        return own([
          { cls: "EditText", edit: true, click: true, text: this.typed, hint: "Search", bounds: [140, 90, 1040, 190], tag: "input" },
          ...(this.typed ? this.chats.filter((chat) => chat.header.toLowerCase().includes(this.typed.toLowerCase())) : []).map((chat, index): Spec => ({ text: chat.header, click: true, bounds: [220, 300 + index * 200, 900, 370 + index * 200], tag: `row:${chat.header}` })),
        ])
      case "photo":
        return own([{ desc: "Photo, full screen", bounds: [0, 300, WIDTH, 2100] }, { desc: "Back", click: true, bounds: [20, 100, 120, 200], tag: "back" }])
      case "menu":
        return own([button(labels.block, 0, "block")])
      case "confirm":
        return own([{ text: "They will no longer be able to message you.", bounds: [200, 500, 880, 600] }, button(labels.confirmBlock, 0, "confirm-block")])
      case "held":
        return own([
          { text: "❤️", click: true, bounds: [200, 400, 320, 520], tag: "heart" },
          ...(labels.remove && this.held?.direction === "out" ? [button(labels.remove, 0, "remove")] : []),
        ])
      case "remove":
        return own([...(labels.forBoth ? [button(labels.forBoth, 0, labels.confirmRemove ? "tick-both" : "removed")] : []), ...(labels.confirmRemove ? [button(labels.confirmRemove, 2, "removed")] : [])])
      case "chat":
        return this.conversation(this.open!)
    }
  }

  private conversation(chat: FakeChat): BuiltScreen {
    const labels = LABELS[this.app]
    const end = Math.max(chat.bubbles.length - this.scroll * 4, 0)
    const shown = chat.bubbles.slice(Math.max(end - 7, 0), end)
    const newest = shown.length > 0 && end === chat.bubbles.length
    return build(this.packageName, [
      { desc: "Navigate up", cls: "ImageView", click: true, bounds: [20, 100, 120, 200], tag: "back" },
      { text: chat.header, bounds: [200, 110, 700, 180] },
      { text: "online", bounds: [200, 185, 700, 230] },
      { desc: "Video call", cls: "ImageView", click: true, bounds: [780, 100, 880, 200] },
      { desc: labels.menu, cls: "ImageView", click: true, bounds: [960, 100, 1060, 200], tag: "menu" },
      ...shown.map((bubble, index): Spec => {
        const bounds: ScreenNode["bounds"] = bubble.direction === "in" ? [40, 400 + index * 220, 700, 540 + index * 220] : [380, 400 + index * 220, 1040, 540 + index * 220]
        const tag = `bubble:${end - shown.length + index}`
        return bubble.photo ? { desc: "Photo", cls: "ImageView", click: true, bounds, tag } : { text: bubble.text, bounds, tag }
      }),
      ...(newest && chat.seen ? [{ text: chat.seen, bounds: [800, 545 + (shown.length - 1) * 220, 1040, 590 + (shown.length - 1) * 220] as ScreenNode["bounds"] }] : []),
      { cls: "EditText", edit: true, click: true, text: this.typed, hint: labels.input, bounds: [40, 2160, 860, 2280], tag: "input" },
      ...(this.typed ? [{ desc: labels.send, text: "", cls: "ImageView", click: true, bounds: [880, 2160, 1040, 2280] as ScreenNode["bounds"], tag: "send" }] : [{ desc: "Voice message", cls: "ImageView", click: true, bounds: [880, 2160, 1040, 2280] as ScreenNode["bounds"] }]),
    ])
  }

  private tap(tag: string | undefined) {
    if (!tag) return
    const name = tag.startsWith("row:") ? tag.slice(4) : ""
    if (name) this.enter(this.chats.find((chat) => chat.header === name) ?? null)
    else if (tag.startsWith("bubble:")) this.where = this.open?.bubbles[Number(tag.slice(7))]?.photo ? "photo" : this.where
    else if (tag === "back") this.back()
    else if (tag === "search") [this.where, this.typed] = ["search", ""]
    else if (tag === "menu") this.where = "menu"
    else if (tag === "block") this.where = this.asksBeforeBlocking ? "confirm" : "chat"
    else if (tag === "confirm-block") {
      this.open!.blocked = true
      this.where = "chat"
    } else if (tag === "heart") {
      this.held!.reaction = "❤️"
      this.where = "chat"
    } else if (tag === "remove") this.where = LABELS[this.app].forBoth || LABELS[this.app].confirmRemove ? "remove" : this.removed()
    else if (tag === "removed") this.where = this.removed()
    else if (tag === "send" && this.typed) {
      this.open!.bubbles.push({ direction: "out", text: this.typed })
      this.sent.push(this.typed)
      this.typed = ""
      this.scroll = 0
    }
  }

  private removed(): Where {
    this.open!.bubbles = this.open!.bubbles.filter((bubble) => bubble !== this.held)
    return "chat"
  }

  private enter(chat: FakeChat | null) {
    this.open = chat
    this.typed = ""
    this.scroll = 0
    this.where = chat ? "chat" : "not-on-app"
  }

  private back() {
    this.where = this.where === "photo" || this.where === "menu" || this.where === "confirm" || this.where === "held" || this.where === "remove" ? "chat" : this.where === "chat" || this.where === "search" ? "list" : "home"
  }

  private async answer(extra: Record<string, unknown>, withScreen: boolean): Promise<PhoneAnswer> {
    if (!withScreen) return { answer: extra, screenshot: null }
    const { screen, tags } = this.screen()
    this.tags = tags
    this.nodes = screen.nodes
    const picture = await sharp({ create: { width: 108, height: 240, channels: 3, background: this.where === "photo" ? "#884422" : "#dddddd" } }).jpeg().toBuffer()
    return { answer: { ...extra, screen }, screenshot: picture.toString("base64") }
  }

  private tagAt(x: number, y: number): string | undefined {
    const under = this.nodes.filter((node) => this.tags.has(node.id) && x >= node.bounds[0] && x <= node.bounds[2] && y >= node.bounds[1] && y <= node.bounds[3])
    return under.length ? this.tags.get(under.at(-1)!.id) : undefined
  }

  /** The phone's side of one plain action. */
  drive = async (kind: PhoneActionKind, payload: Record<string, unknown>): Promise<PhoneAnswer> => {
    this.steps.push({ kind, payload })
    this.before?.({ kind, payload })
    const thenRead = payload.thenRead === true
    switch (kind) {
      case "open-link": {
        const link = String(payload.link)
        this.links.push(link)
        if (!this.installed) return this.answer({ installed: false }, false)
        if (!this.signedIn) this.where = "signed-out"
        else if (this.linkBroken) this.where = "list"
        else this.enter(this.chats.find((chat) => chatLink(this.app, chat.address) === link) ?? null)
        return this.answer({ installed: true }, thenRead)
      }
      case "open-app":
        if (!this.installed) return this.answer({ installed: false }, false)
        this.where = this.signedIn ? "list" : "signed-out"
        return this.answer({ installed: true, opened: true }, thenRead)
      case "share-photo": {
        const chat = this.chats.find((each) => each.address === payload.address) ?? null
        this.enter(chat)
        this.typed = "a photo"
        return this.answer({ installed: true }, thenRead)
      }
      case "save-contact":
        if (this.contacts.has(String(payload.name))) return this.answer({ taken: true }, false)
        this.contacts.add(String(payload.name))
        return this.answer({ saved: true }, false)
      case "delete-contact":
        return this.answer({ deleted: this.contacts.delete(String(payload.name)) }, false)
      case "tap":
        this.tap(this.tagAt(Number(payload.x), Number(payload.y)))
        return this.answer({ done: true }, thenRead)
      case "swipe": {
        const tag = this.tagAt(Number(payload.x1), Number(payload.y1))
        if (Number(payload.holdMs) > 0 && tag?.startsWith("bubble:")) {
          this.held = this.open!.bubbles[Number(tag.slice(7))]
          this.where = "held"
        } else if (this.where === "chat") {
          const up = Number(payload.y2) < Number(payload.y1)
          if (up) this.scroll = Math.max(this.scroll - 1, 0)
          else if ((this.scroll + 1) * 4 < (this.open?.bubbles.length ?? 0)) this.scroll += 1
        }
        return this.answer({ done: true }, thenRead)
      }
      case "type":
        this.typed = String(payload.text)
        return this.answer({ done: true }, thenRead)
      case "back":
        this.back()
        return this.answer({ done: true }, thenRead)
      case "home":
      case "close-app":
        this.where = "home"
        return this.answer({ done: true, closed: true }, thenRead)
      case "read-screen":
        return this.answer({}, true)
      case "screenshot":
        return { answer: { screenWidth: WIDTH, screenHeight: HEIGHT }, screenshot: null }
    }
  }
}

