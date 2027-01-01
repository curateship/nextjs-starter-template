import { ChartLineIcon, HashIcon, BookOpenIcon } from "lucide-react"

import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import type { Figure } from "@/components/social/commenting/commenting-types"
import { DayLines } from "@/components/social/day-lines"
import { PostedRecord } from "@/components/social/own-posts/own-post-records"
import type { OwnPost } from "@/components/social/own-posts/own-posts-types"
import type { ChartConfig } from "@/components/ui/chart"
import type { MediumArticleView, MediumModuleView } from "@/lib/api/social/medium"

import { MediumArticleDraft } from "./medium-article-draft"
import { IncomingAnswer } from "./medium-responses"

const chartConfig: ChartConfig = {
  views: { label: "Views", color: "var(--foreground)" },
  reads: { label: "Reads", color: "var(--chart-3)" },
  claps: { label: "Claps", color: "var(--destructive)" },
}

/** An article of the accounts' own: a draft to write, or one that is up with its numbers and the responses under it. */
export function MediumArticleRecord({
  projectId,
  row,
  article,
  accounts,
  publications,
  figures,
  actions,
  onChanged,
}: {
  projectId: string
  row: OwnPost
  article: MediumArticleView
  accounts: MediumModuleView["accounts"]
  publications: MediumModuleView["publications"]
  figures: Figure[]
  actions: RecordAction[]
  onChanged: () => Promise<void>
}) {
  if (article.status !== "published") {
    return <MediumArticleDraft projectId={projectId} article={article} accounts={accounts} publications={publications} title={row.title} status={row.status} actions={actions} onChanged={onChanged} />
  }
  const { account } = article
  const data = article.readings.map((reading) => ({ at: new Date(`${reading.readOn}T12:00:00Z`).getTime(), views: reading.views, reads: reading.reads, claps: reading.claps }))
  const publication = article.publicationSlug ? (publications.find((each) => each.slug === article.publicationSlug)?.name ?? article.publicationSlug) : null
  return (
    <PostedRecord
      network="medium"
      post={row}
      facts={
        <>
          {publication ? <PropertyFact icon={<BookOpenIcon />} label="Publication" value={publication} /> : null}
          {article.tags.length ? <PropertyFact icon={<HashIcon />} label="Tags" value={article.tags.join(", ")} tip={article.tags.join(", ")} /> : null}
        </>
      }
      figures={figures}
      checkedAt={article.numbersReadAt}
      words={
        <>
          {article.subtitle ? <p className="text-sm text-muted-foreground">{article.subtitle}</p> : null}
          <p className="text-sm whitespace-pre-wrap wrap-anywhere">{article.body}</p>
        </>
      }
      replies={{
        title: "Responses under it",
        none: "Nobody has responded yet.",
        rows:
          article.incoming?.flatMap((item) =>
            account
              ? [
                  <IncomingAnswer
                    key={item.id}
                    projectId={projectId}
                    accountId={account.id}
                    under={{ articleId: article.id }}
                    title={article.title}
                    mine={article.body.slice(0, 2_000)}
                    item={item}
                    onChanged={onChanged}
                  />,
                ]
              : []
          ) ?? null,
      }}
      actions={actions}
    >
      <PanelCard icon={<ChartLineIcon />} storageId="content-own-article-weeks" title="Week by week" tip="Views and reads are only shown to the writer, so they come from the account's own browser.">
        {data.length > 1 ? (
          <DayLines data={data} config={chartConfig} lines={["views", "reads", "claps"]} className="h-[200px]" yWidth={36} />
        ) : (
          <p className="text-sm text-muted-foreground">The chart draws once the article has been read on two different days.</p>
        )}
      </PanelCard>
    </PostedRecord>
  )
}
