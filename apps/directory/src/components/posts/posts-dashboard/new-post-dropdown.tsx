import * as React from "react"
import { getRouteApi, useNavigate, useRouter } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"

import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getPostErrorMessage, saveNewPost } from "@/lib/api/posts/posts"
import { loadPostTemplates } from "@/lib/api/posts/setup"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { templateHeadings, type PostTemplate } from "@/lib/posts/post-templates"
import { MAX_POST_TITLE } from "@/lib/posts/post-limits"

const postsRoute = getRouteApi("/_authenticated/admin/posts")
const BLANK = "blank"

/**
 * New post, as a dropdown form under its button, as every New … on the shell's
 * dashboards is: a title, and what to start from. Blank is first, then each of
 * the site's templates (task posts/01, Part 11). The new post then opens on the
 * right, where everything else about it is written and saves itself.
 *
 * Two buttons open it: the Posts row's New post, and the + in the left page's
 * header (`left`).
 */
export function NewPostDropdown({ left = false }: { left?: boolean }) {
  const router = useRouter()
  const navigate = useNavigate()
  const search = postsRoute.useSearch()
  const [open, setOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [templateId, setTemplateId] = React.useState(BLANK)
  const [templates, setTemplates] = React.useState<PostTemplate[]>([])
  const [run, saving] = useAsyncAction(getPostErrorMessage)
  const needed = useNeededBoxes({ "new-post-title": title.trim() ? undefined : "Give the post a title." })

  const submit = () => {
    if (needed.refused()) return
    void run(async () => {
      // Started from the Idea tab it is an idea. Anywhere else it is being written.
      const stage = search.tab === "idea" ? "idea" : "writing"
      const made = await saveNewPost({
        title: title.trim(),
        stage,
        ...(templateId === BLANK ? {} : { templateId }),
      })
      setTitle("")
      setTemplateId(BLANK)
      needed.startAgain()
      setOpen(false)
      await router.invalidate({ sync: true })
      await navigate({ to: "/admin/posts", search: { tab: stage, open: made.id } })
    })
  }

  return (
    <NewRecordDropdown
      label="New post"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
        // Read as it opens, so a template made a moment ago is offered. A read
        // that fails leaves Blank, which is all a post needs.
        if (next) loadPostTemplates().then(setTemplates, () => undefined)
      }}
      submitLabel="Create post"
      busy={saving}
      onSubmit={submit}
      align={left ? "start" : "end"}
      trigger={
        left ? (
          <Button type="button" variant="ghost" size="icon" aria-label="New post" className="shrink-0">
            <PlusIcon className="size-4" />
          </Button>
        ) : (
          <DashboardToolbarButton type="button" aria-label="New post">
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">New post</span>
          </DashboardToolbarButton>
        )
      }
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="new-post-title" hint="It starts as a draft, so nothing is public yet.">
            Title
          </FieldLabel>
          <CharacterCount value={title} max={MAX_POST_TITLE} />
        </div>
        <Input
          id="new-post-title"
          autoFocus
          value={title}
          maxLength={MAX_POST_TITLE}
          disabled={saving}
          {...needed.mark("new-post-title")}
          onChange={(event) => setTitle(event.target.value)}
        />
        <BoxProblem id="new-post-title" words={needed.words("new-post-title")} />
      </div>
      <div className="grid gap-2">
        <FieldLabel
          htmlFor="new-post-template"
          hint={templates.length ? "A template's headings and words are copied in. Changing the template later never changes the post." : "Make templates in the Post templates row, or save a post as one from its ⋮."}
        >
          Start from
        </FieldLabel>
        <Select value={templateId} disabled={saving} onValueChange={setTemplateId}>
          <SelectTrigger id="new-post-template" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={BLANK}>Blank</SelectItem>
            {templates.map((template) => (
              <SelectItem key={template.id} value={template.id}>
                {template.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {templateId === BLANK ? null : (
          <p className="text-xs text-muted-foreground">
            {templateHeadings(templates.find((template) => template.id === templateId)?.body ?? { type: "doc" }).join(" · ") || "No headings"}
          </p>
        )}
      </div>
    </NewRecordDropdown>
  )
}
