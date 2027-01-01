import * as React from "react"

import { loadDatingMatch, loadDatingProfile, markDatingMatchSeen, type DatingDashboard, type MatchDetail, type ProfileDetail } from "@/lib/api/dating/dashboard"
import { datingErrorMessage } from "@/lib/dating/errors"
import { foundMessage, leadCard, type FoundInMessages, type LeadListItem, type LeadPlace } from "@/lib/dating/leads"
import type { DatingApp } from "@/lib/dating/options"

/** A lead read as the pointer headed for it is kept this long (part 7 of "features/07"). */
const PREFETCH_FRESH_MS = 30_000
/** A message that goes within this long keeps the dashboard looking often, so its row changes as it goes. */
const SOON_MS = 60_000

type Settled<T> = { value: T } | { error: string }
type Loaded<T> = { id: string } & Settled<T>

/** A detail's answer or its error, so one lead that is gone never stops the dashboard refreshing. */
async function settle<T>(work: Promise<T>): Promise<Settled<T>> {
  try {
    return { value: await work }
  } catch (error) {
    return { error: datingErrorMessage(error) }
  }
}

/** One of ours that is on its way now, or goes by itself within a minute. */
function isGoingOut(message: MatchDetail["messages"][number]): boolean {
  if (message.status === "sending") return true
  return message.status === "later" && !message.heldAt && message.sendAt !== null && new Date(message.sendAt).getTime() - Date.now() < SOON_MS
}

/** Which of a lead's chats shows, and the message it opens at. */
type ChatPick = { leadId: string; matchId: string | null; chatId: string | null; jumpTo: string | null }

/**
 * The open lead: its card and its chat, read on opening and again with every
 * refresh, and which of its chats shows.
 */
export function useOpenLead({
  data,
  lead,
  asked,
  app,
  words,
  found,
  alsoReadRef,
}: {
  data: DatingDashboard
  lead: LeadListItem | null
  /** What the address names: the lead, or one of its chats. */
  asked: string | undefined
  /** The app's tab, whose chat opens first. */
  app: DatingApp | undefined
  /** The search, whose found message the chat opens at. */
  words: string | undefined
  found: FoundInMessages
  /** Where the refresh looks for what to read with the dashboard. */
  alsoReadRef: React.RefObject<(() => Promise<unknown>) | null>
}) {
  const [profile, setProfile] = React.useState<Loaded<ProfileDetail> | null>(null)
  const [match, setMatch] = React.useState<Loaded<MatchDetail> | null>(null)
  // The chat that shows is picked as the lead opens (the one with the message a
  // search found, the chat a link names, the tab's app's, or the one with the
  // newest message) and then stays: a message in another chat must not swap the
  // one being typed in.
  const [pick, setPick] = React.useState<ChatPick | null>(null)
  const firstChat = (target: LeadListItem): ChatPick => {
    const hit = foundMessage(target, words, found)
    if (hit) return { leadId: target.id, matchId: hit.matchId, chatId: hit.chatId, jumpTo: hit.messageId }
    // Their places are in order, the newest open one first, so a half's first is its newest.
    const half = target.halves.find((each) => each.matchId && each.matchId === asked) ?? target.halves.find((each) => each.matchId && each.app === app)
    const place = (half ?? target).places[0]
    return { leadId: target.id, matchId: place?.matchId ?? null, chatId: place?.chatId ?? null, jumpTo: null }
  }
  if (lead && pick?.leadId !== lead.id) setPick(firstChat(lead))

  const openPlace: LeadPlace | null = React.useMemo(
    () => lead?.places.find((place) => place.matchId === pick?.matchId && place.chatId === pick.chatId) ?? lead?.places[0] ?? null,
    [lead, pick]
  )
  const cardId = lead ? leadCard(lead) : null
  const matchId = openPlace?.matchId ?? null

  const readOpen = React.useCallback(async () => {
    const [card, chat] = await Promise.all([cardId ? settle(loadDatingProfile(cardId)) : null, matchId ? settle(loadDatingMatch(matchId)) : null])
    if (cardId && card) setProfile({ id: cardId, ...card })
    if (matchId && chat) setMatch({ id: matchId, ...chat })
  }, [cardId, matchId])
  // Read on opening, a tick later, so nothing is set while the effect runs.
  React.useEffect(() => {
    alsoReadRef.current = readOpen
    const timer = setTimeout(() => void readOpen())
    return () => {
      clearTimeout(timer)
      alsoReadRef.current = null
    }
  }, [alsoReadRef, readOpen])

  const warm = useWarmLeads(data)
  const cardRead = cardId ? (profile?.id === cardId ? profile : warm.card(cardId)) : null
  const chatRead = matchId ? (match?.id === matchId ? match : warm.chat(matchId)) : null
  const profileValue = cardRead && "value" in cardRead ? cardRead.value : null
  const matchValue = chatRead && "value" in chatRead ? chatRead.value : null
  // A chat that just went shows the match's first one, and Send, Refresh and what counts as read go with what shows.
  const chat = matchValue?.chats.find((each) => each.id === (openPlace?.chatId ?? null)) ?? matchValue?.chats[0]
  const chatId = chat?.id ?? null

  // Opening a chat reads it: its unread count goes back to none. Another chat of the same lead keeps its own.
  const seen = React.useRef<string | null>(null)
  React.useEffect(() => {
    const key = matchValue && `${matchValue.id}:${chatId ?? ""}`
    if (!matchValue || seen.current === key || matchValue.sample) return
    seen.current = key
    if (matchValue.messages.some((message) => message.chatId === chatId)) void markDatingMatchSeen(matchValue.id, chatId).catch(() => {})
  }, [matchValue, chatId])

  return {
    profile: profileValue,
    match: matchValue,
    chat,
    chatId,
    place: openPlace,
    pick,
    setPick,
    loading: Boolean(lead && ((cardId && !cardRead) || (matchId && !chatRead))),
    error: (cardRead && "error" in cardRead ? cardRead.error : null) ?? (chatRead && "error" in chatRead ? chatRead.error : null),
    /** Something on this lead is under way, so the dashboard looks again often. */
    active: Boolean(profileValue?.aiBusy || profileValue?.pendingSwipe || matchValue?.aiBusy || matchValue?.pending.length || matchValue?.messages.some(isGoingOut)),
    prefetch: warm.prefetch,
  }
}

export type OpenLead = ReturnType<typeof useOpenLead>

/** Leads read as the pointer headed for them, so opening one draws at once. Each read is kept for half a minute, then dropped. */
function useWarmLeads(data: DatingDashboard) {
  const [warm, setWarm] = React.useState<Record<string, Settled<ProfileDetail | MatchDetail>>>({})
  const asking = React.useRef(new Set<string>())
  const timers = React.useRef(new Set<ReturnType<typeof setTimeout>>())
  React.useEffect(() => {
    const running = timers.current
    return () => running.forEach((timer) => clearTimeout(timer))
  }, [])

  const keep = (key: string, read: () => Promise<ProfileDetail | MatchDetail>) => {
    // One read at a time, and none while the last is still kept.
    if (asking.current.has(key) || key in warm) return
    asking.current.add(key)
    void settle(read())
      .then((result) => {
        setWarm((now) => ({ ...now, [key]: result }))
        const timer = setTimeout(() => {
          timers.current.delete(timer)
          setWarm((now) => Object.fromEntries(Object.entries(now).filter(([kept]) => kept !== key)))
        }, PREFETCH_FRESH_MS)
        timers.current.add(timer)
      })
      .finally(() => asking.current.delete(key))
  }

  return {
    card: (id: string) => (warm[`card:${id}`] as Settled<ProfileDetail> | undefined) ?? null,
    chat: (id: string) => (warm[`chat:${id}`] as Settled<MatchDetail> | undefined) ?? null,
    prefetch: (leadId: string) => {
      const target = data.leads.find((each) => each.id === leadId)
      if (!target) return
      const cardId = leadCard(target)
      const { matchId } = target
      if (cardId) keep(`card:${cardId}`, () => loadDatingProfile(cardId))
      if (matchId) keep(`chat:${matchId}`, () => loadDatingMatch(matchId))
    },
  }
}
