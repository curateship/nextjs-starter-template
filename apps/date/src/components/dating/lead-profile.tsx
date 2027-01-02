import * as React from "react"
import {
  BadgeCheckIcon,
  BriefcaseIcon,
  CalendarHeartIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CameraIcon,
  GraduationCapIcon,
  HeartIcon,
  HouseIcon,
  MapPinIcon,
  MessageCircleHeartIcon,
  MessageSquareTextIcon,
  MusicIcon,
  ScanSearchIcon,
  TextIcon,
  Undo2Icon,
  UsersIcon,
} from "lucide-react"

import { ActionQuestion } from "@/components/shared/action-question"
import { PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordTabs } from "@/components/shared/record-tabs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { deletePhotoFromChat } from "@/lib/api/dating/chats"
import { answerSame, type MatchDetail, type ProfileDetail } from "@/lib/api/dating/dashboard"
import { datingErrorMessage } from "@/lib/dating/errors"
import type { LeadListItem } from "@/lib/dating/leads"
import { appName, isLike } from "@/lib/dating/options"
import { formatRecentDay } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

import { LeadCard } from "./chat-notice"
import { DateCard } from "./date-card"
import type { LeadActionTools } from "./lead-actions"
import { LeadDetails } from "./lead-details"
import type { ChatAsks } from "./lead-questions"
import { FactTags, JokeTags, type DeletedTags } from "./lead-tags"
import { PhotoGrid } from "./photo-grid"
import { DatingPicture } from "./picture"
import { useDating } from "./use-dating"
import { whenSaid } from "./words"

/** Why a chat has no card, and whether one is on its way: the phone reads a match's profile from the chat by itself (part 15 of "features/10"). */
function noCardWords(name: string, match: MatchDetail | null): string {
  // A lead added by hand has no dating app, so there is no card to read.
  if (match && !match.chats.some((chat) => chat.id === null)) return `You added ${name} by hand, so there is no card and no score. What you wrote about them is under Note, on the Chat tab.`
  const comes = match && !match.sample && !match.unmatchedAt && !match.endedAt && !match.movedToTextAt && !match.flagged && match.dateOutcome !== "no_spark"
  return comes
    ? `Date has not read ${name}'s card yet. The phone reads it from the chat by itself, and until then there is only the chat, on the Chat tab.`
    : `Date did not read ${name}'s card, so there is only the chat, on the Chat tab.`
}

/** The photos they sent in the chat, with the message each came in. */
function photosFromChat(match: MatchDetail) {
  return match.messages.flatMap((message) => (message.direction === "in" && message.photoId ? [{ messageId: message.id, id: message.photoId }] : []))
}

/**
 * The Profile tab: the date when there is one, their photos, then two blocks
 * (Tyler, 1 Jan 2027: "Consolidate them into as one blocks with 3 tabs that
 * make sense"). Details holds what the card says, with About and their
 * Instagram pictures as its tabs. From your chat holds what they told you, the
 * jokes you share and the photos they sent. A tab with nothing in it isn't
 * drawn.
 */
export function LeadProfile({
  lead,
  profile,
  match,
  tools,
  asks,
  facts,
  jokes,
}: {
  lead: LeadListItem
  profile: ProfileDetail | null
  match: MatchDetail | null
  tools: LeadActionTools
  asks: ChatAsks
  facts: DeletedTags
  jokes: DeletedTags
}) {
  const { openPicture } = useDating()
  const photos = profile?.photoIds.length ? profile.photoIds : match?.profile?.photoIds.length ? match.profile.photoIds : match?.photoId ? [match.photoId] : []
  const instagram = profile?.instagramPhotoIds ?? []
  const sent = match ? photosFromChat(match) : []
  // A joke goes back to its own chat, and a person on two apps has jokes in each.
  const jokesGone = match ? jokes.deleted.filter((joke) => joke.matchId === match.id) : []
  return (
    <>
      {match ? <DateCard match={match} asks={asks} /> : null}
      {photos.length ? (
        // Not a card, so it brings its own space: the cards sit flush.
        <div className="py-3.75">
          <Photos name={lead.name} ids={photos} />
        </div>
      ) : null}
      {profile?.before ? <LeadCard words={beforeWords(profile, profile.before)} /> : null}
      {profile ? <SeenElsewhere name={lead.name} profile={profile} joined={lead.halves.length > 0} /> : null}
      <LeadDetails
        lead={lead}
        profile={profile}
        match={match}
        tools={tools}
        asks={asks}
        about={profile ? <About profile={profile} photosGone={!photos.length} /> : null}
        instagram={instagram.length ? { count: instagram.length, lines: <PhotoGrid title={`${lead.name}'s Instagram pictures`} ids={instagram} shape="square" onOpen={openPicture} /> } : null}
      />
      {profile ? null : <LeadCard words={noCardWords(lead.name, match)} />}
      {match ? (
        <RecordTabs
          storageId="date-lead-facts"
          icon={<MessageSquareTextIcon />}
          title="From your chat"
          tabs={[
            { key: "facts", name: "Told you", lines: <FactTags key={`facts:${match.id}`} match={match} {...facts} /> },
            match.jokes.length || jokesGone.length ? { key: "jokes", name: "Jokes", lines: <JokeTags key={`jokes:${match.id}`} match={match} deleted={jokesGone} setDeleted={jokes.setDeleted} /> } : null,
            sent.length ? { key: "photos", name: "Photos", count: sent.length, lines: <ChatPhotos match={match} photos={sent} asks={asks} /> } : null,
          ]}
        />
      ) : null}
    </>
  )
}

/** Their photos one at a time. It stops at both ends, where that side's button is gone (part 25 of "Polish/01"). */
function Photos({ name, ids }: { name: string; ids: string[] }) {
  const { openPicture } = useDating()
  const [index, setIndex] = React.useState(0)
  const count = ids.length
  const at = Math.min(index, count - 1)
  const turn = (to: number, side: string, label: string, icon: React.ReactNode) =>
    to < 0 || to >= count ? null : (
      <Button type="button" variant="outline" size="icon-sm" className={cn("absolute top-1/2 -translate-y-1/2 bg-background/80", side)} aria-label={label} onClick={() => setIndex(to)}>
        {icon}
      </Button>
    )
  return (
    <div className="relative">
      <button
        type="button"
        className={cn("block w-full cursor-pointer overflow-hidden rounded-lg", focusRing)}
        onClick={() => openPicture({ id: ids[at], title: `${name}'s photos`, set: ids })}
        aria-label={`Open ${name}'s photo ${at + 1} of ${count} full size`}
      >
        <DatingPicture pictureId={ids[at]} alt={`${name}, photo ${at + 1}`} className="aspect-[3/4] w-full" />
      </button>
      {turn(at - 1, "left-2", "Previous photo", <ChevronLeftIcon />)}
      {turn(at + 1, "right-2", "Next photo", <ChevronRightIcon />)}
      {count > 1 ? (
        <span className="absolute right-2 bottom-2 rounded-md bg-background/80 px-1.5 text-xs tabular-nums">
          {at + 1} of {count}
        </span>
      ) : null}
    </div>
  )
}

/** What the app showed on their card, as the About tab of Details: the bio first, their own prompts, then where the card came from. */
function About({ profile, photosGone }: { profile: ProfileDetail; photosGone: boolean }) {
  const { handles } = profile
  const facts: Array<{ icon: React.ReactNode; label: string; value: string }> = [
    { icon: <MapPinIcon />, label: "Distance", value: profile.distance },
    { icon: <BriefcaseIcon />, label: "Job", value: profile.job },
    { icon: <GraduationCapIcon />, label: "School", value: profile.school },
    { icon: <HouseIcon />, label: "Lives in", value: profile.livesIn },
    { icon: <CameraIcon />, label: "Instagram", value: handles.instagram ?? "" },
    { icon: <MusicIcon />, label: "Anthem", value: handles.anthem ?? "" },
    { icon: <MusicIcon />, label: "Top artists", value: handles.spotifyArtists?.join(", ") ?? "" },
    ...profile.sections.filter((section) => section.heading !== "About me").map((section) => ({ icon: <TextIcon />, label: section.heading, value: section.items.join(", ") })),
    ...howTheyCame(profile),
  ].filter((fact) => fact.value)
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 text-sm">
      {profile.verified ? (
        <Badge variant="secondary" className="justify-self-start">
          <BadgeCheckIcon /> Photo verified
        </Badge>
      ) : null}
      {photosGone ? <p className="text-muted-foreground">{profile.photosForgotten ? "Photos deleted after 30 days." : "No photos were kept."}</p> : null}
      {profile.bio ? <p className="leading-relaxed wrap-anywhere whitespace-pre-line">{profile.bio}</p> : <p className="text-muted-foreground">No bio.</p>}
      {facts.length ? (
        <PropertyRows>
          {facts.map(({ icon, label, value }, index) =>
            // A short answer is a line; one to be read whole wraps.
            value.length > 32 ? (
              <PropertyLong key={`${label}:${index}`} icon={icon} label={label}>
                {value}
              </PropertyLong>
            ) : (
              <PropertyFact key={`${label}:${index}`} icon={icon} label={label} value={value} />
            )
          )}
        </PropertyRows>
      ) : null}
    </div>
  )
}

/**
 * What Facebook Dating shows beside the profile (task "facebook/01"): the
 * comment they sent with their like and the one ours carried, the weekly match,
 * a card read from the chat (either app's), Second Look, mutual friends and
 * shared groups.
 */
function howTheyCame(profile: ProfileDetail) {
  const { source } = profile
  const theirs = profile.theirComment ? `First, and wrote on your ${profile.theirCommentOn || "profile"}: "${profile.theirComment}"` : "First"
  const ours = profile.likeComment ? `"${profile.likeComment}", on ${profile.likeCommentOn && profile.likeCommentOn !== "photo" ? `"${profile.likeCommentOn}"` : "a photo"}` : ""
  return [
    { icon: <HeartIcon />, label: "Liked you", value: source === "likes_you" ? theirs : "" },
    { icon: <CalendarHeartIcon />, label: "Match", value: source === "weekly" ? `${appName(profile.app)}'s weekly surprise` : "" },
    { icon: <ScanSearchIcon />, label: "Card", value: source === "chat" ? "Read from your chat, after you matched" : "" },
    { icon: <MessageCircleHeartIcon />, label: "Your like said", value: ours },
    { icon: <Undo2Icon />, label: "Second Look", value: profile.secondLookAt ? `Liked ${whenSaid(profile.secondLookAt)}, after the AI passed` : "" },
    {
      icon: <UsersIcon />,
      label: "Mutual friends",
      value: profile.mutualFriends ? `${profile.mutualFriends}${profile.mutualNames.length ? `: ${profile.mutualNames.join(", ")}` : ` ${plural(profile.mutualFriends, "friend")}`}` : "",
    },
    { icon: <UsersIcon />, label: "Shared groups", value: profile.sharedGroups.join(", ") },
  ]
}

/** "You passed them here on Dec 3. Passed again.": what came of this person on this app before (part 5 of "features/14"). */
function beforeWords({ flags, swipe }: ProfileDetail, before: NonNullable<ProfileDetail["before"]>): string {
  const day = formatRecentDay(before.at)
  if (before.outcome === "passed") return `You passed them here on ${day}.${flags.includes("passed_here") && !isLike(swipe) ? " Passed again." : ""}`
  if (before.outcome === "liked") return `You liked them here on ${day}.${flags.includes("liked_here") && swipe !== "pass" ? " Liked again." : ""}`
  return `You matched with them here on ${day}${before.outcome === "chatted" ? " and chatted" : ""}.${swipe === "none" ? " Like or Pass is yours; the AI leaves it." : ""}`
}

const SEEN_WORDS = { passed: "you passed them there", liked: "you liked them there", matched: "you matched there", chatted: "you chatted there" } as const

/**
 * Somebody who looks the same on another of the member's apps (part 15 of
 * task "features/09-one-dashboard-for-all-apps"): what happened there, and
 * Same person or Not the same person. Date never joins two people by itself
 * (Tyler, 23 Dec 2026: "One row after you confirm"). Once they are one lead
 * the question is answered and only the line stays.
 */
function SeenElsewhere({ name, profile, joined }: { name: string; profile: ProfileDetail; joined: boolean }) {
  const { busy, act } = useDating()
  const seen = profile.seenOn
  if (!seen) return null
  const yours = seen.outcome === "matched" || seen.outcome === "chatted"
  const after = yours ? (profile.swipe === "none" ? " Like or Pass is yours; the AI leaves it." : "") : seen.outcome === "passed" ? " The AI passes here too." : ""
  const answer = (same: boolean) => () => void act(same ? "same" : "not-same", () => answerSame(profile.id, same))
  return (
    <LeadCard
      answers="seen"
      words={`You met ${name} on ${appName(seen.app)}: ${SEEN_WORDS[seen.outcome]}.${after}`}
      actions={
        joined
          ? []
          : [
              { label: "Same person", busy: busy === "same", onClick: answer(true) },
              { label: "Not the same person", busy: busy === "not-same", onClick: answer(false) },
            ]
      }
    />
  )
}

/** The photos they sent in the chat (part 60 of "features/12"), each opened full size by a click and deleted for good by its ×. */
function ChatPhotos({ match, photos, asks }: { match: MatchDetail; photos: ReturnType<typeof photosFromChat>; asks: ChatAsks }) {
  const { act, openPicture } = useDating()
  const remove = (index: number) =>
    asks.start({
      tick: "delete-photo",
      label: "Delete photo",
      icon: CameraIcon,
      destructive: true,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title="Delete this photo?"
          description="Date deletes its copy for good, and the AI no longer sees it. The chat on the phone keeps it."
          confirmLabel="Delete photo"
          destructive
          describeError={datingErrorMessage}
          work={() => act("delete-photo", () => deletePhotoFromChat(match.id, photos[index].messageId))}
        />
      ),
    })
  return <PhotoGrid title={`Photos ${match.theirName} sent`} ids={photos.map((photo) => photo.id)} shape="square" onOpen={openPicture} onDelete={remove} />
}
