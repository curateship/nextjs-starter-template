import { FileTextIcon } from "lucide-react"

import { oneByOne } from "@/components/directory/record-bulk"
import type { SiteTypes } from "@/components/directory/types/site-types"
import { SiteTypesSection } from "@/components/directory/types/site-types-section"
import type { PostsSectionProps } from "@/components/posts/posts-dashboard/load-section"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import {
  loadPostKinds,
  removePostKind,
  saveNewPostKind,
  savePostKind,
  savePostKindOrder,
} from "@/lib/api/posts/setup"
import { ALL_TAB } from "@/lib/directory/all-tab"
import type { PostKind } from "@/lib/posts/post-kinds"
import { MAX_POST_KIND_NAME } from "@/lib/posts/post-limits"

const TYPES: SiteTypes<PostKind> = {
  key: "post-types",
  title: "Post types",
  noun: { one: "type", many: "types" },
  nameMax: MAX_POST_KIND_NAME,
  example: "Interview",
  counted: {
    one: "post",
    many: "posts",
    label: "Posts",
    icon: FileTextIcon,
    of: (type) => type.postCount,
    link: (type) => ({ to: "/admin/posts", search: { tab: ALL_TAB, kind: type.id } }),
  },
  page: {
    under: "/posts/kind/",
    isUp: (type) => type.publishedCount > 0,
    why: "It has a page once a post of this type is published.",
  },
  api: {
    load: loadPostKinds,
    create: saveNewPostKind,
    save: savePostKind,
    order: savePostKindOrder,
    remove: (ids) => oneByOne(ids, removePostKind),
    message: getPostErrorMessage,
  },
}

/** Post types, such as News, each with a page of its own (task posts/01, Part 5). The code and the database call them kinds. */
export function KindsSection(props: PostsSectionProps<PostKind[]>) {
  return <SiteTypesSection types={TYPES} {...props} />
}
