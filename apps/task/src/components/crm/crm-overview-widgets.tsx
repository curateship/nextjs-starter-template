import * as React from "react"

import { EmptyChart } from "@/components/shared/dashboard/chart-card"
import { DailyBarChart } from "@/components/shared/dashboard/daily-bar-chart"
import { NumberCard } from "@/components/shared/three-panel/number-card"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import type { ChartConfig } from "@/components/ui/chart"
import type { CrmOverviewFigures } from "@/lib/api/crm/overview"
import { CRM_SHELL_WIDGETS, type CrmShellWidgetId } from "@/lib/admin-dashboard/overview-widgets"
import type { CrmInboxView } from "@/lib/crm/crm-search"
import { plural } from "@/lib/format/plural"

const CRM_WIDGET_BY_ID = new Map<string, (typeof CRM_SHELL_WIDGETS)[number]>(
  CRM_SHELL_WIDGETS.map((widget) => [widget.id, widget])
)

const mailConfig: ChartConfig = {
  mail: { label: "Mail in", color: "var(--primary)" },
}

/**
 * One of the CRM Overview's own widgets (CRM task 38, part 2), drawn for
 * `WidgetGrid`'s `drawWidget` when `isCrmShellWidgetId` says the id is one of
 * the shell's; any other id is the app's, which the grid draws itself.
 */
export function CrmOverviewWidget({
  id,
  figures,
  onOpenInbox,
}: {
  id: CrmShellWidgetId
  figures: CrmOverviewFigures
  onOpenInbox: (view: CrmInboxView) => void
}) {
  const widget = CRM_WIDGET_BY_ID.get(id)!
  const Icon = widget.icon
  const card = (body: React.ReactNode) => (
    <WidgetCard title={widget.label} icon={<Icon />} menu={<WidgetMenu title={widget.label} />}>
      {body}
    </WidgetCard>
  )

  switch (id) {
    case "unread":
      return card(
        <NumberCard
          value={figures.unread}
          line={plural(figures.unread, "conversation is unread", "conversations are unread")}
          onOpen={() => onOpenInbox("unread")}
        />
      )
    case "waiting":
      return card(
        figures.waitingOn ? (
          <NumberCard
            value={figures.waiting}
            line={plural(figures.waiting, "person is waiting for an answer", "people are waiting for an answer")}
            onOpen={() => onOpenInbox("waiting")}
          />
        ) : (
          <p className="p-3 text-sm text-muted-foreground">
            Unanswered mail is switched off in the CRM settings, so nobody counts as waiting.
          </p>
        )
      )
    case "mail-per-day":
      return card(
        <div className="flex min-h-0 flex-1 flex-col p-3">
          {figures.mailPerDay.some((point) => point.mail > 0) ? (
            <DailyBarChart
              className="h-60 w-full min-w-0 @3xl:h-full @3xl:min-h-0"
              daily={figures.mailPerDay}
              config={mailConfig}
              bars={[{ key: "mail", value: (point) => point.mail }]}
              yAxisWidth={28}
            />
          ) : (
            <EmptyChart message="No mail has come in over the last 30 days." />
          )}
        </div>
      )
    case "first-answer":
      return card(
        figures.typicalFirstAnswerMs === null ? (
          <p className="p-3 text-sm text-muted-foreground">
            No answers yet. Conversations that started in the last 30 days show here once you reply to them.
          </p>
        ) : (
          <NumberCard
            value={answerTimeWords(figures.typicalFirstAnswerMs)}
            line={`is the typical wait for a first answer, over ${figures.answered.toLocaleString()} ${
              plural(figures.answered, "conversation")
            } in the last 30 days`}
          />
        )
      )
  }
}

/**
 * A wait in words a person says: "40 minutes", "3 hours", "2 days". Rounded to
 * the unit that carries it, because "3 hours 12 minutes" is more exact than a
 * middle of thirty conversations can honestly be.
 */
function answerTimeWords(milliseconds: number): string {
  const minutes = Math.max(1, Math.round(milliseconds / 60_000))
  if (minutes < 60) return `${minutes} ${plural(minutes, "minute")}`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} ${plural(hours, "hour")}`
  const days = Math.round(hours / 24)
  return `${days} days`
}
