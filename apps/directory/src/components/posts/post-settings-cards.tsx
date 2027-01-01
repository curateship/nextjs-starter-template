import * as React from "react"

import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { SettingsSwitchRow } from "@/components/settings/settings-switch-row"
import { CharacterCount } from "@/components/shared/character-count"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { loadPostSettings, savePostLook } from "@/lib/api/posts/setup"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import {
  DEFAULT_POSTS_PAGE_NAME,
  POST_EXTRA_LABELS,
  POST_EXTRAS,
  POST_LOOK_LABELS,
  POST_LOOKS,
  POSTS_PAGE_LINE_MAX,
  POSTS_PAGE_NAME_MAX,
  readPostLook,
  type PostSettings,
} from "@/lib/posts/post-settings"

type Patch = Parameters<typeof savePostLook>[0]

/**
 * Settings → Directory's two cards about posts (task posts/01, Parts 39, 49,
 * 52, 53 and 62): the lists of posts, and a post's own page. Everything saves
 * as it is changed, and goes back to what it was when the save is refused.
 */
export function PostSettingsCards({ cover }: { cover: React.ReactNode }) {
  const [settings, setSettings] = React.useState<PostSettings | null>(null)
  const read = useLoad(loadPostSettings, getPostErrorMessage, { onLoad: setSettings })
  const [run] = useAsyncAction(getPostErrorMessage)
  // One at a time and in order, so two switches flipped quickly both hold.
  const queue = React.useRef<Promise<unknown>>(Promise.resolve())

  const change = (patch: Patch) => {
    if (!settings) return
    const before = settings
    setSettings({ ...settings, ...patch, extras: { ...settings.extras, ...patch.extras } })
    queue.current = queue.current.then(async () => {
      if (await run(async () => void (await savePostLook(patch)))) return
      // Only what this change touched goes back, not one made after it.
      setSettings((now) => {
        if (!now) return now
        const undone = Object.fromEntries(
          Object.keys(patch).map((key) => [key, before[key as keyof PostSettings]])
        ) as Partial<PostSettings>
        const extras = Object.fromEntries(
          Object.keys(patch.extras ?? {}).map((key) => [key, before.extras[key as keyof PostSettings["extras"]]])
        )
        return { ...now, ...undone, extras: { ...now.extras, ...extras } }
      })
    })
  }

  const waiting = read.error ? (
    <ErrorRow message={read.error} onRetry={read.retry} />
  ) : settings ? null : (
    <LoadingRow label="Loading how posts look…" />
  )

  return (
    <>
      <CollapsibleSettingsCard
        storageId="directory-posts-page"
        title="Posts page"
        description="The page that lists your posts, and how posts look wherever they are listed."
        contentClassName="space-y-6"
      >
        {settings ? <PostsPageFields settings={settings} onChange={change} /> : waiting}
      </CollapsibleSettingsCard>

      <CollapsibleSettingsCard
        storageId="directory-post-pages"
        title="Post pages"
        description="The page a visitor sees when they open a post."
        contentClassName="space-y-6"
      >
        {cover}
        {settings
          ? POST_EXTRAS.map((extra) => (
              <SettingsSwitchRow
                key={extra}
                id={`directory-post-${extra}`}
                checked={settings.extras[extra]}
                label={POST_EXTRA_LABELS[extra].label}
                hint={POST_EXTRA_LABELS[extra].hint}
                onCheckedChange={(on) => change({ extras: { [extra]: on } })}
              />
            ))
          : waiting}
      </CollapsibleSettingsCard>
    </>
  )
}

function PostsPageFields({ settings, onChange }: { settings: PostSettings; onChange: (patch: Patch) => void }) {
  const [name, setName] = React.useState(settings.pageName)
  const [line, setLine] = React.useState(settings.pageLine)
  return (
    <>
      <div className="grid gap-2">
        <FieldLabel
          htmlFor="directory-posts-name"
          hint="What the page is called, such as Stories. Its address stays /posts, and the admin still says Posts."
        >
          Name
        </FieldLabel>
        <Input
          id="directory-posts-name"
          value={name}
          maxLength={POSTS_PAGE_NAME_MAX}
          placeholder={DEFAULT_POSTS_PAGE_NAME}
          className="max-w-md"
          onChange={(event) => setName(event.target.value)}
          onBlur={() => {
            const pageName = name.trim()
            setName(pageName)
            if (pageName !== settings.pageName) onChange({ pageName })
          }}
        />
        <CharacterCount value={name} max={POSTS_PAGE_NAME_MAX} />
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor="directory-posts-line" hint="One line under the name. Empty shows none.">
          Line under the name
        </FieldLabel>
        <Input
          id="directory-posts-line"
          value={line}
          maxLength={POSTS_PAGE_LINE_MAX}
          className="max-w-xl"
          onChange={(event) => setLine(event.target.value)}
          onBlur={() => {
            const pageLine = line.trim()
            setLine(pageLine)
            if (pageLine !== settings.pageLine) onChange({ pageLine })
          }}
        />
        <CharacterCount value={line} max={POSTS_PAGE_LINE_MAX} />
      </div>
      <div className="grid gap-2">
        <FieldLabel
          htmlFor="directory-posts-look"
          hint="For the Posts page, a type's page, a series' page and the posts on a category page. A home page row has its own."
        >
          How posts look in a list
        </FieldLabel>
        <Select value={settings.look} onValueChange={(look) => onChange({ look: readPostLook(look) })}>
          <SelectTrigger id="directory-posts-look" className="w-full sm:w-fit">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {POST_LOOKS.map((look) => (
              <SelectItem key={look} value={look}>
                {POST_LOOK_LABELS[look]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <SettingsSwitchRow
        id="directory-posts-lead"
        checked={settings.lead}
        label="Make the first post large"
        hint="On the first page of the Posts page, while nothing is searched, picked or sorted another way."
        onCheckedChange={(lead) => onChange({ lead })}
      />
      <SettingsSwitchRow
        id="directory-posts-above"
        checked={settings.abovePlaces}
        label="On a category page, show posts above the places"
        hint="Above the places it shows three posts and the link to the rest, so the places stay in sight."
        onCheckedChange={(abovePlaces) => onChange({ abovePlaces })}
      />
    </>
  )
}
