import { YoutubeChannelBand } from "@/components/video-retention/youtube-channel-card"
import { YoutubeKeyBand } from "@/components/viral/settings/youtube-settings"
import type { YoutubeFailure } from "@/lib/content-app/app-settings"

/**
 * YouTube in the ⋮ of Projects: YT Channel Tracker's key and today's units
 * (`workspace/docs/tools.md`), then the channel the retention curves are read
 * from (`workspace/docs/retention-curve.md`), where Google's sign-in comes back.
 */
export default function YoutubeSettings({ failure }: { failure?: YoutubeFailure }) {
  return (
    <>
      <YoutubeKeyBand />
      <YoutubeChannelBand failure={failure} />
    </>
  )
}
