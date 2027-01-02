import { getRouteApi } from "@tanstack/react-router"
import { SearchIcon } from "lucide-react"

import type { PostForm } from "@/components/posts/posts-dashboard/post/use-post-form"
import { CharacterCount } from "@/components/shared/character-count"
import { PanelCard } from "@/components/shared/panel-card"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { postFirstSentence, postSummaryOr } from "@/lib/posts/first-sentence"
import { coverFocusStyle } from "@/lib/posts/post-card"
import { MAX_POST_CARD_TITLE, MAX_POST_SEO_DESCRIPTION, MAX_POST_SEO_TITLE } from "@/lib/posts/post-limits"
import { postPath } from "@/lib/posts/post-paths"

/** About where Google runs out of room for a title and a description. It measures width, so this is a guess. */
const GOOGLE_TITLE = 60
const GOOGLE_DESCRIPTION = 155

const authenticatedRoute = getRouteApi("/_authenticated")

const cut = (words: string, max: number) => (words.length > max ? `${words.slice(0, max - 1).trimEnd()}…` : words)

/** Cards and Google (task posts/01, Parts 27 and 28): how the post looks where it is linked from, and its own words for each. */
export function PostGoogleCard({ form }: { form: PostForm }) {
  const { draft, set, address } = form
  const { workspaces } = authenticatedRoute.useLoaderData()
  const site = (workspaces.workspaces.find((each) => each.active) ?? workspaces.workspaces[0])?.name ?? "Your site"
  const title = draft.title.trim() || "Untitled post"
  const summary = postSummaryOr(draft.summary, postFirstSentence(draft.body))
  const shownTitle = draft.seoTitle.trim() || title
  const shownDescription = draft.seoDescription.trim() || summary
  return (
    <PanelCard storageId="post-google" icon={<SearchIcon />} title="Cards and Google" startShut>
      <div className="grid gap-5 text-sm">
      <section className="grid gap-2" aria-label="On Google">
        <h3 className="text-sm font-medium text-muted-foreground">How Google may show it</h3>
        <div className="grid gap-0.5 rounded-xl border bg-background p-3">
          <p className="truncate text-xs text-muted-foreground">
            {site} › {postPath(address.address).slice(1).replaceAll("/", " › ")}
          </p>
          <p className="text-base leading-snug break-words text-blue-700 dark:text-blue-300">{cut(shownTitle, GOOGLE_TITLE)}</p>
          <p className="text-xs break-words text-muted-foreground">
            {cut(shownDescription, GOOGLE_DESCRIPTION) || "Google picks some words from the post."}
          </p>
        </div>
        {shownTitle.length > GOOGLE_TITLE ? (
          <p className="text-xs text-amber-700 dark:text-amber-300">Google will probably cut a title this long.</p>
        ) : null}
        <div className="mt-2 grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="post-seo-title" hint="Empty, Google gets the post's own title.">
              Title for Google
            </FieldLabel>
            <CharacterCount value={draft.seoTitle} max={MAX_POST_SEO_TITLE} />
          </div>
          <Input
            id="post-seo-title"
            value={draft.seoTitle}
            maxLength={MAX_POST_SEO_TITLE}
            placeholder={title}
            onChange={(event) => set({ seoTitle: event.target.value })}
          />
        </div>
        <div className="mt-2 grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="post-seo-description" hint="Empty, Google gets the post's summary.">
              Description for Google
            </FieldLabel>
            <CharacterCount value={draft.seoDescription} max={MAX_POST_SEO_DESCRIPTION} />
          </div>
          <Textarea
            id="post-seo-description"
            rows={1}
            value={draft.seoDescription}
            maxLength={MAX_POST_SEO_DESCRIPTION}
            placeholder={summary}
            onChange={(event) => set({ seoDescription: event.target.value })}
          />
          <p className="text-xs text-muted-foreground">Google sometimes uses its own words.</p>
        </div>
      </section>
      <section className="grid gap-2" aria-label="A shared link">
        <h3 className="text-sm font-medium text-muted-foreground">A shared link</h3>
        <div className="overflow-hidden rounded-xl border bg-background">
          {draft.coverImage ? (
            <img
              src={draft.coverImage}
              srcSet={mediaImageSrcSet(draft.coverImage)}
              sizes="300px"
              alt=""
              className="aspect-[1.91/1] w-full object-cover"
              style={coverFocusStyle({ x: draft.coverFocusX, y: draft.coverFocusY })}
            />
          ) : (
            <div className="flex aspect-[1.91/1] items-center bg-foreground p-4 text-background">
              <span className="line-clamp-3 text-lg leading-tight font-semibold">{title}</span>
            </div>
          )}
          <div className="grid gap-0.5 p-3">
            <p className="line-clamp-2 font-medium">{shownTitle}</p>
            <p className="line-clamp-2 text-xs text-muted-foreground">{shownDescription}</p>
          </div>
        </div>
        {draft.coverImage ? null : (
          <p className="text-xs text-muted-foreground">With no cover, a picture is drawn with the title on it.</p>
        )}
      </section>
      <section className="grid gap-2" aria-label="On cards">
        <h3 className="text-sm font-medium text-muted-foreground">On this site's cards</h3>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="post-card-title" hint="The post's page, Google and search keep the full title.">
            Short title for cards
          </FieldLabel>
          <CharacterCount value={draft.cardTitle} max={MAX_POST_CARD_TITLE} />
        </div>
        <Input
          id="post-card-title"
          value={draft.cardTitle}
          maxLength={MAX_POST_CARD_TITLE}
          placeholder={cut(title, MAX_POST_CARD_TITLE)}
          onChange={(event) => set({ cardTitle: event.target.value })}
        />
      </section>
      </div>
    </PanelCard>
  )
}
