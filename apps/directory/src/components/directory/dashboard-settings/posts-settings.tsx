import * as React from "react"
import {
  ALargeSmallIcon,
  ArrowLeftRightIcon,
  ArrowUpToLineIcon,
  FileTextIcon,
  FlameIcon,
  HeadingIcon,
  ImageIcon,
  LayoutGridIcon,
  ListTreeIcon,
  MapIcon,
  MapPinIcon,
  MinusIcon,
  NewspaperIcon,
  PanelTopIcon,
  Share2Icon,
} from "lucide-react"

import { PageRow, SignUpBoxRow, TimeZoneRow, WrappingBox } from "@/components/directory/dashboard-settings/shared-rows"
import { SettingRows, SettingToggles, useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { MenuBand, MenuChoiceRow, MenuSwitchRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { LimitedField, SettingView } from "@/components/shared/notes/setting-view"
import { Input } from "@/components/ui/input"
import { savePostCoverImage } from "@/lib/api/directory/settings"
import type { SiteSettings } from "@/lib/api/directory/site-settings"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { savePostLook } from "@/lib/api/posts/setup"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import {
  DEFAULT_POSTS_PAGE_NAME,
  POST_EXTRA_LABELS,
  POST_EXTRAS,
  POST_LOOK_LABELS,
  POST_LOOKS,
  POSTS_PAGE_LINE_MAX,
  POSTS_PAGE_NAME_MAX,
  postsPageName,
  readPostLook,
  type PostExtra,
} from "@/lib/posts/post-settings"

/** The rows of the Posts dashboard's ⋮ (task polish/41, Ask 2). */
export const PostsSettings = () => <SettingRows>{() => <TimeZoneRow />}</SettingRows>

const EXTRA_ICONS: Record<PostExtra, React.ReactNode> = {
  places: <MapPinIcon />,
  map: <MapIcon />,
  contentsOnPhone: <ListTreeIcon />,
  readingLine: <MinusIcon />,
  biggerText: <ALargeSmallIcon />,
  share: <Share2Icon />,
  nextPrevious: <ArrowLeftRightIcon />,
  mostRead: <FlameIcon />,
}

export function PostsToggles() {
  const { change } = useSiteSettings()
  const persist = (patch: Parameters<typeof savePostLook>[0]) => void change({ posts: patch }, () => savePostLook(patch), getPostErrorMessage)
  return (
    <SettingToggles>
      {({ posts, directory, keys }) => (
        <>
          <MenuBand storageId="posts-page" icon={<PanelTopIcon />} title="Posts page">
            <PageRow path="/posts" name="Posts" />
            <MenuViewRow
              id="title"
              icon={<HeadingIcon />}
              label="Title and intro"
              value={postsPageName(posts)}
              view={(leave) => <PostsTitleView posts={posts} onLeave={leave} />}
            />
            <MenuChoiceRow
              id="cards"
              icon={<LayoutGridIcon />}
              label="Cards"
              tip="For the Posts page, a type's page, a series' page and the posts on a category page. A home page row has its own."
              value={POST_LOOK_LABELS[posts.look]}
              options={POST_LOOKS.map((value) => ({ value, label: POST_LOOK_LABELS[value] }))}
              selected={posts.look}
              onPick={(look) => persist({ look: readPostLook(look) })}
            />
            <MenuSwitchRow
              id="large-first"
              icon={<NewspaperIcon />}
              label="Large first post"
              tip="On the first page of the Posts page, while nothing is searched, picked or sorted another way."
              on={posts.lead}
              onChange={(lead) => persist({ lead })}
            />
            <MenuSwitchRow
              id="posts-on-top"
              icon={<ArrowUpToLineIcon />}
              label="Posts on top"
              tip="On a category page, posts show above the places. It shows three posts and the link to the rest, so the places stay in sight."
              on={posts.abovePlaces}
              onChange={(abovePlaces) => persist({ abovePlaces })}
            />
          </MenuBand>
          <MenuBand storageId="post-pages" icon={<FileTextIcon />} title="Post pages">
            {/* Saved with the directory's settings, where the other eight are the posts' own. */}
            <MenuSwitchRow
              id="cover-image"
              icon={<ImageIcon />}
              label="Cover image"
              tip="Shows the cover image at the top of a post. A video in the photo's place follows this switch too. The cards that lead to the post keep their photo either way."
              on={directory.postCoverImage}
              onChange={(postCoverImage) => void change({ directory: { postCoverImage } }, () => savePostCoverImage(postCoverImage))}
            />
            {POST_EXTRAS.map((extra) => (
              <MenuSwitchRow
                key={extra}
                id={extra}
                icon={EXTRA_ICONS[extra]}
                label={POST_EXTRA_LABELS[extra].label}
                tip={POST_EXTRA_LABELS[extra].hint}
                on={posts.extras[extra]}
                missing={extra !== "map" || (directory.mapEnabled && keys.map) ? null : keys.map ? "Map is off" : "Needs a key"}
                onChange={(on) => persist({ extras: { [extra]: on } })}
              />
            ))}
            <SignUpBoxRow place="posts" />
          </MenuBand>
        </>
      )}
    </SettingToggles>
  )
}

function PostsTitleView({ posts, onLeave }: { posts: SiteSettings["posts"]; onLeave: () => void }) {
  const { save } = useSiteSettings()
  const [draft, setDraft] = React.useState({ pageName: posts.pageName, pageLine: posts.pageLine })
  const { state } = useFormAutoSave({
    value: draft,
    ready: true,
    save: (typed) => {
      const words = { pageName: typed.pageName.trim(), pageLine: typed.pageLine.trim() }
      return save({ posts: words }, () => savePostLook(words))
    },
    describeError: getPostErrorMessage,
  })
  const name = draft.pageName.trim()
  return (
    <SettingView
      title="Title and intro"
      tip="What the page is called, such as Stories. It is also its name on Google and in the browser's tab. Its address stays /posts, and the dashboard still says Posts."
      state={state}
      onLeave={onLeave}
    >
      <LimitedField
        id="posts-name"
        label="Title"
        value={draft.pageName}
        max={POSTS_PAGE_NAME_MAX}
        onPutBack={name && name !== DEFAULT_POSTS_PAGE_NAME ? () => setDraft({ ...draft, pageName: "" }) : undefined}
      >
        <Input
          id="posts-name"
          maxLength={POSTS_PAGE_NAME_MAX}
          placeholder={DEFAULT_POSTS_PAGE_NAME}
          value={draft.pageName}
          onChange={(event) => setDraft({ ...draft, pageName: event.target.value })}
        />
      </LimitedField>
      <LimitedField id="posts-line" label="Line under it" value={draft.pageLine} max={POSTS_PAGE_LINE_MAX}>
        <WrappingBox id="posts-line" max={POSTS_PAGE_LINE_MAX} placeholder="None" value={draft.pageLine} onChange={(pageLine) => setDraft({ ...draft, pageLine })} />
      </LimitedField>
    </SettingView>
  )
}
