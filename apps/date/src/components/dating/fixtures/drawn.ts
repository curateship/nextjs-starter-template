import { vi } from "vitest"

import type { ChatView } from "@/components/dating/lead-chat"
import type { ReplyActions } from "@/components/dating/reply-box"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import type { LeadListItem } from "@/lib/dating/leads"

/**
 * A lead, their chats and what the reply box can do, as the dashboard sends
 * them, for the tests that draw the real components. Each test says only what
 * it is about.
 */

const AT = new Date("2099-01-01T19:00:00Z")

export function drawnChat(over: Partial<ChatView> = {}): ChatView {
  return {
    id: null,
    app: "tinder",
    open: true,
    at: AT,
    unread: 0,
    quietUntil: null,
    address: "",
    startedAt: null,
    leftAt: null,
    unreachable: false,
    blocked: false,
    waitsForAccept: false,
    contactName: "",
    shownName: "",
    shownPhotoId: null,
    shownPhotoSame: null,
    ...over,
  }
}

/** A chat in WhatsApp, opened after the one on the dating app. */
export function drawnWhatsApp(over: Partial<ChatView> = {}): ChatView {
  return drawnChat({ id: "wa", app: "whatsapp", address: "+14165550134", contactName: "Vera Tinder", startedAt: AT, ...over })
}

export function drawnMessage(id: string, over: Partial<MatchDetail["messages"][number]> = {}): MatchDetail["messages"][number] {
  return {
    id,
    chatId: null,
    direction: "in",
    sentBy: "them",
    kind: "text",
    text: `line ${id}`,
    status: "sent",
    error: "",
    sentAt: AT,
    createdAt: AT,
    english: "",
    meaning: "",
    photoId: null,
    reaction: "",
    seenWords: "",
    sendAt: null,
    heldAt: null,
    batchId: null,
    takenBackAt: null,
    canTakeBack: false,
    ...over,
  }
}

/** Vera, met on Tinder, with nothing said and no draft. */
export function drawnMatch(over: Partial<MatchDetail> = {}): MatchDetail {
  return {
    id: "m1",
    app: "tinder",
    theirName: "Vera",
    photoId: null,
    matchedAt: AT,
    chats: [drawnChat()],
    answersIn: null,
    messages: [],
    draft: "",
    draftChatId: null,
    draftEnglish: "",
    draftWhy: "",
    draftMadeAt: null,
    draftSendAt: null,
    draftProposesDate: false,
    draftHeld: false,
    draftWaits: false,
    draftAutomate: false,
    draftGate: { go: true },
    canUndoDraft: false,
    flagged: null,
    askQuestion: "",
    aiError: "",
    aiBusy: false,
    dateProposedAt: null,
    unmatchedAt: null,
    gone: false,
    messagesFromThem: 0,
    messagesFromUs: 0,
    draftKind: "reply",
    draftChoices: [],
    facts: [],
    otherFacts: [],
    jokes: [],
    memberNote: "",
    aiOff: false,
    endedAt: null,
    endedLine: "",
    movedToTextAt: null,
    unmatchedBy: null,
    nudgedAt: null,
    dateAcceptedAt: null,
    dateAcceptedLine: "",
    theirNumber: "",
    reach: {},
    wantsMove: null,
    askMove: false,
    unreachableOn: [],
    askedOut: null,
    otherDay: null,
    otherDayAt: null,
    datePick: null,
    moveWarnings: [],
    zone: { zone: "America/Toronto", from: "phone" },
    dateAt: null,
    datePlace: "",
    dateMap: "",
    inGoogleCalendar: false,
    briefLines: [],
    briefQuestions: [],
    briefMadeAt: null,
    briefError: "",
    dateOutcome: null,
    dateNote: "",
    catchUp: [],
    trend: { trend: "too_early", reason: "" },
    sample: false,
    profile: null,
    pending: [],
    reportedAt: null,
    canReport: false,
    ...over,
  }
}

/** Vera's row in the list, whose chat is on Tinder. */
export function drawnLead(over: Partial<LeadListItem> = {}): LeadListItem {
  return {
    app: "tinder",
    apps: ["tinder"],
    halves: [],
    id: "m1",
    profileId: null,
    matchId: "m1",
    name: "Vera",
    age: 29,
    photoId: null,
    score: null,
    swipe: "none",
    swipedBy: null,
    status: "chatting",
    overWhy: null,
    waiting: null,
    lastLine: "",
    lastLineOurs: false,
    lastLineUnsent: null,
    movedToText: false,
    changedAt: AT,
    unreadCount: 0,
    trend: "too_early",
    places: [{ matchId: "m1", chatId: null, app: "tinder", at: AT, open: true }],
    dateAccepted: false,
    dateAt: null,
    datePlace: "",
    sample: false,
    source: null,
    laterUntil: null,
    starred: false,
    canPutOff: true,
    secondLook: false,
    draft: "",
    draftApp: null,
    ...over,
  }
}

export function drawnReplyActions(over: Partial<ReplyActions> = {}): ReplyActions {
  return {
    send: vi.fn(async () => true),
    showThree: vi.fn(async () => true),
    tone: vi.fn(async () => true),
    dismissDraft: vi.fn(async () => true),
    undoDraft: vi.fn(),
    react: vi.fn(async () => true),
    writeReply: vi.fn(async () => true),
    tidy: vi.fn(async () => null),
    setAiDrafts: vi.fn(),
    saveNote: vi.fn(async () => true),
    moveTo: vi.fn(),
    openRules: vi.fn(),
    ...over,
  }
}
