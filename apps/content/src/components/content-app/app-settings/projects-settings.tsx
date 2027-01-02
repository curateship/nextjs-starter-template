import * as React from "react"
import {
  BanIcon,
  CaptionsIcon,
  EyeOffIcon,
  FootprintsIcon,
  HardDriveIcon,
  ImageIcon,
  KeyRoundIcon,
  ListVideoIcon,
  MapIcon,
  MegaphoneIcon,
  MessageSquareQuoteIcon,
  PenLineIcon,
  ScissorsIcon,
  ScrollTextIcon,
  SearchIcon,
  SmartphoneIcon,
  SmileIcon,
  SparklesIcon,
  SubtitlesIcon,
  UsersIcon,
  VideoIcon,
  WandSparklesIcon,
} from "lucide-react"

import { LipSyncRow, PexelsRow } from "@/components/content-app/app-settings/key-rows"
import type { SettingAsk } from "@/components/content-app/app-settings/open-setting"
import { SettingViewRow, useSettingAsked } from "@/components/content-app/app-settings/setting-rows"
import { MenuBand } from "@/components/shared/notes/menu-views"
import { NetworkIcon } from "@/components/social/network-icon"
import { TidyPostsRow } from "@/components/social/tidy-posts-row"
import { WriterRow } from "@/components/viral/settings/writer-settings"
import { settingPlace, type AppSetting, type SettingsToggle } from "@/lib/content-app/app-settings"

// Each body is fetched as its row is clicked: every page of Projects draws this ⋮, and few open it.
const AiVideo = React.lazy(() => import("@/components/video-editor/ai-video-settings"))
const Claude = React.lazy(() => import("@/components/content-app/claude-settings"))
const Captions = React.lazy(() => import("@/components/video-editor/caption-settings"))
const Subtitles = React.lazy(() => import("@/components/video-editor/subtitle-settings"))
const WordsToAvoid = React.lazy(() => import("@/components/video-editor/words-to-avoid-settings"))
const Scripts = React.lazy(() => import("@/components/video-editor/script-settings"))
const Ads = React.lazy(() => import("@/components/video-editor/ad-settings"))
const ClipPreview = React.lazy(() => import("@/components/video-editor/clip-preview-settings"))
const WalkEditing = React.lazy(() => import("@/components/video-editor/walk-edit-settings"))
const GoogleMaps = React.lazy(() => import("@/components/video-editor/google-maps-settings"))
const Youtube = React.lazy(() => import("@/components/content-app/youtube-settings"))
const HookTypes = React.lazy(() => import("@/components/viral/settings/hook-types-settings"))
const Storage = React.lazy(() => import("@/components/viral/settings/storage-settings"))
const SaveFromPhone = React.lazy(() => import("@/components/viral/settings/phone-settings"))
const Behaviour = React.lazy(() => import("@/components/social/behaviour-settings"))
const BlockedSubreddits = React.lazy(() => import("@/components/social/blocked-subreddits-settings"))

/** The settings that drop a small box from their row instead of opening a view. */
const BOXES: readonly AppSetting[] = ["writer", "lip-sync", "pexels", "tidy-posts"]

type Asked = { ask: SettingAsk | null; onAsked: () => void }

/** The ⋮'s Editors tab: what every video, carousel and thumbnail is made with. */
export function EditorsSettings({ ask, onAsked }: Asked) {
  const { boxOf } = useSettingAsked(ask, onAsked, BOXES)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] p-1.5">
      <SettingViewRow setting="captions" icon={<CaptionsIcon />} flush>
        <Captions />
      </SettingViewRow>
      <SettingViewRow
        setting="subtitles"
        icon={<SubtitlesIcon />}
        tip="When a subtitle line is marked as too long, too fast to read or too soon after the opening. The check only warns; a download never waits for it."
      >
        <Subtitles />
      </SettingViewRow>
      <SettingViewRow
        setting="words-to-avoid"
        icon={<BanIcon />}
        tip="Marked in a video's subtitles, description, name and text on the video. It never stops an export or a post. Banned words, in Scripts, are only for a script an AI voice reads."
      >
        <WordsToAvoid />
      </SettingViewRow>
      <SettingViewRow
        setting="scripts"
        icon={<ScrollTextIcon />}
        tip="Check it, in Read a script with AI, flags any of these in a script, in any form: plurals, past tense and capitals count too."
      >
        <Scripts />
      </SettingViewRow>
      <SettingViewRow setting="ads" icon={<MegaphoneIcon />} tip="How many ads Place ads suggests for a video's length, and when Tools, Ads warns there are too many.">
        <Ads />
      </SettingViewRow>
      <PexelsRow icon={<ImageIcon />} {...boxOf("pexels")} />
      <SettingViewRow
        setting="clip-preview"
        icon={<ListVideoIcon />}
        tip="How the Clip preview tool in the editor's Tools lays a preview at the start of a video. A change shows on the next clip added, or with Apply the recipe in the tool."
      >
        <ClipPreview />
      </SettingViewRow>
      <SettingViewRow setting="walk-editing" icon={<ScissorsIcon />} tip="How the editor smooths the cuts in your footage, and what Trim clips in the editor's Tools looks for.">
        <WalkEditing />
      </SettingViewRow>
      <SettingViewRow setting="google-maps" icon={<MapIcon />} tip="What a walk's route map is found and drawn with.">
        <GoogleMaps />
      </SettingViewRow>
    </div>
  )
}

/**
 * Content's settings in the left ⋮ of Projects, on its Settings tab, in three
 * toggles (`workspace/docs/where-settings-live.md`).
 */
export function ProjectsSettings({ ask, onAsked }: Asked) {
  const { last, forget, boxOf } = useSettingAsked(ask, onAsked, BOXES)
  const asked = (toggle: SettingsToggle) => last !== null && settingPlace(last.setting).toggle === toggle
  return (
    <>
      <MenuBand storageId="content-settings-ai" icon={<SparklesIcon />} title="AI" openWhen={asked("ai")}>
        <WriterRow icon={<PenLineIcon />} {...boxOf("writer")} />
        <SettingViewRow setting="ai-video" icon={<VideoIcon />} flush>
          <AiVideo />
        </SettingViewRow>
        <LipSyncRow icon={<SmileIcon />} {...boxOf("lip-sync")} />
        <SettingViewRow
          setting="claude"
          icon={<KeyRoundIcon />}
          tip="Claude Code reads your video drafts with this key, and saves their cuts, subtitles, text, description and name. It can't export, post, archive or delete anything, and it waits while a draft is open in the editor."
        >
          {(frame) => <Claude frame={frame} />}
        </SettingViewRow>
      </MenuBand>
      <MenuBand storageId="content-settings-research" icon={<SearchIcon />} title="Research" openWhen={asked("research")}>
        <SettingViewRow setting="youtube" icon={<NetworkIcon network="youtube" />} flush onLeave={forget}>
          <Youtube failure={last?.youtubeFailure} />
        </SettingViewRow>
        <SettingViewRow setting="hook-types" icon={<MessageSquareQuoteIcon />} tip="The types hooks are sorted into on the Hooks list. Every new analysis names its hook's type from this list at no extra cost.">
          <HookTypes />
        </SettingViewRow>
        <SettingViewRow
          setting="storage"
          icon={<HardDriveIcon />}
          tip="Analyse with AI and Save to Vault keep a full copy of each video. Copies a Vault idea keeps are never deleted."
        >
          <Storage />
        </SettingViewRow>
        <SettingViewRow setting="phone" icon={<SmartphoneIcon />} flush>
          <SaveFromPhone />
        </SettingViewRow>
      </MenuBand>
      <MenuBand storageId="content-settings-accounts" icon={<UsersIcon />} title="Accounts" openWhen={asked("accounts")}>
        <SettingViewRow setting="behaviour" icon={<FootprintsIcon />} flush>
          <Behaviour />
        </SettingViewRow>
        <SettingViewRow setting="blocked-subreddits" icon={<EyeOffIcon />} tip="Posts from these never show on the Projects dashboard, under any keyword.">
          <BlockedSubreddits />
        </SettingViewRow>
        <TidyPostsRow icon={<WandSparklesIcon />} {...boxOf("tidy-posts")} />
      </MenuBand>
    </>
  )
}
