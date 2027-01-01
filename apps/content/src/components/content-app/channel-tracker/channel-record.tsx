import * as React from "react"
import {
  BookmarkIcon,
  ClockIcon,
  DollarSignIcon,
  ExternalLinkIcon,
  FilmIcon,
  FolderIcon,
  HistoryIcon,
  KeyRoundIcon,
  ListChecksIcon,
  PercentIcon,
  SmartphoneIcon,
  UsersIcon,
} from "lucide-react"

import { TallyNotesCard } from "@/components/content-app/channel-tracker/tally-notes"
import { channelTabs, notReadLine } from "@/components/content-app/channel-tracker/tally-panes"
import { ChannelAvatar, Fact } from "@/components/content-app/channel-tracker/tally-parts"
import { ProjectChoice } from "@/components/content-app/record-picture"
import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PropertyDate, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { InlineError } from "@/components/ui/inline-error"
import { fileTally, getTrackerErrorMessage, saveTallyMoney, saveTallyNotes, type TallyView } from "@/lib/api/content-app/channel-tracker"
import type { ProjectRow } from "@/lib/api/social/projects"
import {
  MONETIZED_WORDS,
  moneyByVideo,
  monetizedGuess,
  readCpm,
  type TallyMoneySettings,
  type TallyVideo,
} from "@/lib/content-app/channel-tracker/tally"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatCount } from "@/lib/viral/creators"

/** The project line's "no project" choice. */
const NO_PROJECT_PICK = "none"

/** A new channel's first read, before it has any videos. */
export const firstRead = (tally: Pick<TallyView, "reading" | "runs">) => tally.reading && tally.runs.length === 0

/** Open on YouTube. The sample's channel is made up, and a pasted @handle has no channel until the worker reads it. */
export const channelLink = (tally: Pick<TallyView, "isSample" | "channelId">): RecordAction[] =>
  tally.isSample || !tally.channelId
    ? []
    : [
        {
          tick: "open-on",
          label: "Open on YouTube",
          short: "YouTube",
          icon: ExternalLinkIcon,
          act: () => void window.open(`https://www.youtube.com/channel/${tally.channelId}`, "_blank", "noopener,noreferrer"),
        },
      ]

/**
 * A tracked channel on the right: its notes, then its facts and figures in one card (Tyler, 28 Dec 2026: "Combine the
 * rest of the cards (except notes) into the channel card"), since 1 Jan 2027 as the tabs General, Videos, Shorts and
 * Money, which holds the CPMs its dollars are worked out with.
 * Its name alone during the first read. The saved list, an open tally and Compare all show this one (Tyler, 28 Dec
 * 2026: "This right panel ... should be replaced by this panel"), and its project and its CPMs change here.
 */
export function ChannelRecord({
  tally,
  videos = tally.videos,
  projects,
  actions,
  onTally,
  onSaved,
}: {
  tally: TallyView
  /** The videos in the time window, in an open tally. */
  videos?: TallyVideo[]
  projects: ProjectRow[]
  actions: RecordAction[]
  /** The tally as it now is. A refused save hands back the old one. */
  onTally: (next: TallyView) => void
  /** A change was saved, for a list that shows it too. */
  onSaved?: () => unknown
}) {
  const last = tally.runs[tally.runs.length - 1]
  const moneyMap = React.useMemo(() => moneyByVideo(tally.videos, tally.money), [tally.videos, tally.money])
  const waiting = firstRead(tally)
  const unread = notReadLine(tally)
  const { money, exact } = tally
  // A project deleted since reads as none.
  const project = projects.find((each) => each.id === tally.projectId) ?? null

  const save = (next: TallyView, job: () => Promise<unknown>) => {
    onTally(next)
    job().then(
      () => onSaved?.(),
      (error: unknown) => {
        onTally(tally)
        showErrorToast(getTrackerErrorMessage(error))
      }
    )
  }
  const saveMoney = (patch: Partial<TallyMoneySettings>) => {
    const next = { ...money, ...patch }
    save({ ...tally, money: next }, () => saveTallyMoney(tally.id, next))
  }
  /** False puts the old number back. */
  const saveCpm = (key: "longCpm" | "shortsCpm") => (text: string) => {
    const cpm = readCpm(text)
    if (cpm === "bad") {
      showErrorToast("A CPM is dollars per 1,000 views, from 0 to 1,000.")
      return false
    }
    saveMoney({ [key]: cpm })
  }
  const cpmRow = (key: "longCpm" | "shortsCpm", label: string, icon: React.ReactNode) => (
    <PropertyTextRow
      icon={icon}
      label={label}
      name={`${label}, dollars per 1,000 views`}
      value={money[key] === null ? "" : String(money[key])}
      shown={money[key] === null ? undefined : `$${money[key]}`}
      before="$"
      placeholder="Empty for no money"
      inputMode="decimal"
      onCommit={saveCpm(key)}
    />
  )

  const { numbers, money: earned } = channelTabs({
    tally,
    videos,
    moneyMap,
    money,
    cpms: (
        <PropertyRows>
          {cpmRow("longCpm", "Long CPM", <FilmIcon />)}
          {cpmRow("shortsCpm", "Shorts CPM", <SmartphoneIcon />)}
          <PropertyTextRow
            icon={<PercentIcon />}
            label="Watched out of 100"
            value={String(money.watchedOutOf100)}
            tip="How much of a long video a viewer sits through. Your own 50-minute video was about 5."
            inputMode="numeric"
            onCommit={(text) => {
              const watched = Number(text)
              if (!Number.isInteger(watched) || watched < 1 || watched > 100) {
                showErrorToast("Watched out of 100 is a whole number from 1 to 100.")
                return false
              }
              saveMoney({ watchedOutOf100: watched })
            }}
          />
          <DetailNote>A CPM is dollars per 1,000 views.</DetailNote>
        </PropertyRows>
    ),
  })

  return (
    <RecordFrame
      avatar={<ChannelAvatar url={tally.avatarUrl} className="size-6" />}
      title={tally.title}
      line={tally.handle && !tally.isSample ? `@${tally.handle}` : null}
      status={
        tally.isSample
          ? { label: "Sample, its numbers are made up", dot: STATUS_DOT.quiet }
          : tally.reading
            ? { label: "Reading the channel now", dot: STATUS_DOT.waiting }
            : tally.readError
              ? { label: "The last read failed", dot: STATUS_DOT.wrong }
              : tally.saved
                ? { label: "Read again every week", dot: STATUS_DOT.live }
                : { label: "Not saved yet", dot: STATUS_DOT.waiting }
      }
      hideLabel="Hide the channel"
      body={
        waiting ? (
          <p className="p-4 text-sm text-muted-foreground">{unread}</p>
        ) : (
          <>
            {tally.notes === null ? null : <TallyNotesCard id={tally.id} notes={tally.notes} save={saveTallyNotes} />}
            <RecordDetails
              storageId="channel-tally-channel-runs"
              tabs={[
                {
                  key: "general",
                  name: "General",
                  lines: (
                    <>
                      <PropertyRows>
                        <Fact icon={<UsersIcon />} label="Subscribers" value={formatCount(tally.subscribers)} />
                        {/* Part 45: YouTube does not say, so a Join button, else YouTube's bar over the counted videos. */}
                        {last ? <Fact icon={<DollarSignIcon />} label="Monetized" value={MONETIZED_WORDS[monetizedGuess(tally, money.watchedOutOf100)]} /> : null}
                        <Fact icon={<ClockIcon />} label="Last run" value={last ? <PropertyDate value={last.ranAt} time /> : tally.reading ? "Reading now" : null} />
                        <Fact icon={<HistoryIcon />} label="Runs" value={tally.runs.length.toLocaleString("en-US")} />
                        {last ? <Fact icon={<KeyRoundIcon />} label="Read" value={last.readBy === "key" ? "With the YouTube key" : "Without a key"} /> : null}
                        {exact ? (
                          <Fact
                            icon={<ListChecksIcon />}
                            label="Exact numbers"
                            value={`${exact.stopped ? "Stopped at " : ""}${exact.done.toLocaleString("en-US")} of the newest ${exact.target.toLocaleString("en-US")}`}
                          />
                        ) : null}
                        <PropertyMenuRow
                          icon={<FolderIcon />}
                          label="Project"
                          value={project?.name ?? "None"}
                          tone={project ? "plain" : "empty"}
                          options={[{ value: NO_PROJECT_PICK, label: "No project" }, ...projects.map((each) => ({ value: each.id, label: <ProjectChoice projectId={each.id} name={each.name} /> }))]}
                          selected={project?.id ?? NO_PROJECT_PICK}
                          onPick={(next) => {
                            const projectId = next === NO_PROJECT_PICK ? null : next
                            save({ ...tally, projectId, projectName: projects.find((each) => each.id === projectId)?.name ?? null }, () => fileTally(tally.id, projectId))
                          }}
                        />
                        {tally.saved ? null : <Fact icon={<BookmarkIcon />} label="Saved" value="Not yet" />}
                      </PropertyRows>
                      {/* Why the last read without a key failed (Part 42). With no run yet, the middle says it instead. */}
                      {tally.readError && tally.runs.length ? <InlineError>{tally.readError}</InlineError> : null}
                      {unread ? <DetailNote>{unread}</DetailNote> : null}
                    </>
                  ),
                },
                numbers,
                earned,
              ]}
            />
          </>
        )
      }
      footer={actions.length ? <RecordFooter kind="content-tracked-channel" defaults={["open", "open-on"]} label="More for this channel" actions={actions} /> : undefined}
    />
  )
}
