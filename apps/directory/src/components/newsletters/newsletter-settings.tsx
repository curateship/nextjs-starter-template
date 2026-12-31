import * as React from "react"
import { Undo2Icon, XIcon } from "lucide-react"

import { ModelSelect } from "@/components/newsletters/model-select"
import { TryPrompt } from "@/components/newsletters/try-prompt"
import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { SettingsSwitchRow } from "@/components/settings/settings-switch-row"
import { CharacterCount } from "@/components/shared/character-count"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CardGroup } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { NumberField } from "@/components/ui/number-field"
import { Textarea } from "@/components/ui/textarea"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { tryNewsletterPrompt } from "@/lib/api/newsletters/open-draft"
import { loadNewsletterSettings, saveNewsletterSettingsPart } from "@/lib/api/newsletters/settings"
import { useLoad } from "@/lib/hooks/use-load"
import {
  BOX_LABELS,
  BOX_PLACES,
  cleanBannedWords,
  NEWSLETTER_DEFAULTS,
  NEWSLETTER_LIMITS,
  PROMPT_KEYS,
  PROMPT_LABELS,
  STARTING_PROMPTS,
  withNewsletterAnswers,
  type NewsletterSettings as Settings,
  type NewsletterSettingsPatch,
  type PromptKey,
} from "@/lib/newsletters/settings"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Settings → Newsletters (task newsletters/01, Part 10): the AI, Never repeat,
 * who is writing and the sign-up boxes. Every answer saves itself, a typed one
 * when its box is left.
 */
export function NewsletterSettings() {
  const read = useLoad(loadNewsletterSettings, () => "The Newsletters settings could not be read.", { remember: "newsletter-settings" })
  const { setData, retry } = read
  // One save at a time, in the order they were made.
  const queue = React.useRef(Promise.resolve())

  const save = React.useCallback(
    (patch: NewsletterSettingsPatch) => {
      setData((current) => current && { ...current, settings: withNewsletterAnswers(current.settings, patch) })
      queue.current = queue.current.then(async () => {
        try {
          await saveNewsletterSettingsPart(patch)
        } catch (error) {
          showErrorToast(getNewsletterErrorMessage(error))
          // What is saved takes the place of what was refused.
          retry()
        }
      })
    },
    [setData, retry]
  )

  if (!read.data) return read.error ? <ErrorRow message={read.error} onRetry={read.retry} /> : null
  const { settings, spentCents, builtLine, canSend } = read.data
  return (
    <CardGroup>
      <CollapsibleSettingsCard
        storageId="newsletters-ai"
        title="The AI"
        description="It writes the first draft of a newsletter from what is on the site. The keys stay in Settings, AI."
        contentClassName="space-y-6"
      >
        <div className="grid gap-2">
          <FieldLabel htmlFor="newsletters-model" hint="A block can name a model of its own, in its cog.">
            The model that writes
          </FieldLabel>
          <ModelSelect id="newsletters-model" value={settings.model} onChange={(model) => save({ model })} />
        </div>
        {PROMPT_KEYS.map((key) => (
          <PromptField key={key} prompt={key} saved={settings.prompts[key]} onSave={(words) => save({ prompts: { [key]: words } })} onTried={retry} />
        ))}
        <BannedWords words={settings.banned} onChange={(banned) => save({ banned })} />
        <CapField settings={settings} spentCents={spentCents} onSave={(cap) => save({ cap })} />
      </CollapsibleSettingsCard>

      <CollapsibleSettingsCard
        storageId="newsletters-never-repeat"
        title="Never repeat"
        description="Leaves a place out of a new draft after it was in a newsletter that was sent. Skipped and unsent drafts don't count, and Put in the next newsletter overrules it."
      >
        <NumberField
          id="newsletters-never-repeat"
          label="How many newsletters a place is left out of"
          hint="0 lets a place come back in the very next one."
          className="max-w-xs"
          min={0}
          max={NEWSLETTER_LIMITS.neverRepeat}
          value={settings.neverRepeat}
          onChange={(neverRepeat) => save({ neverRepeat })}
        />
      </CollapsibleSettingsCard>

      <CollapsibleSettingsCard
        storageId="newsletters-who"
        title="Who is writing"
        description="Both are printed at the foot of every newsletter. Review and send stays shut without them."
        contentClassName="space-y-6"
      >
        <SavedText
          id="newsletters-business"
          label="Business name"
          placeholder="Eat Drink Toronto"
          max={NEWSLETTER_LIMITS.businessName}
          saved={settings.businessName}
          onSave={(businessName) => save({ businessName })}
        />
        <SavedText
          id="newsletters-address"
          label="Mailing address"
          hint="A street address or a post office box where mail reaches you."
          placeholder="100 Queen St W, Toronto, ON M5H 2N2"
          max={NEWSLETTER_LIMITS.address}
          saved={settings.address}
          onSave={(address) => save({ address })}
        />
      </CollapsibleSettingsCard>

      <CollapsibleSettingsCard
        storageId="newsletters-boxes"
        title="Sign-up boxes"
        description="Where visitors can join the newsletter. The home page's box is a home page row called Newsletter sign-up."
        contentClassName="space-y-6"
      >
        {canSend ? null : (
          <p className="text-sm text-muted-foreground">No box shows yet, because this site has no email sending set up and the confirm email could not go out.</p>
        )}
        {BOX_PLACES.map((place) => {
          const box = settings.boxes[place]
          const id = `newsletters-box-${place}`
          return (
            <div key={place} className="grid gap-3">
              <SettingsSwitchRow id={id} label={BOX_LABELS[place]} checked={box.on} onCheckedChange={(on) => save({ boxes: { [place]: { on } } })} />
              {box.on ? (
                <div className="grid gap-3 pl-11">
                  <SavedText
                    id={`${id}-heading`}
                    label="Heading"
                    placeholder={NEWSLETTER_DEFAULTS.boxes[place].heading}
                    max={NEWSLETTER_LIMITS.heading}
                    saved={box.heading}
                    // An empty one goes back to the words it started with.
                    onSave={(heading) => save({ boxes: { [place]: { heading: heading || NEWSLETTER_DEFAULTS.boxes[place].heading } } })}
                  />
                  <SavedText
                    id={`${id}-line`}
                    label="Line under it"
                    hint="Left empty, it is built from the blocks of the main template."
                    placeholder={builtLine}
                    max={NEWSLETTER_LIMITS.line}
                    saved={box.line}
                    onSave={(line) => save({ boxes: { [place]: { line } } })}
                  />
                </div>
              ) : null}
            </div>
          )
        })}
      </CollapsibleSettingsCard>
    </CardGroup>
  )
}

/** The typed words, saved when the box is left. A saved answer that changes elsewhere takes their place. */
function useLeftToSave(saved: string, onSave: (words: string) => void) {
  const [typed, setTyped] = React.useState(saved)
  const [was, setWas] = React.useState(saved)
  if (saved !== was) {
    setWas(saved)
    setTyped(saved)
  }
  return {
    typed,
    setTyped,
    leave: () => {
      const words = typed.trim()
      if (words !== typed) setTyped(words)
      if (words !== saved) onSave(words)
    },
  }
}

function SavedText({ id, label, hint, placeholder, max, saved, onSave }: { id: string; label: string; hint?: string; placeholder?: string; max: number; saved: string; onSave: (words: string) => void }) {
  const { typed, setTyped, leave } = useLeftToSave(saved, onSave)
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <Input
        id={id}
        autoComplete="off"
        maxLength={max}
        placeholder={placeholder}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={leave}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur()
        }}
      />
    </div>
  )
}

/** One of the four prompts, with the words it started with one click away (Parts 35 and 44). */
function PromptField({ prompt, saved, onSave, onTried }: { prompt: PromptKey; saved: string; onSave: (words: string) => void; onTried: () => void }) {
  const { typed, setTyped, leave } = useLeftToSave(saved, onSave)
  const id = `newsletters-prompt-${prompt}`
  const label = PROMPT_LABELS[prompt]
  const start = STARTING_PROMPTS[prompt]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <span className="flex items-center gap-2">
          {typed.trim() === start ? null : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Put back the starting words of ${label}`}
              onClick={() => {
                setTyped(start)
                onSave(start)
              }}
            >
              <Undo2Icon className="size-4" />
              Put back
            </Button>
          )}
          <CharacterCount value={typed} max={NEWSLETTER_LIMITS.prompt} />
        </span>
      </div>
      <Textarea id={id} rows={4} maxLength={NEWSLETTER_LIMITS.prompt} value={typed} onChange={(event) => setTyped(event.target.value)} onBlur={leave} />
      <TryPrompt about={label} ask={() => tryNewsletterPrompt({ prompt, text: typed }).finally(onTried)} />
    </div>
  )
}

/** The words the AI is told to leave out, and that are marked in a draft (Part 43). */
function BannedWords({ words, onChange }: { words: string[]; onChange: (words: string[]) => void }) {
  const [typed, setTyped] = React.useState("")
  const add = () => {
    // A list pasted with commas or on lines of its own goes in whole.
    const more = typed.split(/[,\n]/)
    setTyped("")
    const next = cleanBannedWords([...words, ...more])
    if (next.length !== words.length) onChange(next)
  }
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor="newsletters-banned" hint="The AI is told to leave these out, and one that slips through is marked in the draft. A word inside a place's real name is let through.">
        Banned words
      </FieldLabel>
      <div className="flex min-h-8 flex-wrap items-center gap-1 rounded-lg border border-input bg-background px-1.5 py-1 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30">
        {words.map((word) => (
          <Badge key={word} variant="outline" className="max-w-48 gap-1 pr-0.5">
            <span className="truncate">{word}</span>
            <button
              type="button"
              aria-label={`Allow ${word}`}
              onClick={() => onChange(words.filter((each) => each !== word))}
              className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <XIcon className="size-3" />
            </button>
          </Badge>
        ))}
        <input
          id="newsletters-banned"
          value={typed}
          autoComplete="off"
          placeholder="Type a word, then Enter"
          className="h-6 min-w-40 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
          onChange={(event) => setTyped(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return
            event.preventDefault()
            add()
          }}
        />
      </div>
    </div>
  )
}

/** The month's cap in dollars. An empty box is no cap (Part 46). */
function CapField({ settings, spentCents, onSave }: { settings: Settings; spentCents: number; onSave: (cap: number | null) => void }) {
  const { typed, setTyped, leave } = useLeftToSave(settings.cap === null ? "" : String(settings.cap), (words) => onSave(words ? Number(words) : null))
  const wrong = Boolean(typed.trim()) && !(Number(typed) >= 0 && Number(typed) <= NEWSLETTER_LIMITS.cap)
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor="newsletters-cap" hint="Every newsletter question to the AI counts, with rewrites and tries. At the cap, drafts use the site's own words. Leave it empty for no cap.">
        The most the AI may cost in a month
      </FieldLabel>
      <div className="flex items-center gap-3">
        <div className="relative w-28">
          <span aria-hidden className="absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
            $
          </span>
          <Input
            id="newsletters-cap"
            inputMode="decimal"
            autoComplete="off"
            className="pl-6"
            placeholder="No cap"
            value={typed}
            aria-invalid={wrong || undefined}
            aria-describedby="newsletters-cap-spent"
            onChange={(event) => setTyped(event.target.value.replace(/[^\d.]/g, ""))}
            onBlur={() => (wrong ? showErrorToast(`Type an amount from 0 to ${NEWSLETTER_LIMITS.cap.toLocaleString()}.`) : leave())}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
            }}
          />
        </div>
        <span id="newsletters-cap-spent" className="text-sm text-muted-foreground">
          ${(spentCents / 100).toFixed(2)} used this month
        </span>
      </div>
    </div>
  )
}
