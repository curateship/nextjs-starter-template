import * as React from "react"
import {
  AlignLeftIcon,
  AtSignIcon,
  CircleDotIcon,
  ClockIcon,
  EyeIcon,
  FolderIcon,
  GaugeIcon,
  GlobeIcon,
  HardDriveDownloadIcon,
  LightbulbIcon,
  LinkIcon,
  Loader2Icon,
  MessageSquareIcon,
  NotebookPenIcon,
  Repeat2Icon,
  ScrollTextIcon,
  SparklesIcon,
  ThumbsUpIcon,
  TimerIcon,
  TrendingUpIcon,
  TypeIcon,
  UsersIcon,
} from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { PROPERTY_LINK, PropertyDate, PropertyFact, PropertyLong, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, type StatusTone } from "@/components/shared/status-label"
import { Button } from "@/components/ui/button"
import { AnalysisCards } from "@/components/viral/analysis-cards"
import { CoverImage } from "@/components/viral/cover-image"
import { copyToProjectAction, draftFailure, useCarouselAction, useDraftActions, useLinkActions } from "@/components/viral/idea-actions"
import { postAction, YourPostRows } from "@/components/viral/promo-posts"
import { RecordMedia } from "@/components/viral/record-media"
import { SavingDocument } from "@/components/viral/saving-document"
import { SocialIcon } from "@/components/viral/social-icon"
import { TagsCard } from "@/components/viral/vault-tags"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { loadVaultWritingPrices, saveEditedScriptFn, updateVaultItemFn, writeOwnIdeaScriptFn, type VaultItem } from "@/lib/api/viral/viral-vault"
import { vaultIdeaWords } from "@/lib/content-app/carousel-words"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatCount, formatDuration } from "@/lib/viral/creators"
import { downloadToComputer } from "@/lib/viral/download"
import { isTextSocial } from "@/lib/viral/socials"
import { figureName } from "@/lib/viral/text-posts"
import { VAULT_STATUSES, vaultSourceLabel, vaultStatusLabels, type VaultStatus } from "@/lib/viral/vault"
import { outlierBadge } from "@/lib/viral/viral"
import { writerPriceWords } from "@/lib/viral/writers"

/** How an idea's status looks, in its row and its dot. */
export const VAULT_TONES: Record<VaultStatus, StatusTone> = { idea: "quiet", scripted: "coming", sent: "coming", posted: "live" }

const FIGURE_ICONS = { views: EyeIcon, likes: ThumbsUpIcon, replies: MessageSquareIcon, reposts: Repeat2Icon }

/**
 * One idea in the vault (`workspace/docs/vault.md`): the kept copy of the
 * video, its Details with its numbers when it was saved as a tab, tags and
 * notes, and the analysis that was picked.
 *
 * The copy is the vault's own, so it still plays after the creator deletes the
 * original. Status, tags and notes each save as they change. An idea with no
 * video, a saved post or one you typed, has no player. A post adds a Post tab
 * to Details, with its words and link, and its numbers in its network's own words. Your
 * own idea's script comes from Write a script.
 */
export function VaultItemPanel({
  item,
  tags,
  actions,
  onChanged,
}: {
  item: VaultItem
  /** Every tag this person has used, offered as they type. */
  tags: string[]
  /** What the list does to an idea too: Delete. */
  actions: RecordAction[]
  onChanged: (item: VaultItem) => void
}) {
  const platform = vaultSourceLabel(item)
  const draft = useDraftActions({ item, projectId: item.projectId, onChanged })
  // The idea as a carousel in its project (Tyler, 27 Nov 2026: "Vault idea → Make a carousel").
  const carousel = useCarouselAction({ projectId: item.projectId, words: vaultIdeaWords(item) })

  const links = useLinkActions(item.sourceUrl, platform)

  /** False when the save was refused, which is said. */
  async function saves(job: () => Promise<VaultItem>) {
    try {
      onChanged(await job())
      return true
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
      return false
    }
  }
  const update = (change: { notes?: string; status?: VaultStatus; tags?: string[] }) => saves(() => updateVaultItemFn(item.id, change))

  const postFigures =
    item.kind === "post" && isTextSocial(item.platform)
      ? (["views", "likes", "replies", "reposts"] as const).flatMap((figure) => {
          const label = figureName(item.platform as "x" | "reddit" | "linkedin", figure)
          const value = figure === "replies" ? item.stats.comments : figure === "reposts" ? (item.stats.reposts ?? null) : item.stats[figure]
          return label ? [{ figure, label, value }] : []
        })
      : []
  const notIn = item.kind === "video" && !item.playbackUrl
  const failure = draftFailure(item)
  const figure = (label: string, icon: React.ReactNode, value: string) => (
    // An empty figure says None, as every other card's does (Polish/15 Part 16).
    <PropertyFact icon={icon} label={label} value={value || "None"} tone={value && value !== "None" ? "plain" : "empty"} />
  )

  return (
    <RecordFrame
      avatar={item.platform ? <SocialIcon social={item.platform} /> : <LightbulbIcon />}
      title={item.title}
      status={{ label: vaultStatusLabels[item.status], dot: STATUS_DOT[VAULT_TONES[item.status]] }}
      hideLabel="Hide the idea"
      body={
        <>
          {failure ? <RecordNotice>{failure}</RecordNotice> : null}
          {notIn ? <RecordNotice>The kept copy isn't in yet, so it plays on {platform} for now.</RecordNotice> : null}
          {item.kind !== "video" ? null : (
            <RecordMedia>
              {item.playbackUrl ? (
                <video src={item.playbackUrl} controls playsInline preload="metadata" className="aspect-[9/16] max-h-[60vh] w-full bg-black object-contain" />
              ) : (
                <CoverImage src={item.thumbnailUrl} className="mx-auto max-h-[40vh] object-contain" fallback={null} />
              )}
            </RecordMedia>
          )}
          <RecordDetails
            storageId="viral-vault-details"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyMenuRow
                      icon={<CircleDotIcon />}
                      label="Status"
                      value={vaultStatusLabels[item.status]}
                      selected={item.status}
                      options={VAULT_STATUSES.map((status) => ({ value: status, label: vaultStatusLabels[status] }))}
                      onPick={(value) => void update({ status: value as VaultStatus })}
                    />
                    <PropertyFact icon={<FolderIcon />} label="Project" value={item.projectName} />
                    <PropertyFact icon={<GlobeIcon />} label="From" value={platform} />
                    {item.kind === "own" ? null : figure("By", <AtSignIcon />, item.channelName)}
                    <PropertyFact icon={<ClockIcon />} label="Saved" value={<PropertyDate value={item.createdAt} />} />
                  </PropertyRows>
                ),
              },
              {
                key: "numbers",
                name: "Numbers",
                lines: (
                  <PropertyRows>
                    {item.kind === "own" ? <DetailNote>Your posts of this idea show here once they go out.</DetailNote> : null}
                    {item.kind === "video" ? (
                      <>
                        {figure("Views", <EyeIcon />, formatCount(item.stats.views))}
                        {figure("Likes", <ThumbsUpIcon />, formatCount(item.stats.likes))}
                        {figure("Comments", <MessageSquareIcon />, formatCount(item.stats.comments))}
                        {figure("Outlier", <TrendingUpIcon />, outlierBadge({ times: item.stats.outlier, typicalViews: null }) ?? "")}
                        {figure("Score", <GaugeIcon />, item.stats.score === null ? "" : String(item.stats.score))}
                        {figure("Length", <TimerIcon />, formatDuration(item.stats.durationSeconds))}
                      </>
                    ) : item.kind === "post" ? (
                      <>
                        {/* In the post's own words: Reddit's upvotes and comments, LinkedIn's reactions. */}
                        {postFigures.map((one) => {
                          const Icon = FIGURE_ICONS[one.figure]
                          return <React.Fragment key={one.figure}>{figure(one.label, <Icon />, formatCount(one.value))}</React.Fragment>
                        })}
                        {figure("Followers", <UsersIcon />, formatCount(item.stats.subscribers))}
                      </>
                    ) : null}
                    {/* Your own posts of it, as Promote reported them (features task part 21). */}
                    <YourPostRows itemId={item.id} refreshKey={item.status} />
                  </PropertyRows>
                ),
              },
              // A saved post's own words and link, in its network's words.
              item.post
                ? {
                    key: "post",
                    name: "Post",
                    lines: (
                      <PropertyRows>
                        {item.post.community ? <PropertyFact icon={<UsersIcon />} label="Subreddit" value={`r/${item.post.community}`} /> : null}
                        {item.post.title ? <PropertyLong icon={<TypeIcon />} label="Title">{item.post.title}</PropertyLong> : null}
                        <PropertyLong icon={<AlignLeftIcon />} label="Words">
                          {item.post.text || "This post has no words, only an image or a video."}
                        </PropertyLong>
                        {item.post.link ? (
                          <PropertyFact
                            icon={<LinkIcon />}
                            label="Link"
                            tip={item.post.link}
                            value={
                              <a href={item.post.link} target="_blank" rel="noreferrer" className={PROPERTY_LINK}>
                                {item.post.link}
                              </a>
                            }
                          />
                        ) : null}
                      </PropertyRows>
                    ),
                  }
                : null,
            ]}
          />

          <TagsCard id={`vault-tags-${item.id}`} storageId="viral-vault-tags" value={item.tags} known={tags} onSave={(next) => update({ tags: next })} />

          {/* Every idea's notes are written in the shell's editor, as a project's notes are (Tyler, 13 Dec 2026:
              "The note block should be the tiptap editor"). */}
          <PanelCard icon={<NotebookPenIcon />} storageId="viral-vault-idea" title="Notes">
            <div className="rounded-md border bg-background">
              <SavingDocument
                key={item.id}
                value={item.notes}
                placeholder={item.kind === "own" ? "What it's about, how you'd film it" : "What to keep, what to change, how you'd film it"}
                onSave={(notes) => update({ notes })}
              />
            </div>
          </PanelCard>

          {item.analysis ? (
            <AnalysisCards
              pieces={item.analysis}
              topic={item.analysisTopic ?? ""}
              sourceTitle={item.title}
              scriptEdit={{ edited: item.editedScript, onSave: (words) => saves(() => saveEditedScriptFn(item.id, words)) }}
            />
          ) : item.kind === "own" ? (
            <WriteScriptCard item={item} onChanged={onChanged} />
          ) : (
            // A card like the rest of the panel (Tyler, 1 Dec 2026: "Make sure everything else needs to be in cards too").
            <PanelCard icon={<SparklesIcon />} storageId="viral-vault-no-analysis" title="Analysis">
              <p className="text-sm text-muted-foreground">Saved before any analysis. Open it in its project and click Analyse with AI, then save it again.</p>
            </PanelCard>
          )}
        </>
      }
      footer={
        <RecordFooter
          kind="content-idea"
          defaults={["open-draft", "draft", "post", "carousel"]}
          label="More for this idea"
          actions={[
            ...draft,
            postAction(item.id),
            carousel,
            ...links,
            // Shown only while a copy is kept (Tyler, 6 Nov 2026: "Both ⋮ menus").
            ...(item.hasFile
              ? [{ tick: "download", label: "Download to computer", short: "Download", icon: HardDriveDownloadIcon, act: () => downloadToComputer("idea", item.id) }]
              : []),
            copyToProjectAction({ kind: "idea", itemId: item.id, title: item.title }, item.projectId),
            ...actions,
          ]}
        />
      }
    />
  )
}

/**
 * Write a script on your own idea (Tyler, 6 Nov 2026: "Script on a button").
 * The price and the writer show before it runs. The server refuses a sample
 * project and a project with no topic before the AI is asked.
 */
function WriteScriptCard({ item, onChanged }: { item: VaultItem; onChanged: (item: VaultItem) => void }) {
  const price = useLoad(loadVaultWritingPrices, getViralErrorMessage).data?.ownScript
  const [busy, setBusy] = React.useState(false)

  async function write() {
    setBusy(true)
    try {
      onChanged(await writeOwnIdeaScriptFn(item.id))
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <PanelCard icon={<ScrollTextIcon />} storageId="viral-vault-own-script" title="Script">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 text-sm">
        <p className="text-muted-foreground">
          No script yet. The AI writes one for the project's topic from the title and your notes
          {price ? `, for ${writerPriceWords(price)}.` : "."}
        </p>
        <div>
          <Button type="button" disabled={busy} onClick={() => void write()}>
            {busy ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
            Write a script
          </Button>
        </div>
      </div>
    </PanelCard>
  )
}
