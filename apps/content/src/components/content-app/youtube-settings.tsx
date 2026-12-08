import { TallyRatingSettings } from "@/components/content-app/channel-tracker/tally-rating-settings"
import { CardGroup } from "@/components/ui/card"
import { ClipPreviewSettings } from "@/components/video-editor/clip-preview-settings"
import { GoogleMapsKeyCard } from "@/components/video-editor/google-maps-key-card"
import { WalkEditSettingsCard } from "@/components/video-editor/walk-edit-settings-card"
import VideoYoutubeSettings from "@/components/video-retention/youtube-settings"
import ViralYoutubeSettings from "@/components/viral/settings/youtube-settings"

/**
 * Settings → YouTube in Content: YT Channel Tracker's YouTube key and today's
 * units (`workspace/docs/tools.md`), what its Rating column measures, then
 * the channel the retention curves are read from
 * (`workspace/docs/retention-curve.md`), and the recipe the editor's Clip
 * preview tool lays a video's preview with (`workspace/docs/clip-preview.md`;
 * Tyler, 8 Dec 2026: "the clips preview settings you should in youtube
 * settings page"), and Walk editing: Smooth every cut and the Review list's
 * finders (`workspace/docs/smooth-cuts.md`, `workspace/docs/review-list.md`),
 * and the Google Maps key the route map uses (`workspace/docs/route-map.md`).
 * Video and Viral each had
 * a YouTube tab of their own, and one app can hold only one tab of that name
 * (`workspace/docs/content-app.md`).
 */
export default function YoutubeSettings() {
  return (
    <CardGroup>
      <ViralYoutubeSettings />
      <TallyRatingSettings />
      <VideoYoutubeSettings />
      <ClipPreviewSettings />
      <WalkEditSettingsCard />
      <GoogleMapsKeyCard />
    </CardGroup>
  )
}
