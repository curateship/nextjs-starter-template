import * as React from "react"
import { PlusIcon, RefreshCwIcon, SparklesIcon, Trash2Icon, Undo2Icon, XIcon } from "lucide-react"

import { ColorField, FieldLabel, SliderField, SwitchField } from "@/components/broadcasts/inspector-fields"
import { ModelSelect } from "@/components/newsletters/model-select"
import { useNewsletterEditor, type DraftEditor } from "@/components/newsletters/newsletter-editor"
import { BoxAction } from "@/components/newsletters/place-box"
import { PlaceSearch } from "@/components/newsletters/place-search"
import { useTryPrompt } from "@/components/newsletters/try-prompt"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { Button } from "@/components/ui/button"
import { InfoTip } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { AppEmailBlockPanelProps } from "@/lib/app-options"
import { newsletterBlockLabel, newsletterBlockName } from "@/lib/newsletters/block-kinds"
import {
  asContent,
  BLOCK_FROM_LABELS,
  BLOCK_LIMITS,
  CARD_LOOK_LABELS,
  fromChoices,
  isPlaceBlock,
  NARROW_LABELS,
  NUMBER_KEYS,
  NUMBER_LABELS,
  PLACE_BLOCK_SETUP,
  readBlockContent,
  SEND_US_KEYS,
  SEND_US_LABELS,
  type BlockContents,
  type BlockFrom,
  type CardLook,
  type NarrowKey,
  type NewsletterBlock,
  type PlaceBlock,
} from "@/lib/newsletters/block-types"
import { introPutBack, placesPutBack } from "@/lib/newsletters/check"
import { modelLabel } from "@/lib/newsletters/settings"

/**
 * The box a Newsletters block's cog opens (task newsletters/01, Parts 12 to 22,
 * 36 to 39 and 48 to 51). It opens on the settings used most, and a long group
 * takes its place in the same box under a back arrow.
 */
export function newsletterBlockSettings(kind: NewsletterBlock) {
  return function NewsletterBlockSettings(props: AppEmailBlockPanelProps) {
    if (kind === "intro") return <IntroSettings {...props} />
    if (isPlaceBlock(kind)) return <PlacesSettings kind={kind} {...props} />
    return <LinesSettings kind={kind} {...props} />
  }
}

type Pane = "which" | "words" | "look" | "says" | "fill" | "again" | "add"

/** The views of the box. Escape goes back one, and the keyboard returns to the row that was clicked. */
function usePanes() {
  const [pane, setPane] = React.useState<Pane | null>(null)
  const [from, setFrom] = React.useState<Pane | null>(null)
  const boxRef = React.useRef<HTMLDivElement>(null)
  const open = (next: Pane) => {
    setFrom(next)
    setPane(next)
  }
  const back = React.useCallback(() => setPane(null), [])
  React.useEffect(() => {
    if (!pane) return
    // Before the dropdown around it hears the key and shuts the whole box.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !boxRef.current?.contains(event.target as Node)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      back()
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [pane, back])
  return { pane, open, back, cameFrom: from, boxRef }
}

/** The change to one block's content, read safely first and marked as this kind's. */
function useBlock<Kind extends NewsletterBlock>(kind: Kind, { content, onChange }: AppEmailBlockPanelProps) {
  const now = readBlockContent(kind, content)
  const set = (part: Partial<BlockContents[Kind]>) => onChange((stored) => asContent({ ...readBlockContent(kind, stored), ...part } as BlockContents[NewsletterBlock]))
  return { now, set }
}

function BlockBox({ kind, content, onRemove, boxRef, children }: AppEmailBlockPanelProps & { kind: NewsletterBlock; boxRef: React.RefObject<HTMLDivElement | null>; children: React.ReactNode }) {
  // The keyboard's focus has nowhere to go when the code has just loaded. The box
  // takes it, never the bin in it: Enter there would remove the block.
  React.useEffect(() => {
    if (document.activeElement === document.body) boxRef.current?.focus()
  }, [boxRef])
  return (
    <div ref={boxRef} tabIndex={-1} className="flex h-full min-h-0 flex-col overflow-hidden outline-none">
      <DashboardCardTitleHeader
        title={newsletterBlockName(kind, content) ?? newsletterBlockLabel(kind)}
        action={
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove this block" onClick={onRemove}>
            <Trash2Icon className="size-4 text-destructive" />
          </Button>
        }
      />
      <ScrollArea className="min-h-0 flex-1">
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5 p-4">{children}</div>
      </ScrollArea>
    </div>
  )
}

function PaneBox({ boxRef, children }: { boxRef: React.Ref<HTMLDivElement>; children: React.ReactNode }) {
  return (
    <div ref={boxRef} className="flex h-full min-h-0 flex-col overflow-hidden">
      {children}
    </div>
  )
}

/** A field's name with its help behind an "i". */
function Named({ id, label, tip, children }: { id?: string; label: string; tip?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <span className="flex items-center gap-1.5">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {tip ? <InfoTip about={label} tip={tip} labelled /> : null}
      </span>
      {children}
    </div>
  )
}

function TextRow({ id, label, tip, value, max, placeholder, onChange }: { id: string; label: string; tip?: string; value: string; max: number; placeholder?: string; onChange: (value: string) => void }) {
  return (
    <Named id={id} label={label} tip={tip}>
      <Input id={id} value={value} maxLength={max} placeholder={placeholder} autoComplete="off" onChange={(event) => onChange(event.target.value)} />
    </Named>
  )
}

function ChoiceRow<Value extends string>({ id, label, tip, value, options, onChange }: { id: string; label: string; tip?: string; value: Value; options: readonly { value: Value; label: string }[]; onChange: (value: Value) => void }) {
  return (
    <Named id={id} label={label} tip={tip}>
      <Select value={value} onValueChange={(next) => onChange(next as Value)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Named>
  )
}

/** Space and background, the last two settings of every block. */
function LookFields({ id, space, background, set }: { id: string; space: number; background: string; set: (part: { space?: number; background?: string }) => void }) {
  return (
    <>
      <SliderField id={`${id}-space`} label="Space around it" value={space} min={0} max={120} onChange={(next) => set({ space: next })} />
      <ColorField label="Background" value={background} offerBrand onChange={(next) => set({ background: next })} />
    </>
  )
}

/**
 * The view with what the AI is told for one block and which model it uses.
 * "Try it" is in the view's grey footer, and what the AI wrote is under the
 * boxes. `children` go first, and `prompted` is off while the block uses the
 * site's own words, which leaves only them.
 */
function PromptView({
  title,
  id,
  prompt,
  model,
  blockId,
  prompted = true,
  set,
  onLeave,
  children,
}: {
  title: string
  id: string
  prompt: string
  model: string
  blockId: string
  prompted?: boolean
  set: (part: { prompt?: string; model?: string }) => void
  onLeave: () => void
  children?: React.ReactNode
}) {
  const editor = useNewsletterEditor()
  // Its button is drawn only with an editor, so there is one by the time it asks.
  const trial = useTryPrompt({ about: "this prompt", ask: () => editor!.tryPrompt(blockId) })
  const tries = prompted && Boolean(editor)
  return (
    <DropdownView title={title} footer={tries ? trial.button : undefined} onLeave={onLeave}>
      {children}
      {prompted ? (
        <>
          <Named id={`${id}-prompt`} label="Its own prompt" tip="Added to the main prompt in Settings, for this block only. Where the two disagree, this one wins.">
            <Textarea id={`${id}-prompt`} rows={1} value={prompt} maxLength={BLOCK_LIMITS.prompt} placeholder="Keep it under ten words" onChange={(event) => set({ prompt: event.target.value })} />
          </Named>
          <Named id={`${id}-model`} label="Model">
            <ModelSelect id={`${id}-model`} value={model} settingsModel={editor?.choices?.model ?? ""} onChange={(next) => set({ model: next })} />
          </Named>
        </>
      ) : null}
      {tries ? trial.answer : null}
    </DropdownView>
  )
}

/** It keeps the keyboard's focus while it works, so it is never switched off outright. */
const DraftButton = ({ icon, busy, autoFocus, onClick, children }: { icon: React.ReactNode; busy: boolean; autoFocus?: boolean; onClick: () => void; children: React.ReactNode }) => (
  <Button type="button" variant="outline" size="sm" aria-disabled={busy} autoFocus={autoFocus} className="aria-disabled:cursor-default aria-disabled:opacity-50 [&_svg]:size-4" onClick={() => !busy && onClick()}>
    {icon}
    {children}
  </Button>
)

function WriteAgainView({ blockId, editor, onLeave }: { blockId: string; editor: DraftEditor; onLeave: () => void }) {
  const [note, setNote] = React.useState("")
  const id = React.useId()
  return (
    <DropdownView
      title="Write again"
      tip="Only this block's words change. The places stay."
      onLeave={onLeave}
      onSubmit={() => {
        void editor.writeAgain(blockId, note)
        onLeave()
      }}
      footer={<FormButtons submitLabel="Write again, about 1 cent" onCancel={onLeave} />}
    >
      <Named id={id} label="A short note, if you like">
        <Textarea id={id} rows={1} autoFocus value={note} maxLength={500} placeholder="shorter" onChange={(event) => setNote(event.target.value)} />
      </Named>
    </DropdownView>
  )
}

const ALL = "all"

function PlacesSettings({ kind, ...props }: AppEmailBlockPanelProps & { kind: PlaceBlock }) {
  const { blockId } = props
  const editor = useNewsletterEditor()
  const { now, set } = useBlock(kind, props)
  const { pane, open, back, cameFrom, boxRef } = usePanes()
  const id = React.useId()
  const setup = PLACE_BLOCK_SETUP[kind]
  const draft = editor?.kind === "draft" ? editor : null
  const busy = Boolean(draft?.busy.has(blockId))
  const narrowed = setup.narrow.flatMap((key) => (now.narrow[key] ? [now.narrowNames[key] || NARROW_LABELS[key]] : []))
  const ahead = kind === "events" || kind === "festival"

  if (pane === "fill" && draft) {
    return (
      <PaneBox boxRef={boxRef}>
        <QuestionView
          title="Fill it again?"
          description="This replaces what you changed by hand in this block."
          confirmLabel="Fill again"
          destructive={false}
          onLeave={back}
          onConfirm={() => {
            void draft.fillAgain(blockId)
            back()
          }}
        />
      </PaneBox>
    )
  }
  if (pane === "again" && draft) {
    return (
      <PaneBox boxRef={boxRef}>
        <WriteAgainView blockId={blockId} editor={draft} onLeave={back} />
      </PaneBox>
    )
  }
  if (pane === "add" && draft) {
    return (
      <PaneBox boxRef={boxRef}>
        <DropdownView title="Add a place" tip="It gets its line from the AI, about 1 cent, unless this block uses the site's own words." onLeave={back}>
          <PlaceSearch
            label={`Find ${setup.one}`}
            empty="Everything that fits this block is in it already."
            search={(words) => draft.search(kind, words)}
            onPick={(picked) => {
              void draft.putPlace(blockId, picked.id)
              back()
            }}
          />
        </DropdownView>
      </PaneBox>
    )
  }
  if (pane === "which") {
    const choices = editor?.choices?.narrow[kind]
    const pick = (key: NarrowKey, value: string) => {
      const name = choices?.[key]?.find((option) => option.id === value)?.name ?? ""
      set({
        narrow: { ...now.narrow, [key]: value === ALL ? undefined : value },
        narrowNames: { ...now.narrowNames, [key]: value === ALL ? undefined : name },
      })
    }
    return (
      <PaneBox boxRef={boxRef}>
        <DropdownView title="Which places" tip="What you put in by right-click always goes first." onLeave={back}>
          {fromChoices(kind).length ? (
            <ChoiceRow<BlockFrom>
              id={`${id}-from`}
              label="From when"
              value={now.from}
              options={fromChoices(kind).map((value) => ({ value, label: BLOCK_FROM_LABELS[value] }))}
              onChange={(from) => set({ from })}
            />
          ) : null}
          {setup.narrow.map((key) => {
            const chosen = now.narrow[key]
            const offered = choices?.[key] ?? []
            if (!offered.length && !chosen) return null
            const gone = chosen && choices && !offered.some((option) => option.id === chosen)
            return (
              <ChoiceRow
                key={key}
                id={`${id}-${key}`}
                label={NARROW_LABELS[key]}
                value={chosen ?? ALL}
                options={[
                  { value: ALL, label: "All" },
                  ...offered.map((option) => ({ value: option.id, label: option.name })),
                  ...(chosen && !offered.some((option) => option.id === chosen)
                    ? [{ value: chosen, label: `${now.narrowNames[key] || "Something"}${gone ? ", deleted" : ""}` }]
                    : []),
                ]}
                onChange={(value) => pick(key, value)}
              />
            )
          })}
          <SwitchField
            id={`${id}-ai-picks`}
            label="AI picks the best"
            description={ahead ? "Off means the soonest first" : "Off means the newest first"}
            checked={now.aiPicks}
            onChange={(aiPicks) => set({ aiPicks })}
          />
        </DropdownView>
      </PaneBox>
    )
  }
  if (pane === "words") {
    return (
      <PaneBox boxRef={boxRef}>
        <PromptView title="The words" id={id} prompt={now.prompt} model={now.model} blockId={blockId} prompted={now.wordsBy === "ai"} set={set} onLeave={back}>
          <ChoiceRow
            id={`${id}-by`}
            label="Words by"
            tip="With the site's own words each place shows its own summary, and this block costs nothing."
            value={now.wordsBy}
            options={[
              { value: "ai", label: "The AI" },
              { value: "own", label: "The site's own words" },
            ]}
            onChange={(wordsBy) => set({ wordsBy })}
          />
        </PromptView>
      </PaneBox>
    )
  }
  if (pane === "look") {
    return (
      <PaneBox boxRef={boxRef}>
        <DropdownView title="Space and background" onLeave={back}>
          <LookFields id={id} space={now.space} background={now.background} set={set} />
        </DropdownView>
      </PaneBox>
    )
  }

  return (
    <BlockBox kind={kind} boxRef={boxRef} {...props}>
      {draft ? (
        <div className="flex flex-wrap gap-2">
          <DraftButton icon={<RefreshCwIcon />} busy={busy} autoFocus={cameFrom === "fill"} onClick={() => (now.changed ? open("fill") : void draft.fillAgain(blockId))}>
            Fill again
          </DraftButton>
          {now.places.length ? (
            <DraftButton icon={<SparklesIcon />} busy={busy} autoFocus={cameFrom === "again"} onClick={() => open("again")}>
              Write again
            </DraftButton>
          ) : null}
          {now.before ? (
            <DraftButton
              icon={<Undo2Icon />}
              busy={busy}
              onClick={() => set(placesPutBack(now))}
            >
              Put back
            </DraftButton>
          ) : null}
          <DraftButton icon={<PlusIcon />} busy={busy} autoFocus={cameFrom === "add"} onClick={() => open("add")}>
            Add a place
          </DraftButton>
        </div>
      ) : null}
      <TextRow id={`${id}-heading`} label="Heading" value={now.heading} max={BLOCK_LIMITS.heading} onChange={(heading) => set({ heading })} />
      <div className="relative">
        <SliderField id={`${id}-count`} label="How many" unit="" value={now.count} min={1} max={BLOCK_LIMITS.count} onChange={(count) => set({ count })} />
        {draft ? (
          <span className="absolute top-0.5 left-20">
            <InfoTip about="How many" tip="How many and Which places count the next time you click Fill again." labelled />
          </span>
        ) : null}
      </div>
      <SwitchField id={`${id}-images`} label="Show images" checked={now.images} onChange={(images) => set({ images })} />
      {now.images ? (
        <ChoiceRow<CardLook>
          id={`${id}-look`}
          label="Card style"
          tip="A place with no photo shows its words only."
          value={now.look === "words" ? "side" : now.look}
          options={(["top", "side"] as const).map((value) => ({ value, label: CARD_LOOK_LABELS[value] }))}
          onChange={(look) => set({ look })}
        />
      ) : null}
      <SwitchField id={`${id}-button`} label="Button under each place" checked={now.button} onChange={(button) => set({ button })} />
      {now.button ? (
        <>
          <TextRow id={`${id}-button-words`} label="The button says" value={now.buttonWords} max={80} onChange={(buttonWords) => set({ buttonWords })} />
          <ColorField label="Button colour" value={now.buttonColor} offerBrand onChange={(buttonColor) => set({ buttonColor })} />
        </>
      ) : null}
      {kind === "events" ? (
        <>
          <SwitchField id={`${id}-by-day`} label="Group by day" checked={now.byDay} onChange={(byDay) => set({ byDay })} />
          <SwitchField id={`${id}-calendar`} label='"Add to calendar" link' checked={now.calendar} onChange={(calendar) => set({ calendar })} />
        </>
      ) : null}
      <SwitchField id={`${id}-see-all`} label='"See all" link' checked={now.seeAll} onChange={(seeAll) => set({ seeAll })} />
      {now.seeAll ? <TextRow id={`${id}-see-all-words`} label="The link says" value={now.seeAllWords} max={80} onChange={(seeAllWords) => set({ seeAllWords })} /> : null}
      <Rows>
        <BoxAction opens autoFocus={cameFrom === "which"} value={narrowed.join(", ") || (setup.from ? BLOCK_FROM_LABELS[now.from] : "")} onClick={() => open("which")}>
          Which places
        </BoxAction>
        <BoxAction opens autoFocus={cameFrom === "words"} value={now.wordsBy === "ai" ? "The AI" : "The site's own"} onClick={() => open("words")}>
          The words
        </BoxAction>
        <BoxAction opens autoFocus={cameFrom === "look"} onClick={() => open("look")}>
          Space and background
        </BoxAction>
      </Rows>
    </BlockBox>
  )
}

/** The Intro's words as paragraphs. More than it can hold run on in the last one, so nothing typed is lost. */
function paragraphsOf(words: string) {
  const parts = words.split(/\n{2,}/)
  const last = BLOCK_LIMITS.paragraphs - 1
  return parts.length > BLOCK_LIMITS.paragraphs ? [...parts.slice(0, last), parts.slice(last).join("\n\n")] : parts
}

const Rows = ({ children }: { children: React.ReactNode }) => <div className="-mx-2 grid gap-0.5">{children}</div>

function IntroSettings(props: AppEmailBlockPanelProps) {
  const { blockId } = props
  const editor = useNewsletterEditor()
  const { now, set } = useBlock("intro", props)
  const { pane, open, back, cameFrom, boxRef } = usePanes()
  const id = React.useId()
  const draft = editor?.kind === "draft" ? editor : null
  const busy = Boolean(draft?.busy.has(blockId))

  if (pane === "again" && draft) {
    return (
      <PaneBox boxRef={boxRef}>
        <WriteAgainView blockId={blockId} editor={draft} onLeave={back} />
      </PaneBox>
    )
  }
  if (pane === "says") {
    return (
      <PaneBox boxRef={boxRef}>
        <DropdownView title="What it says" onLeave={back}>
          <TextRow id={`${id}-hello`} label="Greeting" value={now.hello} max={300} onChange={(hello) => set({ hello })} />
          <Named id={`${id}-paragraphs`} label="Words" tip="An empty line starts a new paragraph.">
            <Textarea
              id={`${id}-paragraphs`}
              rows={6}
              value={now.paragraphs.join("\n\n")}
              onChange={(event) => set({ paragraphs: paragraphsOf(event.target.value) })}
            />
          </Named>
          {now.points.length ? (
            <>
              <TextRow id={`${id}-lead`} label="Line over the highlights" value={now.lead} max={300} onChange={(lead) => set({ lead })} />
              <Named label="Highlights">
                {now.points.map((point, index) => (
                  <div key={point.key || index} className="flex items-center gap-1.5">
                    <Input
                      aria-label={`Highlight ${index + 1}`}
                      value={point.text}
                      maxLength={400}
                      onChange={(event) => set({ points: now.points.map((each, at) => (at === index ? { ...each, text: event.target.value } : each)) })}
                    />
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove highlight ${index + 1}`} onClick={() => set({ points: now.points.filter((_, at) => at !== index) })}>
                      <XIcon className="size-4" />
                    </Button>
                  </div>
                ))}
              </Named>
            </>
          ) : null}
        </DropdownView>
      </PaneBox>
    )
  }
  if (pane === "words") {
    return (
      <PaneBox boxRef={boxRef}>
        <PromptView title="The AI" id={id} prompt={now.prompt} model={now.model} blockId={blockId} set={set} onLeave={back} />
      </PaneBox>
    )
  }
  if (pane === "look") {
    return (
      <PaneBox boxRef={boxRef}>
        <DropdownView title="Space and background" onLeave={back}>
          <LookFields id={id} space={now.space} background={now.background} set={set} />
        </DropdownView>
      </PaneBox>
    )
  }

  return (
    <BlockBox kind="intro" boxRef={boxRef} {...props}>
      {draft ? (
        <div className="flex flex-wrap gap-2">
          <DraftButton icon={<SparklesIcon />} busy={busy} autoFocus={cameFrom === "again"} onClick={() => open("again")}>
            {now.hello || now.paragraphs.length ? "Write again" : "Write it"}
          </DraftButton>
          {now.before ? (
            <DraftButton icon={<Undo2Icon />} busy={busy} onClick={() => set(introPutBack(now))}>
              Put back
            </DraftButton>
          ) : null}
        </div>
      ) : null}
      <SwitchField
        id={`${id}-weather`}
        label="Say something about the weather"
        description="Only on a day worth mentioning, such as heavy snow"
        checked={now.weather}
        onChange={(weather) => set({ weather })}
      />
      <SliderField id={`${id}-count`} label="Highlights" unit="" value={now.count} min={0} max={BLOCK_LIMITS.highlights} onChange={(count) => set({ count })} />
      <TextRow id={`${id}-sign`} label="Signed by" value={now.signOff} max={200} placeholder="Nobody" onChange={(signOff) => set({ signOff })} />
      <Rows>
        {draft ? (
          <BoxAction opens disabled={busy} autoFocus={cameFrom === "says"} onClick={() => open("says")}>
            What it says
          </BoxAction>
        ) : null}
        <BoxAction opens autoFocus={cameFrom === "words"} value={modelLabel(now.model) || "Settings' model"} onClick={() => open("words")}>
          The AI
        </BoxAction>
        <BoxAction opens autoFocus={cameFrom === "look"} onClick={() => open("look")}>
          Space and background
        </BoxAction>
      </Rows>
    </BlockBox>
  )
}

/** Numbers and Send us something: a heading and what to show. */
function LinesSettings({ kind, ...props }: AppEmailBlockPanelProps & { kind: "numbers" | "send-us" }) {
  const { blockId, content, onChange } = props
  const editor = useNewsletterEditor()
  const boxRef = React.useRef<HTMLDivElement>(null)
  const id = React.useId()
  const now = readBlockContent(kind, content)
  const set = (part: Partial<BlockContents["numbers"]> | Partial<BlockContents["send-us"]>) =>
    onChange((stored) => asContent({ ...readBlockContent(kind, stored), ...part } as BlockContents[NewsletterBlock]))
  const draft = editor?.kind === "draft" ? editor : null
  const show = now.show as Record<string, boolean>
  const ticks: { key: string; label: string }[] =
    kind === "numbers" ? NUMBER_KEYS.map((key) => ({ key, label: NUMBER_LABELS[key].tick })) : SEND_US_KEYS.map((key) => ({ key, label: SEND_US_LABELS[key] }))
  return (
    <BlockBox kind={kind} boxRef={boxRef} {...props}>
      {draft ? (
        <div className="flex">
          <DraftButton icon={<RefreshCwIcon />} busy={draft.busy.has(blockId)} onClick={() => void draft.fillAgain(blockId)}>
            Fill again
          </DraftButton>
        </div>
      ) : null}
      <TextRow id={`${id}-heading`} label="Heading" value={now.heading} max={BLOCK_LIMITS.heading} onChange={(heading) => set({ heading })} />
      <div className="grid gap-3">
        <span className="flex items-center gap-1.5">
          <FieldLabel>What to show</FieldLabel>
          <InfoTip about="What to show" tip={kind === "numbers" ? "A count of zero is left out." : "A form that is switched off on the site is left out."} />
        </span>
        {ticks.map(({ key, label }) => (
          <SwitchField key={key} id={`${id}-${key}`} label={label} checked={Boolean(show[key])} onChange={(on) => set({ show: { ...show, [key]: on } as never })} />
        ))}
      </div>
      <LookFields id={id} space={now.space} background={now.background} set={set} />
    </BlockBox>
  )
}
