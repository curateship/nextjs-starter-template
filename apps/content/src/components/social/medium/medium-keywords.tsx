import * as React from "react"
import { useProjectPick } from "@/components/content-app/project-pick-field"
import { EyeIcon, Loader2Icon, PlusIcon, RotateCwIcon, SparklesIcon, TagIcon, XIcon } from "lucide-react"
import { MenuAction } from "@/components/shared/folding-menu"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"

import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  askMediumKeywordIdeas,
  changeMediumHidden,
  changeMediumKeyword,
  changeMediumPublication,
  getMediumErrorMessage,
  saveMediumKeyword,
  searchAllMedium,
  type KeywordIdea,
  type MediumModuleView,
} from "@/lib/api/social/medium"
import {
  MEDIUM_KEYWORD_KIND_WORDS,
  MEDIUM_KEYWORD_KINDS,
  MEDIUM_MARK_WORDS,
  mediumKeywordLabel,
  type MediumKeywordKind,
  type MediumKeywordMark,
  type MediumSpendPart,
} from "@/lib/social/medium/options"
import { keywordChipTimeText } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { useLoad } from "@/lib/hooks/use-load"
import { cn } from "@/lib/utils"

import { KeywordPicker } from "../keyword-picker"
import { ListHeader } from "@/components/content-app/list-header"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { StalledJobs } from "../stalled-jobs"

type Keyword = MediumModuleView["keywords"][number]

/** What each kind's box asks for, and an example of it. */
const KIND_HINTS: Record<MediumKeywordKind, { hint: string; placeholder: string }> = {
  tag: { hint: "A Medium tag. Its ten newest stories are read off Medium's public feed.", placeholder: "project management" },
  search: { hint: "Words a reader would type into Medium's search. Read in the reader browser.", placeholder: "best tool for small teams" },
  publication: { hint: "A publication's address on Medium. Its newest stories are listed with no search words.", placeholder: "medium.com/better-programming" },
  writer: { hint: "A writer's address or @name on Medium. Their newest stories are listed.", placeholder: "@sam" },
}

/** "2 hours ago", "searching", "search failed", in the same words as Reddit's keywords. */
function keywordTime(keyword: Keyword): string {
  if (keyword.searching) return "searching"
  if (keyword.lastError) return "search failed"
  return keywordChipTimeText(keyword)
}

/** The parts of Medium's AI spend, in the More menu. */
const SPEND_PARTS: Array<[MediumSpendPart, string]> = [
  ["responses", "Responses"],
  ["articles", "Articles"],
  ["covers", "Covers"],
]

/** Cents as dollars: 420 is $4.20. */
function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}

/**
 * The middle column's one header, as Reddit's: the arrow back and the tabs,
 * then on the right the search box, the shared keywords dropdown, the amber
 * jobs warning and More, which holds Jobs. Picking a
 * keyword lists its stories alone, All keywords lists every one. Add keyword
 * turns the list into Medium's add box, with the kind first, since a Medium
 * keyword is a tag, search words, a publication or a writer (parts 6 and 9).
 * The column's less used tools sit behind one More button: searching every
 * keyword, the AI's ideas (part 8), and the hidden writers and publications
 * (part 10), and the month's AI spend (part 41).
 */
export function MediumKeywords({
  view,
  failed,
  projectId,
  projects,
  selectedId,
  search,
  tabs,
  onSelect,
  onChanged,
  onOpenJobs,
  filter,
}: {
  view: MediumModuleView | null
  /** The module did not load, so the dropdown stops waiting for its keywords. */
  failed: boolean
  /**
   * The project Filter shows, or null while every project's stories show:
   * then the dropdown picks among every project's keywords, New keyword asks
   * which project, and More, whose search-all, ideas, spend and hidden writers
   * are one project's, waits for Filter to name one.
   */
  projectId: string | null
  /** The projects using Medium, which New keyword asks between. */
  projects: { id: string; name: string }[]
  /** The list's Filter: Project and Keyword (`commenting-filter.tsx`). */
  filter: React.ReactNode
  selectedId: string | null
  /** The search box's words on story tabs; null hides it. */
  search: { value: string; onChange: (value: string) => void } | null
  /** The tabs, drawn after the arrow back. */
  tabs: React.ReactNode
  onSelect: (keywordId: string | null) => void
  onChanged: () => Promise<void>
  onOpenJobs: () => void
}) {
  const [ideas, setIdeas] = React.useState<KeywordIdea[] | null>(null)
  const [asking, setAsking] = React.useState(false)
  // The Keywords header's ⋮: open here so an action shuts it before it runs.
  const [menuOpen, setMenuOpen] = React.useState(false)
  const then = (action: () => void) => () => {
    setMenuOpen(false)
    action()
  }
  const keywords = view?.keywords ?? []
  // Nothing waiting starts without the browser program or a reader browser.
  const stalled = !view?.jobs.programRunning || !view.readerPicked

  async function act(action: () => Promise<unknown>) {
    try {
      await action()
      await onChanged()
    } catch (error) {
      showErrorToast(getMediumErrorMessage(error))
    }
  }

  async function askIdeas() {
    if (!projectId) return
    setAsking(true)
    try {
      setIdeas(await askMediumKeywordIdeas(projectId, keywords.map((keyword) => keyword.label)))
    } catch (error) {
      showErrorToast(getMediumErrorMessage(error))
    } finally {
      setAsking(false)
    }
  }

  // The one middle header Reddit's Commenting has (`ListHeader`; Tyler,
  // 14 Nov 2026: "fix all the tabs. the only thing that looks right is the
  // reddit tabs"): the arrow back and the tabs on the left, then the search
  // box, the keywords dropdown, the amber jobs warning and the ⋮ with Jobs.
  return (
    <>
    <ListHeader
      tabs={
        <>
          <PanelReopenButton side="left" label="Show the Projects page" />
          {tabs}
        </>
      }
      // Jobs is in the Commenting block's ⋮ on the left page (`commenting-blocks.tsx`).
      end={<PanelReopenButton side="right" label="Show the story and your response" />}
      filter={filter}
      selected={null}
      massSelect={null}
      menuLabel="More"
      search={
        search
          ? { name: "medium-story-search", label: "Search these stories by title or writer", placeholder: "Search posts", value: search.value, onChange: search.onChange }
          : null
      }
      view={
        <>
        <KeywordPicker
          items={keywords.map((keyword) => ({
            id: keyword.id,
            label: keyword.label,
            count: keyword.waiting,
            badge: keyword.mark ? (
              <Hint label={MEDIUM_MARK_WORDS[keyword.mark]}>
                <TagIcon className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label={MEDIUM_MARK_WORDS[keyword.mark]} />
              </Hint>
            ) : undefined,
            status: `${keyword.searching && stalled ? "waiting" : keywordTime(keyword)} · ${MEDIUM_KEYWORD_KIND_WORDS[keyword.kind].toLowerCase()}`,
            failed: keyword.lastError || null,
            enabled: keyword.enabled,
            running: keyword.searching,
            stalled,
            runHint: "Search again now",
            runningReason: stalled ? "A search is already waiting for the browser program. The Jobs page says why." : "Searching now",
          }))}
          loading={!view && !failed}
          selectedId={selectedId}
          allCount={view?.counts.toLook}
          onSelect={onSelect}
          onRun={(id) => act(() => changeMediumKeyword({ change: "search", keywordId: id }))}
          onSwitch={(id, enabled) => act(() => changeMediumKeyword({ change: "enabled", keywordId: id, enabled }))}
          menu={(item, close) => {
            const keyword = keywords.find((row) => row.id === item.id)
            return (
              <>
                {keyword?.kind === "search" ? (
                  <>
                    <p className="px-2.5 py-1.5 text-xs text-muted-foreground">What these words are</p>
                    {(["", "you", "rival"] as const).map((mark) => (
                      <MenuAction
                        key={mark || "plain"}
                        icon={<TagIcon className={cn("size-4", !mark && "opacity-0")} />}
                        onClick={() => {
                          close()
                          void act(() => changeMediumKeyword({ change: "mark", keywordId: item.id, mark }))
                        }}
                      >
                        {mark ? MEDIUM_MARK_WORDS[mark] : "Ordinary search words"}
                        {keyword.mark === mark ? <span className="ml-auto pl-3 text-xs text-muted-foreground">Picked</span> : null}
                      </MenuAction>
                    ))}
                  </>
                ) : null}
                <MenuAction
                  destructive
                  icon={<XIcon className="size-4" />}
                  onClick={() => {
                    close()
                    void act(async () => {
                      await changeMediumKeyword({ change: "delete", keywordId: item.id })
                      // Its stories are gone, so listing them alone would show nothing.
                      if (item.id === selectedId) onSelect(null)
                    })
                  }}
                >
                  Remove {item.label} and the stories only it found
                </MenuAction>
              </>
            )
          }}
          addForm={(close) => (
            <AddKeywordForm
              projects={projectId ? null : projects}
              onAdd={async ({ projectId: picked, ...input }) => {
                const into = projectId ?? picked
                if (!into) return
                try {
                  const saved = await saveMediumKeyword({ projectId: into, ...input })
                  close()
                  await onChanged()
                  if (saved.searchRefused) showErrorToast(`Saved, but not searched yet. ${saved.searchRefused}`)
                } catch (error) {
                  showErrorToast(getMediumErrorMessage(error))
                }
              }}
              onCancel={close}
            />
          )}
        />
        {view && !view.jobs.programRunning && view.jobs.queued > 0 ? <StalledJobs queued={view.jobs.queued} onOpen={onOpenJobs} /> : null}
        {projectId ? (
        <>
        {/* Ideas are asked for after the ⋮ shuts, so the spinner beside it says they are coming. */}
        {asking ? <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-label="Working" /> : null}
        <TabbedMenu
          label="Search all, ideas, AI spend and hidden writers"
          align="end"
          width="20.4rem"
          open={menuOpen}
          onOpenChange={setMenuOpen}
          tabs={[
            {
              value: "general",
              label: "General",
              content: (
                <RecordMenuBody>
                  <RecordMenuActions>

                    <MenuAction icon={<RotateCwIcon className="size-4" />}
                      onClick={then(() => void act(async () => {
                        if (!keywords.length) throw new Error("Add a keyword first, then it can be searched.")
                        const { queued } = await searchAllMedium(projectId)
                        if (!queued) throw new Error("Every switched-on keyword is already being searched.")
                      }))}
                    >
                      Search every keyword now
                    </MenuAction>
                    <MenuAction icon={<SparklesIcon className="size-4" />} disabled={asking} onClick={then(() => void askIdeas())}>
                      Tag and publication ideas
                    </MenuAction>
                  </RecordMenuActions>
                </RecordMenuBody>
              ),
            },
            {
              value: "spend",
              label: "AI spend",
              content: (
                <RecordMenuBody>
                  <div className="grid gap-2 pb-3">
                      {/* Medium's AI this month (part 41). It sat in the header until
                          Tyler moved it here on 21 Oct 2026, so the keywords dropdown
                          could take its place. */}
                      <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>Medium&apos;s AI this month</span>
                        <span className="text-foreground tabular-nums">{view ? dollars(view.spend.totalCents) : "…"}</span>
                      </p>
                      {view ? (
                        <dl className="grid gap-1 text-[13px]">
                          {SPEND_PARTS.map(([part, words]) => (
                            <div key={part} className="flex items-center justify-between gap-2">
                              <dt className="text-muted-foreground">{words}</dt>
                              <dd className="tabular-nums">{dollars(view.spend.parts[part])}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : null}
                  </div>
                </RecordMenuBody>
              ),
            },
            {
              value: "hidden",
              label: "Hidden",
              content: (
                <RecordMenuBody>
                  <p className="text-xs text-muted-foreground">Writers and publications you never see</p>
                  <RecordMenuActions>
                                {view?.hidden.length ? (
                      view.hidden.map((hidden) => (
                        <MenuAction key={hidden.id} icon={<EyeIcon className="size-4" />} onClick={() => void act(() => changeMediumHidden({ change: "show", hiddenId: hidden.id }))}>
                          <span className="truncate">Show {hidden.kind === "writer" ? `@${hidden.value}` : hidden.name || hidden.value} again</span>
                        </MenuAction>
                      ))
                    ) : (
                      <p className="px-1 text-[13px] text-muted-foreground">None hidden. Hide a writer or a publication from its story&apos;s row.</p>
                    )}
                  </RecordMenuActions>
                  <div className="pb-1" />
                </RecordMenuBody>
              ),
            },
          ]}
        />
        </>
        ) : null}
        </>
      }
    />
        <Dialog open={ideas !== null} onOpenChange={(open) => (open ? null : setIdeas(null))}>
          <DialogContent variant="admin">
            <DialogHeader>
              <DialogTitle>Tag and publication ideas</DialogTitle>
              <DialogDescription>From the project&apos;s description. Add the ones worth searching.</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <IdeasList
                ideas={ideas ?? []}
                onAdd={async (idea) => {
                  if (!projectId) return
                  try {
                    if (idea.kind === "publication") {
                      const added = await changeMediumPublication({ change: "add", projectId, slug: idea.value })
                      if (added.checkRefused) showErrorToast(`Added to Publications, but not checked yet. ${added.checkRefused}`)
                    } else {
                      const saved = await saveMediumKeyword({ projectId, kind: idea.kind, value: idea.value })
                      if (saved.searchRefused) showErrorToast(`Saved, but not searched yet. ${saved.searchRefused}`)
                    }
                    setIdeas((current) => (current ?? []).filter((item) => item !== idea))
                    await onChanged()
                  } catch (error) {
                    showErrorToast(getMediumErrorMessage(error))
                  }
                }}
              />
            </DialogBody>
            <DialogFooter>
              <Button type="button" onClick={() => setIdeas(null)}>
                Done
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </>
  )
}

export function AddKeywordForm({
  projects,
  onAdd,
  onCancel,
}: {
  /** The projects to pick from, first in the box; null when the keyword's project is already known. */
  projects: { id: string; name: string }[] | null
  onAdd: (input: { kind: MediumKeywordKind; value: string; mark?: MediumKeywordMark; projectId?: string }) => Promise<void>
  onCancel: () => void
}) {
  const { projectId, field: projectField } = useProjectPick(projects)
  const [kind, setKind] = React.useState<MediumKeywordKind>("tag")
  const [value, setValue] = React.useState("")
  const [mark, setMark] = React.useState<MediumKeywordMark>("")
  const [tried, setTried] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const empty = !value.trim()

  async function add(event: React.FormEvent) {
    event.preventDefault()
    setTried(true)
    if (empty) {
      showErrorToast(`Type the ${MEDIUM_KEYWORD_KIND_WORDS[kind].toLowerCase()} first.`)
      return
    }
    setBusy(true)
    try {
      await onAdd({ kind, value: value.trim(), ...(kind === "search" && mark ? { mark } : {}), projectId })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={add} className="grid gap-4">
      {projectField}
      <div className="grid gap-2">
        <FieldLabel htmlFor="medium-keyword-kind">Kind</FieldLabel>
        <Select value={kind} onValueChange={(next) => setKind(next as MediumKeywordKind)}>
          <SelectTrigger id="medium-keyword-kind">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MEDIUM_KEYWORD_KINDS.map((item) => (
              <SelectItem key={item} value={item}>
                {MEDIUM_KEYWORD_KIND_WORDS[item]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="medium-keyword-value" hint={KIND_HINTS[kind].hint}>
          {MEDIUM_KEYWORD_KIND_WORDS[kind]}
        </FieldLabel>
        <Input
          id="medium-keyword-value"
          value={value}
          autoFocus
          aria-invalid={(tried && empty) || undefined}
          placeholder={KIND_HINTS[kind].placeholder}
          onChange={(event) => setValue(event.target.value)}
        />
      </div>
      {kind === "search" ? (
        <div className="grid gap-2">
          <FieldLabel htmlFor="medium-keyword-mark" hint="Stories found by your product's own name, or a rival's, carry a chip and go first.">
            These words are
          </FieldLabel>
          <Select value={mark || "plain"} onValueChange={(next) => setMark(next === "plain" ? "" : (next as MediumKeywordMark))}>
            <SelectTrigger id="medium-keyword-mark">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="plain">Ordinary search words</SelectItem>
              <SelectItem value="you">{MEDIUM_MARK_WORDS.you}</SelectItem>
              <SelectItem value="rival">{MEDIUM_MARK_WORDS.rival}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2Icon className="animate-spin" /> : null}
          Add keyword
        </Button>
      </div>
    </form>
  )
}

/**
 * Tag and publication ideas for one project, from the Commenting block's ⋮
 * (Part 23): asked as the window opens, each added to that project.
 */
export function MediumIdeasDialog({
  projectId,
  keywords,
  onClose,
  onChanged,
}: {
  projectId: string
  keywords: string[]
  onClose: () => void
  onChanged: () => Promise<void>
}) {
  const read = useLoad(() => askMediumKeywordIdeas(projectId, keywords), getMediumErrorMessage, { keys: [projectId] })
  const [added, setAdded] = React.useState<KeywordIdea[]>([])
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>Tag and publication ideas</DialogTitle>
          <DialogDescription>From the project&apos;s description. Add the ones worth searching.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {read.data ? (
            <IdeasList
              ideas={read.data.filter((idea) => !added.includes(idea))}
              onAdd={async (idea) => {
                try {
                  if (idea.kind === "publication") {
                    const done = await changeMediumPublication({ change: "add", projectId, slug: idea.value })
                    if (done.checkRefused) showErrorToast(`Added to Publications, but not checked yet. ${done.checkRefused}`)
                  } else {
                    const saved = await saveMediumKeyword({ projectId, kind: idea.kind, value: idea.value })
                    if (saved.searchRefused) showErrorToast(`Saved, but not searched yet. ${saved.searchRefused}`)
                  }
                  setAdded((current) => [...current, idea])
                  await onChanged()
                } catch (error) {
                  showErrorToast(getMediumErrorMessage(error))
                }
              }}
            />
          ) : read.error ? (
            <p className="text-sm text-destructive">{read.error}</p>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
              Writing ideas
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function IdeasList({ ideas, onAdd }: { ideas: KeywordIdea[]; onAdd: (idea: KeywordIdea) => Promise<void> }) {
  const [adding, setAdding] = React.useState<string | null>(null)
  if (!ideas.length) return <p className="text-sm text-muted-foreground">Every idea has been added.</p>
  return (
    <div className="grid gap-2">
      {ideas.map((idea) => {
        const key = `${idea.kind}:${idea.value}`
        return (
          <div key={key} className="flex min-w-0 items-center gap-2">
            <span className="grid min-w-0 flex-1">
              <span className="truncate text-sm">{mediumKeywordLabel(idea)}</span>
              <span className="text-xs text-muted-foreground">{idea.kind === "publication" ? "Publication, for the Publications tab" : MEDIUM_KEYWORD_KIND_WORDS[idea.kind]}</span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={adding !== null}
              onClick={async () => {
                setAdding(key)
                try {
                  await onAdd(idea)
                } finally {
                  setAdding(null)
                }
              }}
            >
              {adding === key ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
              Add
            </Button>
          </div>
        )
      })}
    </div>
  )
}
