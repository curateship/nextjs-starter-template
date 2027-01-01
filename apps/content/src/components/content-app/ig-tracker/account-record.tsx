import * as React from "react"
import {
  BookmarkIcon,
  ClockIcon,
  ExternalLinkIcon,
  FolderIcon,
  GaugeIcon,
  HistoryIcon,
  ImagesIcon,
  LinkIcon,
  RefreshCwIcon,
  SparklesIcon,
  TagIcon,
  TextIcon,
  UserRoundPlusIcon,
  UsersIcon,
} from "lucide-react"

import { AddressText, addressHref } from "@/components/content-app/address-text"
import { TallyNotesCard } from "@/components/content-app/channel-tracker/tally-notes"
import { ChannelAvatar, Fact, RatingBadge } from "@/components/content-app/channel-tracker/tally-parts"
import { accountTabs, FormatsCard } from "@/components/content-app/ig-tracker/ig-tally-panes"
import { ProjectChoice } from "@/components/content-app/record-picture"
import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PropertyDate, PropertyLong, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordTabs } from "@/components/shared/record-tabs"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { InlineError } from "@/components/ui/inline-error"
import { fileIgTally, findIgFormatsFn, getIgTrackerErrorMessage, saveIgTallyNotes, setIgDailyCheckFn } from "@/lib/api/content-app/ig-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import { engagementPer100, notReadLine, outlierTimes, profileUrl, TRACKER_WORDS, type IgPost, type IgRating, type IgTallyView } from "@/lib/content-app/ig-tracker/ig-tally"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatCount } from "@/lib/viral/creators"

/** The project line's "no project" choice. */
const NO_PROJECT_PICK = "none"

function accountStatus(tally: IgTallyView) {
  if (tally.isSample) return { label: "Sample, its numbers are made up", dot: STATUS_DOT.quiet }
  if (tally.reading) return { label: "Reading the account now", dot: STATUS_DOT.waiting }
  if (tally.readError) return { label: "The last read failed", dot: STATUS_DOT.wrong }
  if (!tally.saved) return { label: "Not saved yet", dot: STATUS_DOT.waiting }
  return { label: tally.dailyCheck ? "Checked every day" : "Read again every week", dot: STATUS_DOT.live }
}

/**
 * A tracked account on the right: its notes, its Details with its figures as
 * tabs, then the formats it repeats. Its name alone during the first read. The saved list, an
 * open tally and Compare all show this one, as YT Channel Tracker's do
 * (`channel-record.tsx`), and its project and Daily check change here.
 */
export function AccountRecord({
  tally,
  posts = tally.posts,
  rating,
  projects,
  actions,
  onTally,
  onSaved,
  onOpenPost,
}: {
  tally: IgTallyView
  /** The posts in the time window, in an open tally. */
  posts?: IgPost[]
  /** Against the other accounts on the list, where the list is known. */
  rating?: IgRating
  projects: ProjectRow[]
  /** Open tally first, where there is one. Find formats and Open on Instagram are this record's own. */
  actions: RecordAction[]
  /** The tally as it now is. A refused save hands back the old one. */
  onTally: (next: IgTallyView) => void
  /** A change was saved, for a list that shows it too. */
  onSaved?: () => unknown
  onOpenPost: (code: string) => void
}) {
  const [find, finding] = useAsyncAction(getIgTrackerErrorMessage)
  const outliers = React.useMemo(() => outlierTimes(tally.posts), [tally.posts])
  const words = TRACKER_WORDS[tally.network]
  const last = tally.runs[tally.runs.length - 1]
  const waiting = tally.reading && !tally.runs.length
  const unread = notReadLine(tally)
  const project = projects.find((each) => each.id === tally.projectId) ?? null

  const save = (patch: Partial<IgTallyView>, job: () => Promise<unknown>) => {
    onTally({ ...tally, ...patch })
    job().then(
      () => onSaved?.(),
      (error: unknown) => {
        onTally(tally)
        showErrorToast(getIgTrackerErrorMessage(error))
      }
    )
  }
  const findFormats = () => {
    if (tally.isSample) return showErrorToast("This is a sample, so its posts are made up. Tally a real account to find its formats.")
    void find(async () => onTally({ ...tally, formats: await findIgFormatsFn(tally.id) }))
  }
  const first = actions.filter((action) => action.tick === "open")
  const rest = actions.filter((action) => action.tick !== "open")
  const footer: RecordAction[] = [
    ...first,
    ...(tally.isSample
      ? []
      : [
          {
            tick: "open-on",
            label: `Open on ${words.app}`,
            short: words.app,
            icon: ExternalLinkIcon,
            act: () => void window.open(profileUrl(tally.handle, tally.network), "_blank", "noopener,noreferrer"),
          },
        ]),
    ...(waiting ? [] : [{ tick: "formats", label: "Find formats", icon: SparklesIcon, busy: finding, act: findFormats }]),
    ...rest,
  ]

  const read = accountTabs({ tally, posts, outliers, onOpenPost })

  return (
    <RecordFrame
      avatar={<ChannelAvatar url={tally.avatarUrl} className="size-6" />}
      title={tally.name}
      line={tally.isSample ? null : `@${tally.handle}`}
      status={accountStatus(tally)}
      hideLabel="Hide the account"
      body={
        waiting ? (
          <p className="p-4 text-sm text-muted-foreground">{unread}</p>
        ) : (
          <>
            <TallyNotesCard id={tally.id} notes={tally.notes} save={saveIgTallyNotes} />
            <RecordDetails
              storageId="ig-tally-account"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  lines: (
                    <>
                      <PropertyRows>
                        <Fact icon={<UsersIcon />} label="Followers" value={formatCount(tally.followers)} />
                        <Fact icon={<UserRoundPlusIcon />} label="Following" value={formatCount(tally.following)} />
                        <Fact icon={<ImagesIcon />} label={`Posts on ${words.app}`} value={tally.mediaCount?.toLocaleString("en-US")} />
                        <Fact icon={<ImagesIcon />} label="Posts counted" value={tally.posts.length.toLocaleString("en-US")} />
                        {rating ? (
                          <Fact
                            icon={<GaugeIcon />}
                            label="Rating"
                            value={<RatingBadge rating={rating} />}
                            tip={`${engagementPer100(rating.engagement, { followers: true, network: tally.network })}. The account on the list with the most likes and comments for every 100 ${tally.network === "tiktok" ? "views" : "followers"} is a 10, and half as much is a 5.`}
                          />
                        ) : null}
                        {tally.category ? <Fact icon={<TagIcon />} label="Category" value={tally.category} /> : null}
                        {tally.link ? (
                          <Fact
                            icon={<LinkIcon />}
                            label="Link in bio"
                            value={
                              <a href={addressHref(tally.link)} target="_blank" rel="noreferrer noopener" className="underline-offset-2 hover:underline">
                                <AddressText text={tally.link} />
                              </a>
                            }
                          />
                        ) : null}
                        <Fact icon={<ClockIcon />} label="Last run" value={last ? <PropertyDate value={last.ranAt} time /> : tally.reading ? "Reading now" : "Waiting to be read"} />
                        <Fact icon={<HistoryIcon />} label="Runs" value={tally.runs.length.toLocaleString("en-US")} />
                        <PropertyMenuRow
                          icon={<FolderIcon />}
                          label="Project"
                          value={project?.name ?? "None"}
                          tone={project ? "plain" : "empty"}
                          options={[{ value: NO_PROJECT_PICK, label: "No project" }, ...projects.map((each) => ({ value: each.id, label: <ProjectChoice projectId={each.id} name={each.name} /> }))]}
                          selected={project?.id ?? NO_PROJECT_PICK}
                          onPick={(next) => {
                            const projectId = next === NO_PROJECT_PICK ? null : next
                            save({ projectId, projectName: projects.find((each) => each.id === projectId)?.name ?? null }, () => fileIgTally(tally.id, projectId))
                          }}
                        />
                        {tally.isSample ? null : (
                          <PropertyMenuRow
                            icon={<RefreshCwIcon />}
                            label="Daily check"
                            value={tally.dailyCheck ? "On" : "Off"}
                            tip={
                              tally.network === "tiktok"
                                ? "Reads the newest 12 videos every day, in place of every week."
                                : "Reads the profile and the newest 12 posts every day, in place of every week: 12 of the tracker's posts a day."
                            }
                            options={[
                              { value: "on", label: "On, read it every day" },
                              { value: "off", label: "Off, read it every week" },
                            ]}
                            selected={tally.dailyCheck ? "on" : "off"}
                            onPick={(next) => save({ dailyCheck: next === "on" }, () => setIgDailyCheckFn(tally.id, next === "on"))}
                          />
                        )}
                        {tally.saved ? null : <Fact icon={<BookmarkIcon />} label="Saved" value="Not yet" />}
                        {tally.bio ? (
                          <PropertyLong icon={<TextIcon />} label="Bio">
                            {tally.bio}
                          </PropertyLong>
                        ) : null}
                      </PropertyRows>
                      {unread ? <DetailNote>{unread}</DetailNote> : null}
                      {tally.network === "tiktok" && tally.followers === null && !tally.isSample ? (
                        <DetailNote>TikTok shows its followers only in its app, so they are read when a read goes to one of your TikTok accounts on a phone.</DetailNote>
                      ) : null}
                      {tally.readError && tally.runs.length ? <InlineError>{tally.readError}</InlineError> : null}
                    </>
                  ),
                },
                read && read.numbers,
                read && read.growth,
              ]}
            />
            {read ? <RecordTabs icon={<ImagesIcon />} storageId="ig-tally-posts" title="Posts" tabs={[read.posting, read.top]} /> : null}
            {unread ? null : <FormatsCard tally={tally} onFormats={(formats) => onTally({ ...tally, formats })} onOpenPost={onOpenPost} />}
          </>
        )
      }
      footer={<RecordFooter kind="content-tracked-account" defaults={["open", "open-on"]} label="More for this account" actions={footer} />}
    />
  )
}
