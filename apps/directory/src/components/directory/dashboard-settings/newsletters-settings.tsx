import * as React from "react"
import { BanIcon, BotIcon, HeadingIcon, MailPlusIcon, MessageSquareTextIcon, PenLineIcon, RepeatIcon, SparklesIcon, TextQuoteIcon, UserPenIcon, WalletIcon, XIcon } from "lucide-react"

import { SignUpBoxRow, TimeZoneRow, TypedRow } from "@/components/directory/dashboard-settings/shared-rows"
import { SettingRows, SettingToggles, useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { ModelSelect } from "@/components/newsletters/model-select"
import { TryPrompt } from "@/components/newsletters/try-prompt"
import { MenuBand, MenuBoxRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { ChangesLine, LimitedField, SettingView } from "@/components/shared/notes/setting-view"
import { Badge } from "@/components/ui/badge"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { SiteSettings } from "@/lib/api/directory/site-settings"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { tryNewsletterPrompt } from "@/lib/api/newsletters/open-draft"
import { saveNewsletterSettingsPart } from "@/lib/api/newsletters/settings"
import { plural } from "@/lib/format/plural"
import { useFormAutoSave, type SaveState } from "@/lib/hooks/use-auto-save"
import { focusRing } from "@/lib/layout/focus-ring"
import {
  BOX_LABELS,
  BOX_PLACES,
  cleanBannedWords,
  modelLabel,
  NEWSLETTER_DEFAULTS,
  NEWSLETTER_LIMITS,
  PROMPT_KEYS,
  PROMPT_LABELS,
  readModel,
  STARTING_PROMPTS,
  type NewsletterSettingsPatch,
  type PromptKey,
} from "@/lib/newsletters/settings"
import { cn } from "@/lib/utils"

/** The rows of the Newsletters dashboard's ⋮ (task polish/41, Ask 2). */

type Row = { settings: SiteSettings }

/** Saves some of the newsletters' answers for a form that says itself when it is refused. */
function useNewsletterSave() {
  const { save } = useSiteSettings()
  return (patch: NewsletterSettingsPatch) => save({ newsletters: patch }, () => saveNewsletterSettingsPart(patch))
}

export function NewslettersSettings() {
  return (
    <SettingRows>
      {(settings) => (
        <>
          <TimeZoneRow />
          <NeverRepeatRow settings={settings} />
          <WhoRow settings={settings} />
        </>
      )}
    </SettingRows>
  )
}

export function NewslettersToggles() {
  return (
    <SettingToggles>
      {(settings) => (
        <>
          <MenuBand storageId="newsletters-the-ai" icon={<SparklesIcon />} title="The AI">
            <ModelRow settings={settings} />
            {PROMPT_KEYS.map((prompt) => (
              <PromptRow key={prompt} prompt={prompt} settings={settings} />
            ))}
            <BannedRow settings={settings} />
            <CapRow settings={settings} />
          </MenuBand>
          <MenuBand
            storageId="newsletters-sign-up-boxes"
            icon={<MailPlusIcon />}
            title="Sign-up boxes"
            tip="Where visitors can join the newsletter. The home page's box is a home page row called Newsletter sign-up."
          >
            {BOX_PLACES.map((place) => (
              <SignUpBoxRow key={place} id={`box-${place}`} place={place} label={BOX_LABELS[place]} />
            ))}
          </MenuBand>
        </>
      )}
    </SettingToggles>
  )
}

function NeverRepeatRow({ settings }: Row) {
  const save = useNewsletterSave()
  const { neverRepeat } = settings.newsletters
  return (
    <TypedRow
      id="never-repeat"
      icon={<RepeatIcon />}
      label="Never repeat"
      value={neverRepeat ? `${neverRepeat} ${plural(neverRepeat, "newsletter")}` : "Off"}
      empty={!neverRepeat}
      field={{
        name: "Newsletters a place is left out of",
        hint: "After a place was in a newsletter that was sent, new drafts leave it out this many times. 0 lets it come back in the very next one. Skipped and unsent drafts don't count, and Put in the next newsletter overrules it.",
        saved: String(neverRepeat),
        read: (typed) => {
          const count = Number(typed)
          return typed.trim() && Number.isInteger(count) && count >= 0 && count <= NEWSLETTER_LIMITS.neverRepeat
            ? { value: count }
            : { wrong: `It has to be a whole number from 0 to ${NEWSLETTER_LIMITS.neverRepeat}.` }
        },
        numeric: true,
        onSave: (count: number) => save({ neverRepeat: count }),
        message: getNewsletterErrorMessage,
      }}
    />
  )
}

function WhoRow({ settings }: Row) {
  const { businessName, address } = settings.newsletters
  const missing = !businessName || !address
  return (
    <MenuViewRow
      id="who"
      icon={<UserPenIcon />}
      label="Who is writing"
      value={!missing ? businessName : businessName ? "Needs an address" : address ? "Needs a name" : "Not filled in"}
      missing={missing}
      view={(leave) => <WhoView settings={settings} onLeave={leave} />}
    />
  )
}

function WhoView({ settings, onLeave }: Row & { onLeave: () => void }) {
  const save = useNewsletterSave()
  const [draft, setDraft] = React.useState({ businessName: settings.newsletters.businessName, address: settings.newsletters.address })
  const { state } = useFormAutoSave({
    value: draft,
    ready: true,
    save: (typed) => save({ businessName: typed.businessName.trim(), address: typed.address.trim() }),
    describeError: getNewsletterErrorMessage,
  })
  return (
    <SettingView
      title="Who is writing"
      tip="Both are printed at the foot of every newsletter. Review and send stays shut without them."
      state={state}
      onLeave={onLeave}
    >
      <LimitedField id="newsletters-business" label="Business name" value={draft.businessName} max={NEWSLETTER_LIMITS.businessName}>
        <Input
          id="newsletters-business"
          autoComplete="off"
          maxLength={NEWSLETTER_LIMITS.businessName}
          placeholder={settings.about.siteName}
          value={draft.businessName}
          onChange={(event) => setDraft({ ...draft, businessName: event.target.value })}
        />
      </LimitedField>
      <LimitedField
        id="newsletters-address"
        label="Mailing address"
        tip="A street address or a post office box where mail reaches you."
        value={draft.address}
        max={NEWSLETTER_LIMITS.address}
      >
        <Input
          id="newsletters-address"
          autoComplete="off"
          maxLength={NEWSLETTER_LIMITS.address}
          placeholder="100 Queen St W, Toronto, ON M5H 2N2"
          value={draft.address}
          onChange={(event) => setDraft({ ...draft, address: event.target.value })}
        />
      </LimitedField>
    </SettingView>
  )
}

function ModelRow({ settings }: Row) {
  const { model } = settings.newsletters
  const provider = readModel(model)?.provider
  const needsKey = Boolean(provider) && !settings.about.aiKeys.includes(provider!)
  return (
    <MenuViewRow
      id="model"
      icon={<BotIcon />}
      label="Model"
      value={needsKey ? "Needs a key" : modelLabel(model)}
      missing={needsKey}
      view={(leave) => <ModelView settings={settings} onLeave={leave} />}
    />
  )
}

function ModelView({ settings, onLeave }: Row & { onLeave: () => void }) {
  const save = useNewsletterSave()
  const [model, setModel] = React.useState(settings.newsletters.model)
  const { state } = useFormAutoSave({ value: model, ready: true, save: (picked) => save({ model: picked }), describeError: getNewsletterErrorMessage, delay: 0 })
  return (
    <SettingView title="Model" state={state} onLeave={onLeave}>
      <div className="grid gap-1.5">
        <FieldLabel htmlFor="newsletters-model" hint="It writes the first draft of a newsletter from what is on the site. A block can name a model of its own, behind its gear.">
          The model that writes
        </FieldLabel>
        <ModelSelect id="newsletters-model" value={model} onChange={setModel} />
      </div>
    </SettingView>
  )
}

/** The four prompts' names on the ⋮, where there is room for two words. */
const PROMPT_ROWS: Record<PromptKey, { label: string; icon: React.ReactNode }> = {
  main: { label: "Main prompt", icon: <PenLineIcon /> },
  intro: { label: "Intro prompt", icon: <TextQuoteIcon /> },
  subject: { label: "Subject prompt", icon: <HeadingIcon /> },
  line: { label: "Place prompt", icon: <MessageSquareTextIcon /> },
}

/** One prompt, in a wider box than any other setting's, because it can be 4,000 letters (Part 9). */
function PromptRow({ prompt, settings }: Row & { prompt: PromptKey }) {
  const own = settings.newsletters.prompts[prompt] !== STARTING_PROMPTS[prompt]
  return (
    <MenuBoxRow id={`prompt-${prompt}`} {...PROMPT_ROWS[prompt]} value={own ? "Set" : "Starting words"} empty={!own} wide="writing">
      <PromptBox prompt={prompt} saved={settings.newsletters.prompts[prompt]} />
    </MenuBoxRow>
  )
}

function PromptBox({ prompt, saved }: { prompt: PromptKey; saved: string }) {
  const { retry } = useSiteSettings()
  const save = useNewsletterSave()
  const [typed, setTyped] = React.useState(saved)
  const { state } = useFormAutoSave({
    value: typed,
    ready: true,
    save: (words) => save({ prompts: { [prompt]: words.trim() } }),
    describeError: getNewsletterErrorMessage,
  })
  const id = `newsletters-prompt-${prompt}`
  const label = PROMPT_LABELS[prompt]
  const start = STARTING_PROMPTS[prompt]
  return (
    <>
      <LimitedField id={id} label={label} value={typed} max={NEWSLETTER_LIMITS.prompt} onPutBack={typed.trim() === start ? undefined : () => setTyped(start)}>
        <Textarea
          id={id}
          autoFocus
          className="max-h-[50dvh] min-h-48 resize-none"
          maxLength={NEWSLETTER_LIMITS.prompt}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </LimitedField>
      {/* What the AI cost this month is read again after a try. */}
      <TryPrompt about={label} ask={() => tryNewsletterPrompt({ prompt, text: typed }).finally(retry)} />
      <ChangesLine state={state} className="border-t pt-3" />
    </>
  )
}

const sameWords = (one: readonly string[], other: readonly string[]) => one.length === other.length && one.every((word) => other.includes(word))

function BannedRow({ settings }: Row) {
  const { banned } = settings.newsletters
  return (
    <MenuViewRow
      id="banned"
      icon={<BanIcon />}
      label="Banned words"
      value={banned.length ? `${banned.length} ${plural(banned.length, "word")}` : "None"}
      empty={!banned.length}
      view={(leave) => <BannedView banned={banned} onLeave={leave} />}
    />
  )
}

/** The words the AI is told to leave out, and that are marked in a draft. */
function BannedView({ banned, onLeave }: { banned: string[]; onLeave: () => void }) {
  const { change } = useSiteSettings()
  const [typed, setTyped] = React.useState("")
  const [state, setState] = React.useState<SaveState>("saved")
  const commit = (next: string[]) => {
    setState("saving")
    void change({ newsletters: { banned: next } }, () => saveNewsletterSettingsPart({ banned: next }), getNewsletterErrorMessage).then((saved) =>
      setState(saved ? "saved" : "failed")
    )
  }
  const add = () => {
    // A list pasted with commas or on lines of its own goes in whole.
    const next = cleanBannedWords([...banned, ...typed.split(/[,\n]/)])
    setTyped("")
    if (next.length !== banned.length) commit(next)
  }
  const leave = () => {
    add()
    onLeave()
  }
  return (
    <SettingView
      title="Banned words"
      tip="The AI is told to leave these out, and one that slips through is marked in the draft. A word inside a place's real name is let through."
      state={state}
      onLeave={leave}
    >
      <LimitedField
        id="newsletters-banned"
        label="Words"
        value={typed}
        onPutBack={sameWords(banned, NEWSLETTER_DEFAULTS.banned) ? undefined : () => commit([...NEWSLETTER_DEFAULTS.banned])}
      >
        <Input
          id="newsletters-banned"
          autoComplete="off"
          placeholder="Type a word, then Enter"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !typed.trim()) return
            event.preventDefault()
            add()
          }}
        />
      </LimitedField>
      <div className="flex flex-wrap gap-1">
        {banned.map((word) => (
          <Badge key={word} variant="outline" className="max-w-full gap-1 pr-0.5">
            <span className="truncate">{word}</span>
            <button
              type="button"
              aria-label={`Allow ${word}`}
              onClick={() => commit(banned.filter((each) => each !== word))}
              className={cn("flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground", focusRing)}
            >
              <XIcon className="size-3" />
            </button>
          </Badge>
        ))}
      </div>
    </SettingView>
  )
}

/** The month's cap in dollars. An empty box is no cap. */
function CapRow({ settings }: Row) {
  const save = useNewsletterSave()
  const { cap } = settings.newsletters
  return (
    <TypedRow
      id="cap"
      icon={<WalletIcon />}
      label="Monthly cap"
      value={cap === null ? "No cap" : `$${cap.toLocaleString("en-US")}`}
      empty={cap === null}
      field={{
        name: "The most the AI may cost in a month",
        hint: "Every newsletter question to the AI counts, with rewrites and tries. At the cap, drafts use the site's own words. Leave it empty for no cap.",
        saved: cap === null ? "" : String(cap),
        read: (typed) => {
          const text = typed.trim().replace(/^\$/, "").replaceAll(",", "")
          if (!text) return { value: null }
          return /^\d+(?:\.\d{1,2})?$/.test(text) && Number(text) <= NEWSLETTER_LIMITS.cap
            ? { value: Number(text) }
            : { wrong: `It has to be an amount from 0 to ${NEWSLETTER_LIMITS.cap.toLocaleString("en-US")}, such as 25.` }
        },
        placeholder: "No cap",
        sign: "$",
        numeric: true,
        onSave: (dollars: number | null) => save({ cap: dollars }),
        message: getNewsletterErrorMessage,
        children: <p className="text-sm text-muted-foreground">${(settings.about.spentCents / 100).toFixed(2)} used this month.</p>,
      }}
    />
  )
}
