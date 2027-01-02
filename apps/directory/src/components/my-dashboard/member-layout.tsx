import { Link, Outlet } from "@tanstack/react-router"
import {
  BookmarkIcon,
  BriefcaseBusinessIcon,
  CalendarCheckIcon,
  CircleHelpIcon,
  CircleUserIcon,
  HouseIcon,
  LayoutDashboardIcon,
  SendIcon,
  StoreIcon,
  TicketPercentIcon,
  type LucideIcon,
} from "lucide-react"

import { DashboardColumns } from "@/components/my-dashboard/dashboard-menu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import type { AuthUser } from "@/lib/api/auth/auth"
import type { MyFrame } from "@/lib/api/my-dashboard/my-dashboard"
import { shownPageWords, withFirstName } from "@/lib/directory/page-words"
import { MEMBER_ENTRY_LABELS, MEMBER_ENTRY_PATHS, type MemberEntry } from "@/lib/my-dashboard/entries"

const ICONS: Record<MemberEntry, LucideIcon> = {
  overview: LayoutDashboardIcon,
  saved: BookmarkIcon,
  enquiries: HouseIcon,
  applications: BriefcaseBusinessIcon,
  codes: TicketPercentIcon,
  events: CalendarCheckIcon,
  sent: SendIcon,
  help: CircleHelpIcon,
  profile: CircleUserIcon,
}

/** The member dashboard's heading and left list, around whichever of its pages is open. */
export function MemberLayout({ user, siteName, frame }: { user: AuthUser; siteName: string; frame: MyFrame }) {
  const words = shownPageWords("my", frame.words, siteName)
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="size-10">
            {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
            <AvatarFallback>{(user.name || user.email).charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{withFirstName(words.title, user.name)}</h1>
            <p className="text-sm text-muted-foreground wrap-anywhere">{words.intro}</p>
          </div>
        </div>
        {frame.business ? (
          <Button asChild variant="outline">
            <Link to="/my/business" search={{}}>
              <StoreIcon />
              Open business dashboard
            </Link>
          </Button>
        ) : null}
      </div>
      <DashboardColumns
        label="Your account"
        entries={frame.entries.map((entry) => ({
          label: MEMBER_ENTRY_LABELS[entry],
          to: MEMBER_ENTRY_PATHS[entry],
          icon: ICONS[entry],
          count: entry === "codes" ? { of: frame.codesToUse, words: "still to use" } : undefined,
        }))}
      >
        <Outlet />
      </DashboardColumns>
    </>
  )
}
