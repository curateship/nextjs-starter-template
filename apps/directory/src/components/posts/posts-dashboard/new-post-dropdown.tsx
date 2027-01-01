import * as React from "react"
import { getRouteApi, useNavigate, useRouter } from "@tanstack/react-router"

import { NewCategory } from "@/components/directory/categories-cell"
import { NewType } from "@/components/directory/type-choices"
import type { PostChoices } from "@/components/posts/posts-dashboard/load-section"
import { NewChoice, NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { getPostErrorMessage, saveNewPost } from "@/lib/api/posts/posts"
import { loadPostTemplates } from "@/lib/api/posts/setup"
import { MAX_POST_TITLE } from "@/lib/posts/post-limits"
import type { PostsSearch } from "@/lib/posts/posts-dashboard-search"
import { templateHeadings, type PostTemplate } from "@/lib/posts/post-templates"

const postsRoute = getRouteApi("/_authenticated/admin/posts")
const BLANK = "blank"
const EMPTY = { title: "", templateId: BLANK, kindId: "", categoryId: "", seriesId: "" }

/**
 * New post: a title, and what to start from, which is Blank or one of the
 * site's templates (task posts/01, Part 11). It opens on the right for the rest.
 */
export function NewPostDropdown({ left, choices, filtered }: { left?: boolean; choices?: PostChoices; filtered?: PostsSearch }) {
  const router = useRouter()
  const navigate = useNavigate()
  const search = postsRoute.useSearch()
  const [templates, setTemplates] = React.useState<PostTemplate[]>([])
  // Started from the Idea tab it is an idea. Anywhere else it is being written.
  const stage = search.tab === "idea" ? "idea" : "writing"
  return (
    <NewRecord
      noun="post"
      left={left}
      empty={EMPTY}
      missing={({ title }) => ({ title: title.trim() ? undefined : "Give the post a title." })}
      // Read as it opens, so a template made a moment ago is offered. A read
      // that fails leaves Blank, which is all a post needs.
      onOpen={({ set }) => {
        void loadPostTemplates().then(setTemplates, () => undefined)
        set({ kindId: filtered?.kind ?? "", categoryId: filtered?.category ?? "", seriesId: filtered?.series ?? "" })
      }}
      describeError={getPostErrorMessage}
      create={({ title, templateId, kindId, categoryId, seriesId }) =>
        saveNewPost({
          title: title.trim(),
          stage,
          ...(templateId === BLANK ? {} : { templateId }),
          kindId: kindId || null,
          categoryId: categoryId || null,
          seriesId: seriesId || null,
        })
      }
      onCreated={async (made) => {
        await router.invalidate({ sync: true })
        await navigate({ to: "/admin/posts", search: { tab: stage, open: made.id } })
      }}
    >
      {(form) => {
        const picked = templates.find((template) => template.id === form.values.templateId)
        return (
          <>
            <NewText
              form={form}
              name="title"
              label="Title"
              hint="It starts as a draft, so nothing is public yet."
              max={MAX_POST_TITLE}
              example="The best patios in the city"
              autoFocus
            />
            <NewChoice
              form={form}
              name="templateId"
              label="Start from"
              hint={
                templates.length
                  ? "A template's headings and words are copied in. Changing the template later never changes the post."
                  : "Make templates in the Post templates row, or save a post as one from its ⋮."
              }
              options={[{ value: BLANK, label: "Blank" }, ...templates.map(({ id, name }) => ({ value: id, label: name }))]}
            >
              {form.values.templateId === BLANK ? null : (
                <p className="text-xs text-muted-foreground">
                  {templateHeadings(picked?.body ?? { type: "doc" }).join(" · ") || "No headings"}
                </p>
              )}
            </NewChoice>
            <NewType form={form} kinds={choices?.kinds ?? []} filtered={filtered?.kind} />
            <NewCategory form={form} categories={choices?.categories ?? []} filtered={filtered?.category} />
            {filtered?.series ? (
              <NewChoice
                form={form}
                name="seriesId"
                label="Series"
                hint="The one the list is filtered to."
                options={(choices?.series ?? []).map(({ id, title }) => ({ value: id, label: title }))}
              />
            ) : null}
          </>
        )
      }}
    </NewRecord>
  )
}
