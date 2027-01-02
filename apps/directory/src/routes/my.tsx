import { createFileRoute, redirect } from "@tanstack/react-router"

import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { MyDashboardLayout } from "@/components/my-dashboard/my-dashboard-layout"
import { loadShellBootstrap } from "@/lib/api/shell"
import { isProfilePart, type ProfilePart } from "@/lib/my-dashboard/entries"
import { tabHoldsSomebodyElse } from "@/lib/nav/tab-person"

const PROFILE = "/my/profile"

/**
 * The signed-in pages under the site's own top bar (task directory/52): the
 * member dashboard, and the business dashboard under `/my/business`.
 *
 * It sits outside `_authenticated`, whose frame is the admin's, so it asks the
 * same four things itself: is somebody signed in, are they who this tab was
 * drawn for, is the site down for maintenance, and which part of Profile a
 * `?account=` link wants. The answers are never cached: `gcTime: 0` drops them
 * when the reader leaves for a public page.
 */
export const Route = createFileRoute("/my")({
  staleTime: 60_000,
  gcTime: 0,
  validateSearch: (search: Record<string, unknown>): { account?: ProfilePart; feedback?: string } => ({
    ...(isProfilePart(search.account) ? { account: search.account } : {}),
    // A notice about one piece of feedback, clicked in the bell.
    ...(typeof search.feedback === "string" && search.feedback.length <= 36 ? { feedback: search.feedback } : {}),
  }),
  beforeLoad: ({ location, search }) => {
    if (search.account && location.pathname.replace(/\/+$/, "") !== PROFILE) {
      throw redirect({ to: PROFILE, search: { account: search.account }, replace: true })
    }
  },
  loader: async ({ location }) => {
    const { user, settings, plan, announcements, viewedBy } = await loadShellBootstrap()
    if (!user) throw redirect({ to: "/login", search: { redirect: location.href }, replace: true })
    if (tabHoldsSomebodyElse(user.id)) throw redirect({ href: location.publicHref, reloadDocument: true, replace: true })
    if (settings?.maintenance.enabled && user.role !== "admin") throw redirect({ to: "/maintenance", replace: true })
    return { user, plan, announcements, viewedBy, passkeys: Boolean(settings?.passkeySignIn) }
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: MyRoute,
  errorComponent: DirectoryRouteError,
})

function MyRoute() {
  const { user, viewedBy, announcements } = Route.useLoaderData()
  const { feedback } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <MyDashboardLayout
      user={user}
      viewedBy={viewedBy}
      announcements={announcements}
      askedFeedback={feedback}
      onFeedbackClosed={() => void navigate({ to: ".", search: (was) => ({ ...was, feedback: undefined }), replace: true })}
    />
  )
}
