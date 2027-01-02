import * as React from "react"
import { ClockIcon, GlobeIcon, HeadingIcon, MailPlusIcon } from "lucide-react"

import { useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { BoxProblem } from "@/components/shared/box-problem"
import { MenuBoxRow, MenuChoiceRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { ChangesLine, LimitedField, SettingView, TickField } from "@/components/shared/notes/setting-view"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { getPageVisibilityErrorMessage, savePageVisibility } from "@/lib/api/content/pages"
import { getDirectorySettingsErrorMessage, saveTimeZone } from "@/lib/api/directory/settings"
import { savePublicPageWords } from "@/lib/api/directory/site-settings"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import { saveNewsletterSettingsPart } from "@/lib/api/newsletters/settings"
import {
  PAGE_INTRO_MAX,
  PAGE_TITLE_MAX,
  shownPageWords,
  startingPageWords,
  type DashboardPagePath,
  type WordedPage,
} from "@/lib/directory/page-words"
import { timeZoneChoices, timeZoneLabel, zoneChoiceText } from "@/lib/events/event-time"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { NEWSLETTER_DEFAULTS, NEWSLETTER_LIMITS, type BoxPlace } from "@/lib/newsletters/settings"
import { isPageVisibility, PAGE_VISIBILITIES, PAGE_VISIBILITY_LABELS } from "@/lib/pages/page-visibility"

/** The rows more than one dashboard's ⋮ has (task polish/41, Parts 5, 10, 16 and 22). The same answer shows in each. */

/** Who can see the dashboard's public page: the same switch as in Admin, Pages. */
export function PageRow({ path, name }: { path: DashboardPagePath; name: string }) {
  const { data, change } = useSiteSettings()
  if (!data) return null
  const now = data.pages[path]
  return (
    <MenuChoiceRow
      id="page"
      icon={<GlobeIcon />}
      label="Page"
      tip={`Who can see the ${name} page. It is the same switch as in Admin, Pages.`}
      value={PAGE_VISIBILITY_LABELS[now]}
      empty={now === "off"}
      options={PAGE_VISIBILITIES.map((value) => ({ value, label: PAGE_VISIBILITY_LABELS[value] }))}
      selected={now}
      onPick={(visibility) => {
        if (isPageVisibility(visibility))
          void change({ pages: { [path]: visibility } }, () => savePageVisibility({ path, visibility }), getPageVisibilityErrorMessage)
      }}
    />
  )
}

/** The whole site's time zone. It asks first, because one wrong pick moves every event. */
export function TimeZoneRow() {
  const { data, change } = useSiteSettings()
  const now = data?.directory.timeZone
  const options = React.useMemo(() => (now ? timeZoneChoices(now).map((value) => ({ value, label: zoneChoiceText(value) })) : []), [now])
  if (!now) return null
  return (
    <MenuChoiceRow
      id="time-zone"
      icon={<ClockIcon />}
      label="Time zone"
      tip="The whole site's: events, deals, jobs, posts, properties, City tracker and newsletters all read their days and times in it."
      value={timeZoneLabel(now)}
      options={options}
      selected={now}
      searchLabel="Find a city or a zone"
      noMatch="No time zone by that name."
      ask={(zone) => ({
        title: `Change to ${zoneChoiceText(zone)}?`,
        description:
          "Every event and deal keeps the day and time written on it, and that time is read in the new zone. It also moves when each one counts as over, and when anything set for a time goes out. This is for the whole site.",
        confirmLabel: "Change the time zone",
      })}
      onPick={(timeZone) => void change({ directory: { timeZone } }, () => saveTimeZone(timeZone))}
    />
  )
}

/** A public page's title and the line under it (Part 22). Empty ones are the starting words. */
export function PageWordsRow({ id = "title", page, label = "Title and intro", tip }: { id?: string; page: WordedPage; label?: string; tip?: string }) {
  const { data } = useSiteSettings()
  if (!data) return null
  return (
    <MenuViewRow
      id={id}
      icon={<HeadingIcon />}
      label={label}
      value={shownPageWords(page, data.words[page], data.about.siteName).title || "None"}
      view={(leave) => <PageWordsView page={page} title={label} tip={tip} onLeave={leave} />}
    />
  )
}

function PageWordsView({ page, title, tip, onLeave }: { page: WordedPage; title: string; tip?: string; onLeave: () => void }) {
  const { data, save } = useSiteSettings()
  const start = startingPageWords(page, data?.about.siteName ?? "")
  const [draft, setDraft] = React.useState(() => data?.words[page] ?? { title: "", intro: "" })
  const { state } = useFormAutoSave({
    value: draft,
    ready: true,
    save: (typed) => {
      const words = { title: typed.title.trim(), intro: typed.intro.trim() }
      return save({ words: { [page]: words } }, () => savePublicPageWords(page, words))
    },
    describeError: getDirectorySettingsErrorMessage,
  })
  return (
    <SettingView
      title={title}
      tip={tip ?? "The title is also the page's name on Google and in the browser's tab. The page's address stays as it is."}
      state={state}
      onLeave={onLeave}
    >
      <LimitedField
        id={`${page}-title`}
        label="Title"
        value={draft.title}
        max={PAGE_TITLE_MAX}
        onPutBack={draft.title.trim() && draft.title.trim() !== start.title ? () => setDraft({ ...draft, title: "" }) : undefined}
      >
        <Input
          id={`${page}-title`}
          maxLength={PAGE_TITLE_MAX}
          placeholder={start.title || "None"}
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
        />
      </LimitedField>
      <LimitedField
        id={`${page}-intro`}
        label="Line under it"
        value={draft.intro}
        max={PAGE_INTRO_MAX}
        onPutBack={start.intro && draft.intro.trim() && draft.intro.trim() !== start.intro ? () => setDraft({ ...draft, intro: "" }) : undefined}
      >
        <WrappingBox
          id={`${page}-intro`}
          max={PAGE_INTRO_MAX}
          placeholder={start.intro || "None"}
          value={draft.intro}
          onChange={(intro) => setDraft({ ...draft, intro })}
        />
      </LimitedField>
    </SettingView>
  )
}

/** A few lines of text that Enter never breaks, because the page prints them as one. */
export function WrappingBox({
  id,
  max,
  placeholder,
  value,
  rows = 3,
  onChange,
}: {
  id: string
  max: number
  placeholder?: string
  value: string
  rows?: number
  onChange: (value: string) => void
}) {
  return (
    <Textarea
      id={id}
      rows={rows}
      className="resize-none"
      maxLength={max}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\n/g, " "))}
    />
  )
}

/** One place's newsletter sign-up box: on or off, its heading and its line. Newsletters' ⋮ has every one of them. */
export function SignUpBoxRow({ id = "sign-up-box", place, label = "Sign-up box" }: { id?: string; place: BoxPlace; label?: string }) {
  const { data } = useSiteSettings()
  if (!data) return null
  const { on } = data.newsletters.boxes[place]
  const needsEmail = on && !data.about.canSend
  return (
    <MenuViewRow
      id={id}
      icon={<MailPlusIcon />}
      label={label}
      value={needsEmail ? "Needs email sending" : on ? "On" : "Off"}
      empty={!on}
      missing={needsEmail}
      view={(leave) => <SignUpBoxView place={place} title={label} onLeave={leave} />}
    />
  )
}

function SignUpBoxView({ place, title, onLeave }: { place: BoxPlace; title: string; onLeave: () => void }) {
  const { data, save } = useSiteSettings()
  const start = NEWSLETTER_DEFAULTS.boxes[place].heading
  const [draft, setDraft] = React.useState(() => data?.newsletters.boxes[place] ?? NEWSLETTER_DEFAULTS.boxes[place])
  const { state } = useFormAutoSave({
    value: draft,
    ready: true,
    save: (typed) => {
      const box = { on: typed.on, heading: typed.heading.trim() || start, line: typed.line.trim() }
      return save({ newsletters: { boxes: { [place]: box } } }, () => saveNewsletterSettingsPart({ boxes: { [place]: box } }))
    },
    describeError: getNewsletterErrorMessage,
  })
  return (
    <SettingView title={title} tip="Where a visitor joins the newsletter. It is the same box as in Newsletters' ⋮." state={state} onLeave={onLeave}>
      <TickField id={`box-${place}-on`} checked={draft.on} onChange={(on) => setDraft({ ...draft, on })}>
        Show the newsletter sign-up box
      </TickField>
      {data?.about.canSend ? null : (
        <p className="text-sm text-amber-700 dark:text-amber-300">
          No box shows yet. This site has no email sending set up, so the confirm email could not go out. It is in Settings, Email.
        </p>
      )}
      <LimitedField
        id={`box-${place}-heading`}
        label="Heading"
        value={draft.heading}
        max={NEWSLETTER_LIMITS.heading}
        onPutBack={draft.heading.trim() && draft.heading.trim() !== start ? () => setDraft({ ...draft, heading: start }) : undefined}
      >
        <Input
          id={`box-${place}-heading`}
          maxLength={NEWSLETTER_LIMITS.heading}
          placeholder={start}
          value={draft.heading}
          onChange={(event) => setDraft({ ...draft, heading: event.target.value })}
        />
      </LimitedField>
      <LimitedField
        id={`box-${place}-line`}
        label="Line under it"
        tip="Left empty, it is built from the blocks of the main template."
        value={draft.line}
        max={NEWSLETTER_LIMITS.line}
        onPutBack={draft.line.trim() ? () => setDraft({ ...draft, line: "" }) : undefined}
      >
        <WrappingBox
          id={`box-${place}-line`}
          max={NEWSLETTER_LIMITS.line}
          placeholder={data?.about.builtLine}
          value={draft.line}
          onChange={(line) => setDraft({ ...draft, line })}
        />
      </LimitedField>
    </SettingView>
  )
}

/** What a typed answer reads as: the value to save, or what is wrong with it. */
export type Typed<Value> = { value: Value } | { wrong: string }

/**
 * A row with one thing to type, such as a city or a monthly cap. It saves as it
 * is typed, and a wrong one says why under its box and isn't saved (Part 40).
 */
export function TypedRow<Value>({
  id,
  icon,
  label,
  tip,
  value,
  empty,
  field,
}: {
  id: string
  icon: React.ReactNode
  label: string
  tip?: string
  value: string
  empty?: boolean
  field: Omit<React.ComponentProps<typeof TypedField<Value>>, "id" | "onDone">
}) {
  return (
    <MenuBoxRow id={id} icon={icon} label={label} tip={tip} value={value} empty={empty}>
      {(close) => <TypedField {...field} id={`${id}-box`} onDone={close} />}
    </MenuBoxRow>
  )
}

function TypedField<Value>({
  id,
  name,
  hint,
  saved,
  read,
  placeholder,
  sign,
  numeric = false,
  max,
  onSave,
  message,
  onDone,
  children,
}: {
  id: string
  /** The whole name of it, over the box. */
  name: string
  hint?: string
  /** The saved answer as it is typed. */
  saved: string
  read: (typed: string) => Typed<Value>
  placeholder?: string
  /** "$" inside the box, before what is typed. */
  sign?: string
  numeric?: boolean
  max?: number
  onSave: (value: Value) => Promise<unknown>
  message: (error: unknown) => string
  onDone: () => void
  /** A line under the box. */
  children?: React.ReactNode
}) {
  const [typed, setTyped] = React.useState(saved)
  const [left, setLeft] = React.useState(false)
  const answer = read(typed)
  const wrong = "wrong" in answer ? answer.wrong : null
  const { state } = useFormAutoSave({
    value: typed,
    ready: !wrong,
    save: async (words) => {
      const next = read(words)
      if ("value" in next) await onSave(next.value)
    },
    describeError: message,
  })
  // Said once the typing stops or the box is left, never halfway through a number.
  const problem = wrong && (left || typeof state === "object") ? wrong : undefined
  return (
    <>
      <div className="grid gap-1.5">
        <CheckedBox
          id={id}
          name={name}
          hint={hint}
          sign={sign}
          numeric={numeric}
          max={max}
          placeholder={placeholder}
          autoFocus
          value={typed}
          problem={problem}
          onChange={setTyped}
          onLeave={() => setLeft(true)}
          onEnter={() => {
            setLeft(true)
            if (!wrong) onDone()
          }}
        />
        {children}
      </div>
      <ChangesLine state={state} className="border-t pt-3" />
    </>
  )
}

/** One box whose answer can be wrong: its name, the sign of a price inside it, and the reason under it. */
export function CheckedBox({
  id,
  name,
  hint,
  sign,
  numeric = false,
  max,
  placeholder,
  autoFocus,
  value,
  problem,
  onChange,
  onLeave,
  onEnter,
}: {
  id: string
  name: string
  hint?: string
  /** "$" inside the box, before what is typed. */
  sign?: string
  numeric?: boolean
  max?: number
  placeholder?: string
  autoFocus?: boolean
  value: string
  problem?: string
  onChange: (value: string) => void
  onLeave: () => void
  /** Left out inside a view, whose own Enter leaves it. */
  onEnter?: () => void
}) {
  return (
    <div className="grid gap-1.5">
      <FieldLabel htmlFor={id} hint={hint}>
        {name}
      </FieldLabel>
      <div className="relative">
        {sign ? (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
            {sign}
          </span>
        ) : null}
        <Input
          id={id}
          autoFocus={autoFocus}
          autoComplete="off"
          inputMode={numeric ? "decimal" : undefined}
          maxLength={max}
          style={sign ? { paddingLeft: `${1 + sign.length * 0.6}rem` } : undefined}
          placeholder={placeholder}
          value={value}
          aria-invalid={Boolean(problem) || undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onLeave}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !onEnter) return
            event.preventDefault()
            onEnter()
          }}
        />
      </div>
      <BoxProblem id={id} words={problem} />
    </div>
  )
}
