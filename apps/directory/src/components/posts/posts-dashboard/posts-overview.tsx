import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { OverviewFigure } from "@/components/directory/overview-figure"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetGrid } from "@/components/shared/widgets/widget-grid"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { ErrorRow } from "@/components/ui/error-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import {
  getPostsDashboardErrorMessage,
  loadPostsOverview,
  type PostMove,
  type PostsOverview as Overview,
} from "@/lib/api/posts/posts-dashboard"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import { NOBODY_OPENS_DAYS } from "@/lib/posts/post-upkeep"
import { findPostsWidget, POSTS_WIDGET_OFFER, type PostsWidgetId } from "@/lib/posts/posts-dashboard-page"
import type { PostsSearch } from "@/lib/posts/posts-dashboard-search"
import { cn } from "@/lib/utils"

/**
 * The Posts dashboard's Overview (task posts/01, Parts 1, 37 and 38): the
 * site's widgets in the shell's grid, straight on the dashboard beside the
 * left page, as the Events dashboard's is. A row opens its post, and a figure
 * the list it counts.
 */
export function PostsOverview({
  layout,
  onChange,
}: {
  layout: WidgetLayout
  onChange: (layout: WidgetLayout) => void
}) {
  const navigate = useNavigate()
  const read = useLoad(loadPostsOverview, getPostsDashboardErrorMessage, { remember: "directory-posts-overview" })
  const go = (search: PostsSearch) => void navigate({ to: "/admin/posts", search })

  const draw = (id: PostsWidgetId) => {
    if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
    if (!read.data) return <Quiet>Reading…</Quiet>
    const data = read.data
    switch (id) {
      case "published-this-month":
        return (
          <OverviewFigure value={data.publishedThisMonth} line="Posts published this month" onPress={() => go({})} />
        )
      case "views-this-week":
        return (
          <OverviewFigure
            value={data.viewsThisWeek}
            line={weekLine(data)}
            onPress={() => go({ sort: "views", days: 7 })}
          />
        )
      case "unfinished": {
        const { idea, writing, ready } = data.unfinished
        return (
          <OverviewFigure
            value={idea + writing + ready}
            line={`${ready} ready, ${writing} writing, ${idea} ${plural(idea, "idea", "ideas")}`}
            onPress={() => go({ tab: ready ? "ready" : writing ? "writing" : "idea" })}
          />
        )
      }
      case "rising-falling":
        return <RisingAndFalling data={data} onOpen={(open) => go({ open })} />
      case "nobody-opens":
        return <NobodyOpens data={data} onOpen={(open) => go({ show: "nobody-opens", open })} />
      case "most-read":
        if (!data.mostRead.length) return <Quiet>No post has been visited in the last 30 days.</Quiet>
        return (
          <Scroll>
            {data.mostRead.map((row) => (
              <Row key={row.id} title={row.title} value={viewsText(row.views)} onPress={() => go({ open: row.id })} />
            ))}
          </Scroll>
        )
    }
  }

  return (
    <WidgetGrid
      offer={POSTS_WIDGET_OFFER}
      layout={layout}
      onChange={onChange}
      drawWidget={(id) => {
        const widget = findPostsWidget(id)
        if (!widget) return null
        const Icon = widget.icon
        return (
          <WidgetCard title={widget.label} icon={<Icon />} menu={<WidgetMenu title={widget.label} />}>
            {draw(widget.id)}
          </WidgetCard>
        )
      }}
    />
  )
}

const viewsText = (views: number) => `${views.toLocaleString()} ${plural(views, "view", "views")}`

/** "Up 206 on the week before". */
function weekLine({ viewsThisWeek, viewsWeekBefore }: Overview): string {
  const change = viewsThisWeek - viewsWeekBefore
  if (change === 0) return "Post views, the same as the week before"
  return `Post views, ${change > 0 ? "up" : "down"} ${Math.abs(change).toLocaleString()} on the week before`
}

function Scroll({ note, children }: { note?: string; children: React.ReactNode }) {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid p-1.5">
        {note ? <p className="px-1.5 pt-1 pb-1.5 text-sm text-muted-foreground">{note}</p> : null}
        {children}
      </div>
    </ScrollArea>
  )
}

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="p-3 text-sm text-muted-foreground">{children}</p>
}

function Row({
  title,
  line,
  value,
  tone,
  onPress,
}: {
  title: string
  line?: string
  value: string
  tone?: "up" | "down"
  onPress: () => void
}) {
  return (
    <button
      type="button"
      className="flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      onClick={onPress}
    >
      <span className="grid min-w-0 flex-1">
        <span className="truncate">{title}</span>
        {line ? <span className="truncate text-xs text-muted-foreground">{line}</span> : null}
      </span>
      <span
        className={cn(
          "shrink-0 tabular-nums",
          tone === "up" && "font-medium text-green-700 dark:text-green-400",
          tone === "down" && "font-medium text-red-700 dark:text-red-400",
          !tone && "rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
        )}
      >
        {value}
      </span>
    </button>
  )
}

function RisingAndFalling({ data, onOpen }: { data: Overview; onOpen: (id: string) => void }) {
  if (!data.rising.length && !data.falling.length) {
    return <Quiet>No post up for two weeks or more changed. This compares the last 7 days with the 7 before.</Quiet>
  }
  const row = (move: PostMove) => (
    <Row
      key={move.id}
      title={move.title}
      line={`${viewsText(move.views)}, ${(move.views - move.change).toLocaleString()} the week before`}
      value={`${move.change > 0 ? "+" : "−"}${Math.abs(move.change).toLocaleString()}`}
      tone={move.change > 0 ? "up" : "down"}
      onPress={() => onOpen(move.id)}
    />
  )
  return (
    <Scroll note="The last 7 days against the 7 before.">
      {data.rising.map(row)}
      {data.falling.map(row)}
    </Scroll>
  )
}

function NobodyOpens({ data, onOpen }: { data: Overview; onOpen: (id: string) => void }) {
  const { rows, total } = data.nobodyOpens
  if (!rows.length) {
    return <Quiet>Every post up for more than {NOBODY_OPENS_DAYS} days was opened in the last {NOBODY_OPENS_DAYS}.</Quiet>
  }
  return (
    <Scroll note={`${total.toLocaleString()} published for over ${NOBODY_OPENS_DAYS} days, with no views in the last ${NOBODY_OPENS_DAYS}.`}>
      {rows.map((row) => (
        <Row key={row.id} title={row.title} line={`Published ${formatDate(row.publishedAt)}`} value="0 views" onPress={() => onOpen(row.id)} />
      ))}
    </Scroll>
  )
}
