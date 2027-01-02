import type * as React from "react"
import { CalendarIcon, CircleDotIcon, CircleHelpIcon, ClockIcon, MessageSquareTextIcon, ReplyIcon, TriangleAlertIcon, VoteIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordTabs } from "@/components/shared/record-tabs"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import type { Figure } from "@/components/social/commenting/commenting-types"
import { figureWords } from "@/components/social/commenting/posts-list"
import { DRAFT_PANEL_FIELDS } from "@/components/social/draft-panel-fields"
import { NetworkIcon } from "@/components/social/network-icon"
import type { OwnPost } from "@/components/social/own-posts/own-posts-types"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { Network } from "@/lib/social/networks"
import { toAnswerText } from "@/lib/social/wording"

/** How a draft's own saving stands, after its name. */
export type Saving = "saved" | "saving" | "not saved"
const SAVING_WORDS: Record<Saving, string> = { saving: "Saving", saved: "Saved", "not saved": "Not saved" }

/**
 * A post that is not up yet, on X, LinkedIn and Medium: its boxes, which save
 * themselves, then what sends it, which stays above the footer where it can
 * always be reached.
 */
export function DraftRecord({
  network,
  title,
  status,
  saving,
  failure,
  fields,
  box,
  actions,
}: {
  network: Network
  title: string
  status: OwnPost["status"]
  /** Null once it is on its way, when nothing in it can change. */
  saving: Saving | null
  /** Why it did not go out. */
  failure: React.ReactNode
  fields: React.ReactNode
  box: React.ReactNode
  actions: RecordAction[]
}) {
  return (
    <RecordFrame
      avatar={<NetworkIcon network={network} />}
      title={title}
      status={{ label: status.label, dot: STATUS_DOT[status.tone] }}
      titleEnd={
        saving ? (
          <span aria-live="polite" className="shrink-0 text-xs text-muted-foreground">
            {SAVING_WORDS[saving]}
          </span>
        ) : null
      }
      hideLabel="Hide the draft"
      bare
      body={
        <>
          {failure ? <RecordNotice>{failure}</RecordNotice> : null}
          <ScrollArea className="min-h-0 flex-1">
            <div data-side-panel-body="" className={DRAFT_PANEL_FIELDS}>
              {fields}
            </div>
          </ScrollArea>
          {box}
        </>
      }
      footer={actions.length ? <RecordFooter kind="content-own-draft" defaults={["delete-draft"]} label="More for this draft" actions={actions} /> : undefined}
    />
  )
}

/** A post that is up, on X, LinkedIn and Medium: its lines, its words, and the people who answered it. */
export function PostedRecord({
  network,
  post,
  facts,
  figures,
  checkedAt,
  notice,
  words,
  poll,
  children,
  replies,
  actions,
}: {
  network: Network
  post: OwnPost
  /** Lines only this network has. */
  facts?: React.ReactNode
  figures: Figure[]
  checkedAt: Date | string | null
  notice?: React.ReactNode
  /** What it says and what went up with it. */
  words: React.ReactNode
  /** A poll that went up with it: the second tab of The post. */
  poll?: Poll | null
  /** Cards only some posts have, such as an article's chart. */
  children?: React.ReactNode
  /** What people wrote under it, each with a box. Null until a check has read them. */
  replies: { title: string; rows: React.ReactNode[] | null; none: string } | null
  actions: RecordAction[]
}) {
  return (
    <RecordFrame
      avatar={<NetworkIcon network={network} />}
      title={post.title}
      status={{ label: post.status.label, dot: STATUS_DOT[post.status.tone] }}
      hideLabel="Hide the post"
      body={
        <>
          {post.status.label === "Gone" ? <RecordNotice>It was not there when Content last looked.</RecordNotice> : null}
          {notice}
          <RecordDetails storageId="content-own-post-details">
            <PropertyRows>
              <PropertyFact icon={<post.kind.icon />} label="What" value={post.kind.label} />
              <PropertyFact icon={<NetworkIcon network={network} />} label="Account" value={post.account ?? "Account gone"} tone={post.account ? "plain" : "empty"} />
              <PropertyFact icon={<CalendarIcon />} label="Posted" value={post.at ? <PropertyDate value={post.at} time /> : "Unknown"} tone={post.at ? "plain" : "empty"} />
              {facts}
              {figures.map((figure, index) => {
                const value = post.figures[index]
                return <PropertyFact key={figure.label} icon={<figure.icon />} label={figure.label} value={figureWords(value)} tone={value === null || value === undefined ? "empty" : "plain"} />
              })}
              <PropertyFact icon={<ClockIcon />} label="Last check" value={checkedAt ? <PropertyDate value={checkedAt} time /> : "Never"} tone={checkedAt ? "plain" : "empty"} tip="Its numbers are read once a day." />
            </PropertyRows>
          </RecordDetails>
          {/* The words and the poll are one block, a tab each. A post without a poll has no row of tabs. */}
          <RecordTabs
            icon={<MessageSquareTextIcon />}
            storageId="content-own-post-words"
            title="The post"
            tabs={[
              { key: "words", name: "Words", lines: <div className="grid gap-3">{words}</div> },
              poll ? { key: "poll", name: "Poll", lines: <PollLines {...poll} /> } : null,
            ]}
          />
          {children}
          {replies ? (
            <PanelCard icon={<ReplyIcon />} storageId="content-own-post-replies" title={replies.title} meta={toAnswerText(post.toAnswer) ?? undefined}>
              {replies.rows === null ? (
                <p className="text-sm text-muted-foreground">Not read yet. Click Check again to read them.</p>
              ) : replies.rows.length ? (
                <div className="grid gap-3">{replies.rows}</div>
              ) : (
                <p className="text-sm text-muted-foreground">{replies.none}</p>
              )}
            </PanelCard>
          ) : null}
        </>
      }
      footer={actions.length ? <RecordFooter kind="content-own-post" defaults={["check", "open"]} label="More for this post" actions={actions} /> : undefined}
    />
  )
}

type Poll = { question?: string; choices: string[]; votes: number[] | null }

/** A poll's answers and what each got, then how many voted. */
function PollLines({ question, choices, votes }: Poll) {
  const total = votes?.reduce((sum, each) => sum + each, 0) ?? 0
  return (
    <PropertyRows>
      {question ? <PropertyLong icon={<CircleHelpIcon />} label="Question">{question}</PropertyLong> : null}
      {choices.map((choice, index) => (
        <PropertyFact key={index} icon={<CircleDotIcon />} label={choice} value={votes ? (votes[index] ?? 0).toLocaleString("en-US") : "Not read yet"} tone={votes ? "plain" : "empty"} />
      ))}
      <PropertyFact icon={<VoteIcon />} label="Votes" value={votes ? total.toLocaleString("en-US") : "Not read yet"} tone={votes ? "plain" : "empty"} />
    </PropertyRows>
  )
}

/** Why a card is orange: one line with the sign. */
export function WarningLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
      <TriangleAlertIcon className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}
