import { ActivityIcon, CalendarHeartIcon, CheckCheckIcon, GaugeIcon, HeartIcon, Loader2Icon, MessageSquareIcon, OctagonXIcon, SendIcon } from "lucide-react"

import { PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { RecordTabs } from "@/components/shared/record-tabs"
import { Badge } from "@/components/ui/badge"
import { ErrorRow } from "@/components/ui/error-row"
import { readCardAgain, type MatchDetail, type ProfileDetail } from "@/lib/api/dating/dashboard"
import { CHAT_TREND_WORDS } from "@/lib/dating/chat-trend"
import { CARD_FLAG_WORDS, isRepeat } from "@/lib/dating/options"

import { NoDraftReason } from "./no-draft-reason"
import { useDating } from "./use-dating"
import { whenWords } from "./words"

/**
 * The AI analysis tab: what the AI thinks of the card, and of the chat once
 * there is one, as two tabs of one block (Tyler, 1 Jan 2027: "Consolidate them
 * into as one blocks with 3 tabs that make sense"). The score is the AI's own,
 * also where the member gave another.
 */
export function LeadAnalysis({ profile, match, start }: { profile: ProfileDetail | null; match: MatchDetail | null; start: (action: RecordAction) => void }) {
  return (
    <>
      <RecordTabs
        storageId="date-lead-score"
        icon={<GaugeIcon />}
        title="AI analysis"
        tabs={[
          { key: "score", name: "Score", lines: <Score profile={profile} match={match} /> },
          match ? { key: "chat", name: "The chat", lines: <Chat match={match} /> } : null,
        ]}
      />
      {match ? <NoDraftReason match={match} start={start} /> : null}
    </>
  )
}

function Score({ profile, match }: { profile: ProfileDetail | null; match: MatchDetail | null }) {
  const { data, act } = useDating()
  const score = profile?.score ?? match?.profile?.score ?? null
  const read = profile?.read ?? match?.profile?.read ?? []
  const flags = profile?.flags ?? match?.profile?.flags ?? []
  const likeAbove = data.apps.find((item) => item.app === profile?.app)?.rules.likeAbove
  const noScore =
    profile?.sample || match?.sample
      ? "A sample the AI has not read."
      : isRepeat({ aiFlags: flags })
        ? "Swiped as you did the last time, before the AI had read them."
        : profile
          ? "Not read by the AI yet. It reads new cards on its next pass."
          : "The AI has only the chat."
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 text-sm">
      {score !== null ? (
        <>
          <PropertyRows>
            <PropertyFact icon={<GaugeIcon />} label="The AI's score" value={`${score} out of 100`} />
            {likeAbove === undefined ? null : <PropertyFact icon={<HeartIcon />} label="You like at" value={String(likeAbove)} />}
            {profile?.checkedTwice ? <PropertyFact icon={<CheckCheckIcon />} label="Checked" value="Twice" /> : null}
            {profile?.dealbreakers.length ? (
              <PropertyLong icon={<OctagonXIcon />} label="Dealbreakers">
                {profile.dealbreakers.join("; ")}
              </PropertyLong>
            ) : null}
          </PropertyRows>
          {read.length ? (
            <ul className="grid list-disc gap-1 pl-4 leading-relaxed">
              {read.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
        </>
      ) : profile?.aiBusy ? (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin" />
          The AI is reading this card.
        </p>
      ) : (
        <p className="text-muted-foreground">{noScore}</p>
      )}
      {flags.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {flags.map((flag) => (
            <li key={flag}>
              <Badge variant="secondary" className="font-normal">
                {CARD_FLAG_WORDS[flag]}
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      {profile?.aiError ? (
        <ErrorRow message={profile.aiError} onRetry={profile.sample ? undefined : () => void act(`read-again:${profile.id}`, () => readCardAgain(profile.id))} className="justify-items-start gap-2 px-0 py-0 text-left" />
      ) : null}
    </div>
  )
}

function Chat({ match }: { match: MatchDetail }) {
  const { trend, reason } = match.trend
  return (
    <PropertyRows>
      <PropertyFact icon={<SendIcon />} label="Sent by you" value={String(match.messagesFromUs)} />
      <PropertyFact icon={<MessageSquareIcon />} label="Sent by them" value={String(match.messagesFromThem)} />
      <PropertyFact icon={<CalendarHeartIcon />} label="Date suggested" value={match.dateProposedAt ? whenWords(match.dateProposedAt) : "-"} tone={match.dateProposedAt ? "plain" : "empty"} />
      <PropertyFact
        icon={<ActivityIcon />}
        label="How warm"
        value={CHAT_TREND_WORDS[trend]}
        tip={`${reason.replace(/^[^:]+:\s*/, "")}${trend === "too_early" ? "" : " Times are when Date saw each message."}`}
      />
    </PropertyRows>
  )
}
