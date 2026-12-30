import * as React from "react"

import { useAddressPart } from "@/components/directory/listings-dashboard/address-part"
import { useAutoSave } from "@/components/directory/listings-dashboard/section-parts"
import type { PickedPerson } from "@/lib/api/directory-people/listing-people"
import {
  getPostErrorMessage,
  savePost,
  savePostPlace,
  type ListingChoice,
  type PostForEdit,
  type PostPinChoice,
} from "@/lib/api/posts/posts"
import { formCustomValues } from "@/lib/directory/custom-fields"
import { postFirstSentence } from "@/lib/posts/first-sentence"
import { postDocumentListingIds } from "@/lib/posts/post-blocks"
import { POST_CONTENT_KEYS, type PostContent } from "@/lib/posts/post-content"
import type { FeaturedDates } from "@/lib/posts/post-featured"
import { postGaps } from "@/lib/posts/post-upkeep"

/** Everything typed on a post but its address, which saves on its own when its box is left. */
export type PostDraft = Omit<PostContent, "slug">

const DRAFT_KEYS = POST_CONTENT_KEYS.filter((key): key is keyof PostDraft => key !== "slug")

/** Only what changed since the last save. A name and its link are cleaned together, so they go together. */
function changedParts(from: PostDraft, to: PostDraft): Partial<PostDraft> {
  const changed = DRAFT_KEYS.filter((key) => JSON.stringify(from[key]) !== JSON.stringify(to[key]))
  const send = new Set(changed)
  if (send.has("coverCredit") || send.has("coverCreditUrl")) {
    send.add("coverCredit")
    send.add("coverCreditUrl")
  }
  return Object.fromEntries([...send].map((key) => [key, to[key]]))
}

export type PostPlace = FeaturedDates & { keepOffHome: boolean; publishedDay: string | null }

/**
 * The one copy of an open post (task posts/01, Part 2, "The trap"). The right
 * panel, the big window and the ⋮ all read and change this, and it has one
 * autosave, so none of them can save over another.
 */
export function usePostForm(data: PostForEdit, onSaved: () => void) {
  const { post } = data
  const [draft, setDraft] = React.useState<PostDraft>(() => {
    const { slug: _slug, ...working } = data.working
    return { ...working, customValues: formCustomValues(data.sections, working.customValues) }
  })
  const [listings, setListings] = React.useState(() => new Map(data.listings.map((listing) => [listing.id, listing])))
  const [people, setPeople] = React.useState(() => new Map(data.people.map((person) => [person.id, person])))
  const [waiting, setWaiting] = React.useState(data.waiting)
  const [unreachable, setUnreachable] = React.useState(data.unreachable)
  const [pins, setPins] = React.useState<PostPinChoice[]>(data.pins)
  /** The address readers have now. A new one waits with everything else on a published post. */
  const [liveSlug, setLiveSlug] = React.useState(data.live.slug)
  const [seriesId, setSeriesId] = React.useState(post.seriesId)
  const [timeToCheck, setTimeToCheck] = React.useState(data.timeToCheck)
  const [place, setPlace] = React.useState<PostPlace>({
    featured: post.featured,
    featuredUntil: post.featuredUntil,
    featuredFromDay: post.featuredFromDay,
    featuredToDay: post.featuredToDay,
    keepOffHome: post.keepOffHome,
    publishedDay: data.publishedDay,
  })

  const published = post.status === "published"
  const ready = draft.title.trim().length > 0
  /** What the server has. Only the changes since are sent. */
  const savedRef = React.useRef(draft)

  const auto = useAutoSave({
    value: draft,
    ready,
    message: getPostErrorMessage,
    save: async (next) => {
      const change = changedParts(savedRef.current, next)
      if (!Object.keys(change).length) return
      const answer = await savePost(post.id, change)
      savedRef.current = next
      setWaiting(answer.waiting)
      if (answer.unreachable) setUnreachable(answer.unreachable)
      if (answer.pins) setPins(answer.pins)
      onSaved()
    },
  })

  const address = useAddressPart({
    id: "post-slug",
    saved: data.working.slug,
    save: async (slug) => {
      const answer = await savePost(post.id, { slug })
      setWaiting(answer.waiting)
      onSaved()
      return slug
    },
    message: getPostErrorMessage,
  })

  /** Saves everything typed now. False when something still isn't saved, and the state line says what. */
  const flushWords = auto.flush
  const addressSettled = address.settled
  const flush = React.useCallback(async () => {
    // A box left by this very click saves a moment later.
    await new Promise((resolve) => window.setTimeout(resolve, 0))
    const [words, slug] = await Promise.all([flushWords(), addressSettled()])
    return words && slug
  }, [flushWords, addressSettled])

  const set = React.useCallback((part: Partial<PostDraft>) => setDraft((was) => ({ ...was, ...part })), [])

  /** Where it shows, which works at once. A refused change goes back. */
  const changePlace = async (change: Parameters<typeof savePostPlace>[1]) => {
    const before = place
    setPlace({ ...place, ...change })
    try {
      await savePostPlace(post.id, change)
      onSaved()
    } catch (error) {
      setPlace(before)
      throw error
    }
  }

  const gaps =
    published || post.stage === "ready"
      ? postGaps({
          coverImage: draft.coverImage,
          coverVideo: draft.coverVideo,
          categories: draft.categoryIds.length,
          summary: draft.summary,
          firstSentence: postFirstSentence(draft.body),
          hiddenCards: unreachable.hiddenListingIds.length,
          brokenLinks: unreachable.brokenLinks.length,
        })
      : []

  return {
    data,
    post,
    published,
    draft,
    set,
    ready,
    saving: address.saving ? ("saving" as const) : auto.state,
    address,
    flush,
    listings,
    rememberListing: React.useCallback(
      (listing: ListingChoice) => setListings((was) => new Map(was).set(listing.id, listing)),
      []
    ),
    people,
    rememberPerson: React.useCallback(
      (person: PickedPerson) => setPeople((was) => new Map(was).set(person.id, person)),
      []
    ),
    placeIds: postDocumentListingIds(draft.body),
    liveSlug,
    setLiveSlug,
    waiting,
    setWaiting,
    unreachable,
    gaps,
    pins,
    setPins,
    seriesId,
    setSeriesId,
    timeToCheck: timeToCheck && published && !waiting,
    setTimeToCheck,
    place,
    changePlace,
    onSaved,
  }
}

export type PostForm = ReturnType<typeof usePostForm>
