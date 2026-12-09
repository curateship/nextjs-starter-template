import { TvIcon } from "lucide-react"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import type { RedditAccountRow } from "@/lib/api/social/reddit-accounts"
import { handleWords } from "@/lib/social/networks"
import { countWords } from "@/lib/social/phone-apps"
import { postedDateText } from "@/lib/social/wording"

/**
 * A YouTube account's own card, as X and LinkedIn have theirs: whether it is
 * signed in, its subscribers and its last upload, and, until it is signed in,
 * how to sign it in. A Ready YouTube account showed only its header and its
 * footer (polish batch 12, 1 Dec 2026). Project, Runs on and the rest stay in
 * the ⋮ (Tyler, 1 Dec 2026: "all these should be in the 3 dot dropdown").
 */
export function YoutubeAccountCard({ account }: { account: RedditAccountRow }) {
  const signedIn = Boolean(account.handle)
  return (
    <PanelCard icon={<TvIcon />} storageId="promo-account-youtube" title="On YouTube">
      <div className="grid gap-2">
        <DetailRows>
          <DetailRow label="Signed in" value={signedIn ? handleWords("youtube", account.handle) : "Not yet"} />
          <DetailRow label="Subscribers" value={account.followers === null ? "Not read yet" : countWords(account.followers)} />
          <DetailRow label="Last upload" value={account.lastPostedAt ? postedDateText(new Date(account.lastPostedAt)) : "None yet"} />
        </DetailRows>
        {signedIn ? null : (
          <DetailNote>
            {account.profile
              ? `Sign in to YouTube in its browser profile, ${account.profile.name}, then press Check now.`
              : "Pick a browser profile under Runs on in its ⋮, sign in to YouTube there, then press Check now."}
          </DetailNote>
        )}
      </div>
    </PanelCard>
  )
}
