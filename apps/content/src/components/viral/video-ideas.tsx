import * as React from "react"
import { ArchiveIcon, ChartColumnIcon, CheckIcon, NotebookPenIcon, SparklesIcon } from "lucide-react"
import { toast } from "sonner"

import { useVaultProject } from "@/components/content-app/ig-research/vault-project"
import { PriceUnread } from "@/components/content-app/price-unread"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { PanelCard } from "@/components/shared/panel-card"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AnalysisCards } from "@/components/viral/analysis-cards"
import { useCarouselAction, useDraftActions } from "@/components/viral/idea-actions"
import { SavingDocument } from "@/components/viral/saving-document"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { analyseViralVideo, loadAnalyses, loadAnalysisPrice, saveAnalysisNotesFn, type ViralAnalysis } from "@/lib/api/viral/viral-analysis"
import { loadVaultItemFn, saveToVaultFn, type VaultItem } from "@/lib/api/viral/viral-vault"
import type { SavedVideoDetail } from "@/lib/api/viral/viral-videos"
import { analysisWords } from "@/lib/content-app/carousel-words"
import { useLoad } from "@/lib/hooks/use-load"
import { showErrorToast } from "@/lib/toast/error-toast"
import { ANALYSIS_TOPIC_MAX } from "@/lib/viral/analysis"
import type { ViralVideo } from "@/lib/viral/viral"
import { writerPriceWords } from "@/lib/viral/writers"

/** While the AI watches a video, the panel asks how it is doing this often. */
const WAITING_POLL_MS = 3_000

type Analyses = { analyses: ViralAnalysis[]; pendingTopic: string | null; error: string | null }

/** What a found video gives its record: the cards under the player, and the footer's actions. */
export type VideoIdeas = {
  cards: React.ReactNode
  actions: RecordAction[]
  /** The vault idea it was saved as. Its last draft may have failed, which the record's dot says. */
  vaultItem: VaultItem | null
}

/**
 * Analyse with AI on a found video (task parts 15 to 17 and 22): the topic the
 * script is written for, the project's unless changed here for this video, and
 * what it costs; then the four pieces and a Notes box. Save to vault, Make a
 * draft and Make a carousel go with it in the footer.
 *
 * A video that has not been watched yet is downloaded and broken down first;
 * the server keeps the topic on it and writes the analysis once the breakdown
 * lands, so closing the panel loses nothing. Each topic keeps its own
 * analysis, newest first.
 */
export function VideoIdeas({
  video,
  saved,
  onSaved,
  projectId,
  projectTopic,
  onVaultChanged,
  children,
}: {
  video: ViralVideo
  saved: SavedVideoDetail | null
  onSaved: (detail: SavedVideoDetail) => void
  projectId: string
  projectTopic: string
  /** The video went into the vault, or its vault item changed. */
  onVaultChanged: () => void | Promise<void>
  /** Draws the record around them. */
  children: (ideas: VideoIdeas) => React.ReactNode
}) {
  const [topic, setTopic] = React.useState(projectTopic)
  // The project's topic changed in its ⋮ while this video is open: an untouched box follows it.
  const [topicFrom, setTopicFrom] = React.useState(projectTopic)
  if (topicFrom !== projectTopic) {
    setTopicFrom(projectTopic)
    if (topic === topicFrom) setTopic(projectTopic)
  }
  const [list, setList] = React.useState<Analyses | null>(null)
  const [pickedId, setPickedId] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState<"analyse" | "vault" | null>(null)
  const [vaultItem, setVaultItem] = React.useState<VaultItem | null>(null)
  // The notes typed under the open analysis, which Save to vault carries.
  const [notes, setNotes] = React.useState<Record<string, string>>({})
  // The same, written the moment the box is left. Pressing Save to vault leaves the box, and its
  // click runs before the notes' own save answers, so it reads these rather than the state.
  const typedNotes = React.useRef<Record<string, string>>({})

  const savedId = saved?.id ?? null
  const breakdownReady = saved?.status === "ready"

  const read = React.useCallback(async (id: string) => {
    const answer = await loadAnalyses(id)
    setList(answer)
    return answer
  }, [])

  React.useEffect(() => {
    if (!savedId) return
    let live = true
    loadAnalyses(savedId)
      .then((answer) => {
        if (live) setList(answer)
      })
      .catch((error) => {
        if (live) showErrorToast(getViralErrorMessage(error))
      })
    return () => {
      live = false
    }
  }, [savedId])

  // Waiting for the worker: ask again until the analysis lands or fails.
  const waiting = Boolean(list?.pendingTopic) && !list?.error
  React.useEffect(() => {
    if (!savedId || !waiting) return
    const timer = setInterval(() => void read(savedId).catch(() => undefined), WAITING_POLL_MS)
    return () => clearInterval(timer)
  }, [read, savedId, waiting])

  const vaultItemId = video.vaultItemId
  React.useEffect(() => {
    if (!vaultItemId) return
    let live = true
    loadVaultItemFn(vaultItemId)
      .then((item) => {
        if (live) setVaultItem(item)
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [vaultItemId])

  const analyses = list?.analyses ?? []
  const open = analyses.find((one) => one.id === pickedId) ?? analyses[0] ?? null

  async function analyse(topic: string) {
    if (busy) return
    setTopic(topic)
    setBusy("analyse")
    try {
      const answer = await analyseViralVideo({ projectId, url: video.url, topic })
      onSaved(answer.savedVideo)
      if (answer.state === "written") {
        setList((was) => ({ analyses: [answer.analysis, ...(was?.analyses ?? [])], pendingTopic: null, error: null }))
        setPickedId(answer.analysis.id)
      } else {
        await read(answer.savedVideo.id)
        toast.message("The AI is watching it first. The analysis shows here when it's written; you can keep browsing.")
      }
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  const resolveVault = useVaultProject(projectId)
  const carousel = video.kind === "carousel"

  async function saveToVault(): Promise<VaultItem | null> {
    if (busy) return null
    if (video.sample) {
      showErrorToast("A sample's videos are made up, so they can't be kept. Make your own project to try it.")
      return null
    }
    // In IG Research, the Vault of the project the research is filed under (`ig-research.md`).
    const target = await resolveVault()
    if (!target) return null
    setBusy("vault")
    try {
      const item = await saveToVaultFn({
        projectId: target,
        url: video.url,
        analysisId: open?.id ?? null,
        notes: open ? (typedNotes.current[open.id] ?? notes[open.id] ?? open.notes) : "",
      })
      setVaultItem(item)
      await onVaultChanged()
      return item
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
      return null
    } finally {
      setBusy(null)
    }
  }

  // A draft is made from a vault idea, so a video that isn't one yet is saved there first.
  const draft = useDraftActions({
    item: vaultItem,
    projectId: vaultItem?.projectId ?? projectId,
    save: saveToVault,
    onChanged: (item) => {
      setVaultItem(item)
      void onVaultChanged()
    },
  })
  const makeCarousel = useCarouselAction({
    projectId,
    words: carousel ? carouselWords(video) : open ? analysisWords(video.title ?? "", open.pieces) : "",
    label: carousel ? "Make a carousel like it" : undefined,
  })
  const actions: RecordAction[] = [
    // A carousel has no video for the AI to watch: Save to vault, and Make a carousel like it (`ig-research.md`).
    ...(carousel
      ? []
      : [
          {
            tick: "analyse",
            label: waiting || busy === "analyse" ? "Analysing…" : analyses.length ? "Analyse again" : "Analyse with AI",
            short: waiting || busy === "analyse" ? "Analysing…" : "Analyse",
            icon: SparklesIcon,
            primary: true,
            busy: waiting || busy === "analyse",
            refusal: video.sample ? "This is a made-up sample video, so there is nothing for the AI to watch. Make your own project to try it." : null,
            view: (dropdown: ActionView) => (
              <AnalyseView
                {...dropdown}
                start={topic}
                projectTopic={projectTopic}
                again={analyses.length > 0}
                loadPrice={() => loadAnalysisPrice(video.durationSeconds, breakdownReady)}
                onAnalyse={(words) => void analyse(words)}
              />
            ),
          },
        ]),
    {
      tick: "vault",
      label: vaultItem ? "In the vault, save again" : "Save to Vault",
      short: vaultItem ? "In vault" : "Save",
      icon: vaultItem ? CheckIcon : ArchiveIcon,
      busy: busy === "vault",
      act: () => void saveToVault(),
    },
    ...(carousel ? [] : draft),
    // The analysis as a carousel in this project (Tyler, 27 Nov 2026: "Found video → carousel").
    ...(carousel || open ? [makeCarousel] : []),
  ]

  const cards = (
    <>
      {/* The AI's progress, a failed run and the pick between analyses sit in a card like the rest of the panel
          (Tyler, 1 Dec 2026: "Make sure everything else needs to be in cards too"). */}
      {waiting || list?.error || (open && analyses.length > 1) ? (
        <PanelCard icon={<ChartColumnIcon />} storageId="viral-analysis-run" title="Analysis">
          {waiting ? <p role="status" className="text-sm text-muted-foreground">Writing it for {list?.pendingTopic}…</p> : null}
          {list?.error ? <ErrorRow message={list.error} onRetry={() => void analyse(topic)} /> : null}
          {open && analyses.length > 1 ? (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
              <Label htmlFor={`viral-analysis-pick-${video.key}`} className="sr-only">Analysis</Label>
              <Select value={open.id} onValueChange={setPickedId}>
                <SelectTrigger id={`viral-analysis-pick-${video.key}`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {analyses.map((one) => (
                    <SelectItem key={one.id} value={one.id}>
                      For {one.topic}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </PanelCard>
      ) : null}

      {open ? (
        <>
          <AnalysisCards pieces={open.pieces} topic={open.topic} />
          <PanelCard icon={<NotebookPenIcon />} storageId="viral-analysis-notes" title="Notes">
          {/* The shell's editor, as your own idea's notes are (Tyler, 13 Dec 2026: "The note block should be the tiptap editor"). */}
          <div className="rounded-md border bg-background">
            <SavingDocument
              key={open.id}
              placeholder="What to keep, what to change, how you'd film it"
              value={notes[open.id] ?? open.notes}
              onSave={async (text) => {
                typedNotes.current[open.id] = text
                try {
                  await saveAnalysisNotesFn(open.id, text)
                  setNotes((was) => ({ ...was, [open.id]: text }))
                  return true
                } catch (error) {
                  showErrorToast(getViralErrorMessage(error))
                  return false
                }
              }}
            />
          </div>
          </PanelCard>
        </>
      ) : null}
    </>
  )

  return children({ cards, actions, vaultItem })
}

/**
 * What Analyse with AI asks: the topic, and the price before it runs (Tyler,
 * 4 Nov 2026: "clicking on it opens up the dropdown (topic)").
 */
function AnalyseView({
  back,
  onLeave,
  onClose,
  start,
  projectTopic,
  again,
  loadPrice,
  onAnalyse,
}: ActionView & {
  start: string
  projectTopic: string
  again: boolean
  loadPrice: () => ReturnType<typeof loadAnalysisPrice>
  onAnalyse: (topic: string) => void
}) {
  const [topic, setTopic] = React.useState(start)
  const id = React.useId()
  // What one more analysis costs, from the video's length and whether its breakdown is done.
  const price = useLoad(loadPrice, getViralErrorMessage)
  return (
    <DropdownView
      title="Analyse with AI"
      back={back}
      dirty={topic !== start}
      onLeave={onLeave}
      onSubmit={() => {
        if (!topic.trim()) return showErrorToast("Say what you make, and for whom, so the script is written for it.")
        onClose()
        onAnalyse(topic)
      }}
      footer={<FormButtons submitLabel={again ? "Analyse again" : "Analyse"} busy={false} onCancel={onLeave} />}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <FieldLabel htmlFor={id} hint="The project's topic. Change it here to write this one video's script for something else; the project keeps its own.">
          Write the script for
        </FieldLabel>
        <Input
          id={id}
          maxLength={ANALYSIS_TOPIC_MAX}
          value={topic}
          placeholder="Your topic, such as a meal-prep course for busy dads"
          onChange={(event) => setTopic(event.target.value)}
        />
        {topic.trim() !== projectTopic.trim() ? <p className="text-xs text-muted-foreground">For this video only.</p> : null}
      </div>
      {price.data ? (
        <p className="text-xs text-muted-foreground">
          Costs {writerPriceWords(price.data)}.
          {price.data.breakdownNeeded ? " It downloads the video and Gemini Flash watches it first." : ""}
        </p>
      ) : price.error ? (
        <PriceUnread onRetry={price.retry} />
      ) : null}
    </DropdownView>
  )
}

/**
 * What the AI writes a carousel like a found one from: its caption and how
 * many slides it has. The slides' pictures are not read: the carousel writer
 * takes words alone (`workspace/docs/ig-research.md`).
 */
function carouselWords(video: ViralVideo): string {
  return [
    `Write a carousel like this Instagram carousel by ${video.channelName || "another creator"}, on our own subject, keeping what made it work.`,
    `It had ${video.slides.length || "several"} slides.`,
    `Its caption: ${video.caption || video.title}`,
  ].join("\n")
}
