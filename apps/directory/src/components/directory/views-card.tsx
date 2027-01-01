import * as React from "react"
import { ChartColumnIcon, Loader2Icon } from "lucide-react"
import { Bar, BarChart, XAxis } from "recharts"

import { PanelCard } from "@/components/shared/panel-card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { ErrorRow } from "@/components/ui/error-row"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import { loadRecordViews } from "@/lib/api/directory/record-views"
import { plural } from "@/lib/format/plural"
import { useLoad } from "@/lib/hooks/use-load"
import { POST_VIEW_SPAN_LABELS, POST_VIEW_SPANS, type PostViews, type PostViewSpan, viewBars, type ViewedRecord } from "@/lib/posts/post-views"

const CONFIG: ChartConfig = { views: { label: "Views", color: "var(--primary)" } }
const SPAN_WORDS: Record<PostViewSpan, string> = { 7: "the last 7 days", 30: "the last 30 days", 365: "the last year" }

/**
 * How often visitors opened the record's page, a day or a month to a bar. The
 * last card of a record, folded until it is opened, which is when it is read.
 */
export function ViewsCard({ kind, id }: { kind: ViewedRecord; id: string }) {
  return (
    <PanelCard storageId={`${kind}-views`} icon={<ChartColumnIcon />} title="Views" startShut>
      <ViewsChart id={id} load={(record, days) => loadRecordViews(kind, record, days)} message={getDashboardErrorMessage} />
    </PanelCard>
  )
}

/** The chart alone, for a page whose own card is around it. */
export function ViewsChart({
  id,
  load,
  message,
}: {
  id: string
  load: (id: string, days: PostViewSpan) => Promise<PostViews>
  message: (error: unknown) => string
}) {
  const [days, setDays] = React.useState<PostViewSpan>(30)
  const read = useLoad(() => load(id, days), message, { keys: [id, days] })
  // The last answer stays while another span is read, and is never drawn as that span's.
  const views = read.data?.days === days ? read.data : null
  const bars = views ? viewBars(views, new Date()) : []
  return (
    <div className="grid gap-3">
      <Tabs
        value={String(days)}
        onValueChange={(value) => setDays(POST_VIEW_SPANS.find((span) => String(span) === value) ?? 30)}
      >
        <TabsList className="h-8 w-full" aria-label="Views over">
          {POST_VIEW_SPANS.map((span) => (
            <TabsTrigger key={span} value={String(span)}>
              {POST_VIEW_SPAN_LABELS[span]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {read.error ? (
        <ErrorRow message={read.error} onRetry={read.retry} />
      ) : !views ? (
        <div className="flex h-44 items-center justify-center">
          <Loader2Icon className="size-4 animate-spin text-muted-foreground" aria-label="Reading the views" />
        </div>
      ) : (
        <>
          <div>
            <p className="text-2xl font-semibold tabular-nums">{views.total.toLocaleString()}</p>
            <p className="text-sm text-muted-foreground">
              {plural(views.total, "view", "views")} in {SPAN_WORDS[days]}
              {days === 365 ? "" : `, ${views.previousTotal.toLocaleString()} in the ${days} days before`}
            </p>
          </div>
          {views.total ? (
            <ChartContainer config={CONFIG} className="aspect-auto h-32 w-full">
              <BarChart data={bars} margin={{ left: 12, right: 12, top: 4, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10 }}
                  interval={days === 30 ? 6 : days === 365 ? 1 : 0}
                />
                <ChartTooltip content={<ChartTooltipContent labelKey="label" />} />
                <Bar dataKey="views" fill="var(--color-views)" radius={[3, 3, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">Nobody has opened it in {SPAN_WORDS[days]}.</p>
          )}
        </>
      )}
    </div>
  )
}
