import { useNavigate } from "@tanstack/react-router"

import { NumberCard } from "@/components/shared/three-panel/number-card"
import { DashboardOverview, NeedsYouCard, OverviewList, weekAgainstLast } from "@/components/shared/three-panel/overview"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import {
  loadPostsOverview,
  type PostMove,
  type PostsOverview as Overview,
} from "@/lib/api/posts/posts-dashboard"
import { viewsText } from "@/lib/directory/listing-sort"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import { NOBODY_OPENS_DAYS } from "@/lib/posts/post-upkeep"
import { POSTS_WIDGET_OFFER, type PostsWidgetId } from "@/lib/posts/posts-dashboard-page"
import type { PostsSearch } from "@/lib/posts/posts-dashboard-search"

/** The Posts dashboard's Overview (task posts/01, Parts 1, 37 and 38), on the shell's shared page. */
export function PostsOverview({ layout, onChange }: { layout: WidgetLayout; onChange: (layout: WidgetLayout) => void }) {
  const navigate = useNavigate()
  const read = useLoad(loadPostsOverview, getDashboardErrorMessage, { remember: "directory-posts-overview" })
  const go = (search: PostsSearch) => void navigate({ to: "/admin/posts", search })
  const move = (post: PostMove) => ({
    key: post.id,
    title: post.title,
    line: `${viewsText(post.views)}, ${(post.views - post.change).toLocaleString()} the week before`,
    value: `${post.change > 0 ? "+" : "−"}${Math.abs(post.change).toLocaleString()}`,
    tone: post.change > 0 ? ("up" as const) : ("down" as const),
    onOpen: () => go({ open: post.id }),
  })

  return (
    <DashboardOverview<PostsWidgetId, Overview>
      offer={POSTS_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      read={read}
      draw={{
        // Some wait because of what is missing or how old they are, which has no one day it began.
        "needs-you": (data) => <NeedsYouCard waiting={data.waiting} oldest={null} onOpen={() => go({ tab: "needs-you" })} />,
        "views-this-week": (data) => (
          <NumberCard
            value={data.viewsThisWeek}
            line={weekAgainstLast(data.viewsThisWeek, data.viewsWeekBefore)}
            onOpen={() => go({ sort: "views", days: 7 })}
          />
        ),
        "published-this-month": (data) => <NumberCard value={data.publishedThisMonth} line="Posts published this month" onOpen={() => go({})} />,
        unfinished: ({ unfinished: { idea, writing, ready } }) => (
          <NumberCard
            value={idea + writing + ready}
            line={`${ready} ready, ${writing} writing, ${idea} ${plural(idea, "idea", "ideas")}`}
            onOpen={() => go({ tab: ready ? "ready" : writing ? "writing" : "idea" })}
          />
        ),
        "rising-falling": (data) => (
          <OverviewList
            empty="No post up for two weeks or more changed. This compares the last 7 days with the 7 before."
            note="The last 7 days against the 7 before."
            rows={[...data.rising, ...data.falling].map(move)}
            onSeeAll={() => go({ sort: "views", days: 7 })}
          />
        ),
        "nobody-opens": ({ nobodyOpens: { rows, total } }) => (
          <OverviewList
            empty={`Every post up for more than ${NOBODY_OPENS_DAYS} days was opened in the last ${NOBODY_OPENS_DAYS}.`}
            note={`${total.toLocaleString()} published for over ${NOBODY_OPENS_DAYS} days, with no views in the last ${NOBODY_OPENS_DAYS}.`}
            rows={rows.map((post) => ({
              key: post.id,
              title: post.title,
              line: `Published ${formatDate(post.publishedAt)}`,
              value: viewsText(0),
              onOpen: () => go({ show: "nobody-opens", open: post.id }),
            }))}
            onSeeAll={() => go({ show: "nobody-opens" })}
          />
        ),
        "most-read": (data) => (
          <OverviewList
            empty="No post has been visited in the last 30 days."
            rows={data.mostRead.map((post) => ({
              key: post.id,
              title: post.title,
              value: viewsText(post.views),
              onOpen: () => go({ open: post.id }),
            }))}
            onSeeAll={() => go({ sort: "views", days: 30 })}
          />
        ),
      }}
    />
  )
}
