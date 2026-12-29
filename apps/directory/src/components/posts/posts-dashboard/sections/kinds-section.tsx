import { FileTextIcon } from "lucide-react"

import { ColorNamesSection, type ColorNames } from "@/components/directory/listings-dashboard/color-names-section"
import type { PostsSectionProps } from "@/components/posts/posts-dashboard/load-section"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { copyPostKind, removePostKind, saveNewPostKind, savePostKind } from "@/lib/api/posts/setup"
import type { PostKind } from "@/lib/posts/post-kinds"
import { MAX_POST_KIND_NAME } from "@/lib/posts/post-limits"

const KINDS: ColorNames<PostKind> = {
  one: "kind",
  many: "kinds",
  nameMax: MAX_POST_KIND_NAME,
  example: "Interview",
  counted: { one: "post", many: "posts", label: "Posts", icon: FileTextIcon, of: (kind) => kind.postCount },
  api: {
    create: saveNewPostKind,
    save: savePostKind,
    copy: copyPostKind,
    remove: removePostKind,
    message: getPostErrorMessage,
  },
  page: {
    under: "/posts/kind/",
    slugOf: (kind) => kind.slug,
    isUp: (kind) => kind.publishedCount > 0,
    why: "It has a page once a post of this kind is published.",
    save: async (id, slug) => (await savePostKind({ id, slug })).slug,
  },
}

/** The Kinds row (task posts/01, Part 5): the site's own kinds of post, such as News, each with a colour and a page. */
export function KindsSection(props: PostsSectionProps<PostKind[]>) {
  return <ColorNamesSection names={KINDS} {...props} />
}
