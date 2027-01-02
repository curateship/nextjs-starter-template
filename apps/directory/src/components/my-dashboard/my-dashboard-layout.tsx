import * as React from "react"
import { Outlet, useRouter } from "@tanstack/react-router"
import { EyeIcon, Loader2Icon } from "lucide-react"

import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { FeedbackModal } from "@/components/feedback/feedback-modal"
import { AnnouncementBanners } from "@/components/shell/announcement-banner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import type { AuthUser } from "@/lib/api/auth/auth"
import { announcementLevelBannerClassNames, type UserAnnouncement } from "@/lib/announcement"
import { useStopViewingAs } from "@/lib/hooks/use-stop-viewing-as"
import { keepTabPerson } from "@/lib/nav/tab-person"
import { roleMay } from "@/lib/roles"

type OpenFeedback = (feedbackId?: string) => void

const FeedbackContext = React.createContext<OpenFeedback>(() => {})

/** Opens the feedback window, at one item when its id is given. */
export const useMyFeedback = () => React.useContext(FeedbackContext)

/**
 * What every signed-in page under the site's own top bar has around it (task
 * directory/52): who is being viewed, the site's announcements, and the
 * feedback window. The pages themselves draw their heading and left list.
 */
export function MyDashboardLayout({
  user,
  viewedBy,
  announcements,
  askedFeedback,
  onFeedbackClosed,
}: {
  user: AuthUser
  viewedBy: { name: string } | null
  announcements: UserAnnouncement[]
  /** The item a notice in the bell was about. It is in the address, so it opens from any page. */
  askedFeedback?: string
  onFeedbackClosed: () => void
}) {
  const router = useRouter()
  const [feedback, setFeedback] = React.useState<{ open: boolean; id: string | null }>({ open: false, id: null })
  const openFeedback = React.useCallback<OpenFeedback>((id) => setFeedback({ open: true, id: id ?? null }), [])
  React.useEffect(() => keepTabPerson(user.id), [user.id])

  return (
    <FeedbackContext.Provider value={openFeedback}>
      <DirectoryFrame>
        {viewedBy ? <ViewedAs member={user} admin={viewedBy.name} /> : null}
        <AnnouncementBanners key={announcements.map((item) => item.id).join("|")} announcements={announcements} />
        <Outlet />
      </DirectoryFrame>
      {roleMay(user.role, "feedback") ? (
        <FeedbackModal
          open={feedback.open || Boolean(askedFeedback)}
          onOpenChange={(open) => {
            setFeedback((was) => ({ ...was, open }))
            if (!open && askedFeedback) onFeedbackClosed()
          }}
          targetFeedbackId={askedFeedback ?? feedback.id}
          currentUserName={user.name}
          onMutated={() => void router.invalidate()}
        />
      ) : null}
    </FeedbackContext.Provider>
  )
}

/** The public top bar has no room for the admin frame's reminder, so these pages say it themselves, with the way out. */
function ViewedAs({ member, admin }: { member: AuthUser; admin: string }) {
  const { leaving, stopViewing } = useStopViewingAs()
  return (
    <Card size="sm" className={announcementLevelBannerClassNames.warning}>
      <CardContent className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="flex min-w-0 items-center gap-2">
          <EyeIcon className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 wrap-anywhere">
            Viewing as {member.name || member.email} ({member.email}). Everything you do here is done as them. You are signed in as {admin}.
          </span>
        </p>
        <Button type="button" variant="outline" disabled={leaving} onClick={() => void stopViewing()}>
          {leaving ? <Loader2Icon className="animate-spin" /> : null}
          Stop viewing
        </Button>
      </CardContent>
    </Card>
  )
}
