import type * as React from "react"
import { CalendarHeartIcon, CalendarIcon, CircleDotIcon, ClockIcon, GaugeIcon, GlobeIcon, HandIcon, ScanSearchIcon, SmartphoneIcon, UserIcon } from "lucide-react"

import { PropertyButton, PropertyDate, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import type { RecordAction } from "@/components/shared/record-footer"
import { saveLeadZone } from "@/lib/api/dating/chats"
import type { MatchDetail, ProfileDetail } from "@/lib/api/dating/dashboard"
import { renameLead } from "@/lib/api/dating/leads"
import { asksHowItWent, LEAD_STATUS_WORDS, leadApps, type LeadListItem } from "@/lib/dating/leads"
import { DATE_OUTCOME_WORDS, MATCHED_SOURCES } from "@/lib/dating/options"
import { ZONE_CHOICES, ZONE_FROM_WORDS, zoneCity } from "@/lib/dating/their-zone"

import { recordsOf, type LeadActionTools } from "./lead-actions"
import { appPicks, commitScore, LEAD_NAME_MAX, nameTip, pickOne, SCORE_TIP, statusPicks } from "./lead-picks"
import type { ChatAsks } from "./lead-questions"
import { LEAD_DOT } from "./lead-status-style"
import { appNames } from "./phone-apps"
import { dateTimeWords, whenSaid } from "./words"

/** In the time zone's list, the pick that lets Date work it out again. */
const WORKED_OUT = "auto"

/** The clock where they are, "Toronto, 9:41 PM". */
function clockThere(zone: string): string {
  return `${zoneCity(zone)}, ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone })}`
}

/** "The AI, Dec 3, 9:40 PM", or that a swipe is on its way. */
function swipedByWords(lead: LeadListItem, profile: ProfileDetail | null): string {
  if (profile?.pendingSwipe) return `${profile.pendingSwipe === "super" ? "Super Like" : profile.pendingSwipe === "like" ? "Like" : "Pass"} sent to the phone`
  if (!lead.swipedBy) return "Nobody yet"
  return `${lead.swipedBy === "ai" ? "The AI" : "You"}${profile?.swipedAt ? `, ${whenSaid(profile.swipedAt)}` : ""}`
}

/**
 * The lead's facts as lines (section E of "Polish/01"). What can be changed in
 * the table is changed here with the same picks, and so are their time zone and
 * the date. What their card says and their Instagram pictures are tabs of the
 * same block (Tyler, 1 Jan 2027: "Consolidate them into as one blocks with 3
 * tabs that make sense").
 */
export function LeadDetails({
  lead,
  profile,
  match,
  tools,
  asks,
  about,
  instagram,
}: {
  lead: LeadListItem
  profile: ProfileDetail | null
  match: MatchDetail | null
  tools: LeadActionTools
  asks: ChatAsks
  /** What the app showed on their card. Nothing for a lead with no card. */
  about?: React.ReactNode
  /** Their Instagram pictures, and how many. Nothing when the card had none. */
  instagram?: { count: number; lines: React.ReactNode } | null
}) {
  const { dating } = tools
  const start = (action: RecordAction) => asks.start(action)
  const statuses = statusPicks(tools, lead, start)
  const apps = appPicks(tools, lead, start)
  const status = {
    icon: <CircleDotIcon />,
    label: "Status",
    value: (
      <span className="flex min-w-0 items-center gap-2">
        <span aria-hidden className={`size-2 shrink-0 rounded-full ${LEAD_DOT[lead.status]}`} />
        <span className="truncate">{LEAD_STATUS_WORDS[lead.status]}</span>
      </span>
    ),
  }
  const app = { icon: <SmartphoneIcon />, label: leadApps(lead).length > 1 ? "Apps" : "App", value: appNames(leadApps(lead)) }
  const zones = match && !ZONE_CHOICES.includes(match.zone.zone) ? [match.zone.zone, ...ZONE_CHOICES] : ZONE_CHOICES
  const howItWent = match && (match.dateOutcome || asksHowItWent(match))
  const notSwiped = !lead.swipedBy && !profile?.pendingSwipe && profile && !profile.sample && !MATCHED_SOURCES.includes(profile.source)
  const general = (
    <PropertyRows>
      <PropertyTextRow
        icon={<UserIcon />}
        label="Name"
        name="Your name for them"
        tip={nameTip(lead)}
        value={lead.name}
        placeholder={lead.nameOnApp}
        maxLength={LEAD_NAME_MAX}
        onCommit={(name) => void dating.act(`name:${lead.id}`, () => renameLead(recordsOf(lead), name))}
      />
      {lead.ownName ? <PropertyFact icon={<UserIcon />} label="Name on the app" value={lead.nameOnApp} /> : null}
      {statuses.length ? <PropertyMenuRow {...status} options={statuses} selected="" onPick={pickOne(statuses)} /> : <PropertyFact {...status} />}
      {apps.length ? <PropertyMenuRow {...app} options={apps} selected="" onPick={pickOne(apps)} /> : <PropertyFact {...app} />}
      <PropertyTextRow
        icon={<GaugeIcon />}
        label="Score"
        tip={SCORE_TIP}
        value={lead.score === null ? "" : String(lead.score)}
        shown={lead.score === null ? "" : `${lead.score} out of 100${lead.ownScore === null ? "" : ", yours"}`}
        inputMode="numeric"
        maxLength={3}
        onCommit={(text) => commitScore(dating, lead, text)}
      />
      <PropertyFact
        icon={<HandIcon />}
        label="Swiped by"
        value={swipedByWords(lead, profile)}
        tone={lead.swipedBy || profile?.pendingSwipe ? "plain" : "empty"}
        tip={notSwiped ? "Pass and Like are at the foot of this panel. The P and L keys do the same." : profile?.pendingSwipe ? `The phone swipes once it has checked ${lead.name} is still in front.` : undefined}
      />
      {profile ? <PropertyFact icon={<ScanSearchIcon />} label="Card read" value={<PropertyDate value={profile.readAt} time />} /> : null}
      <PropertyFact icon={<CalendarIcon />} label="Last change" value={<PropertyDate value={lead.changedAt} time />} />
      {lead.laterUntil ? <PropertyFact icon={<ClockIcon />} label="Put off until" value={<PropertyDate value={lead.laterUntil} time />} /> : null}
      {match ? (
        <PropertyMenuRow
          icon={<GlobeIcon />}
          label="Their time"
          tip={`${ZONE_FROM_WORDS[match.zone.from]}. Nothing goes out by itself from 10:00 PM to 8:00 AM there.`}
          value={clockThere(match.zone.zone)}
          options={[...(match.zone.from === "picked" ? [{ value: WORKED_OUT, label: "Let Date work it out" }] : []), ...zones.map((zone) => ({ value: zone, label: zoneCity(zone) }))]}
          selected={match.zone.zone}
          onPick={(zone) => void dating.act("zone", () => saveLeadZone(match.id, zone === WORKED_OUT ? "" : zone))}
        />
      ) : null}
      {match && (howItWent || match.dateAcceptedAt) ? (
        <PropertyButton
          icon={<CalendarHeartIcon />}
          label="The date"
          value={match.dateOutcome ? DATE_OUTCOME_WORDS[match.dateOutcome] : howItWent ? "How did it go?" : match.dateAt ? dateTimeWords(match.dateAt) : "-"}
          tone={match.dateOutcome || match.dateAt ? "plain" : "empty"}
          onClick={howItWent ? asks.outcome : asks.plan}
        />
      ) : null}
    </PropertyRows>
  )
  return (
    <RecordDetails
      storageId="date-lead-details"
      tabs={[
        { key: "general", name: "General", lines: general },
        { key: "about", name: "About", lines: about },
        instagram ? { key: "instagram", name: "Instagram", ...instagram } : null,
      ]}
    />
  )
}
