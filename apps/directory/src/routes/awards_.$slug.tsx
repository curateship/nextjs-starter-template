import { createFileRoute, notFound } from "@tanstack/react-router"

import { AwardBallot } from "@/components/directory/public/award-ballot"
import { AwardResults } from "@/components/directory/public/award-results"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { PublicTitleBand } from "@/components/shared/public-title-band"
import { Card, CardContent } from "@/components/ui/card"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadAward } from "@/lib/api/directory/awards"
import { awardStageLine } from "@/lib/directory/awards"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"

/**
 * One readers' choice award at /awards/<address> (Tyler's picks, 13 Dec 2026).
 *
 * - **Before voting opens:** the questions and when voting opens.
 * - **While it is open:** what to do (the award's intro, or one line of ours
 *   when it has none), then the ballot: one card of places per question, and
 *   the email card. No count or order shows anywhere.
 * - **Once it has closed:** the results, each question's winner and two
 *   finalists, in order only.
 *
 * An owner's "Vote for us" link adds `?for=<listing address>`, which picks
 * their place in every question it is on the ballot for. It follows the
 * Awards page's on/off switch, and a draft, a missing address and another
 * site's award all answer the same not-found page.
 */

/** The line under an open award's title when the admin wrote no intro. */
const AWARD_HOW_TO_VOTE =
  "Pick your favourite place in each category you know, then confirm with your email. The winners show here when voting closes."
type AwardSearch = { for?: string }

export const Route = createFileRoute("/awards_/$slug")({
  validateSearch: (search: Record<string, unknown>): AwardSearch =>
    typeof search.for === "string" && search.for.length > 0 && search.for.length <= 160 ? { for: search.for } : {},
  loaderDeps: ({ search }) => ({ for: search.for }),
  loader: async ({ params, deps }) => {
    const [, page] = await Promise.all([requirePageVisible("/awards"), loadAward(params.slug, deps.for)])
    if (!page) throw notFound()
    return page
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { award, site } = loaderData
    return directoryHead(
      directoryTitle(award.title, site.name),
      directoryDescription(award.intro, `Vote in ${award.title} on ${site.name}.`)
    )
  },
  component: AwardRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function AwardRoute() {
  const { site, award, questions, picked, results } = Route.useLoaderData()

  return (
    <DirectoryFrame
      hero={
        <PublicTitleBand
          crumbs={
            <DirectoryBreadcrumbs
              crumbs={[{ label: site.name, home: true }, { label: "Awards", awards: true }, { label: award.title }]}
              inBand
            />
          }
          title={award.title}
          intro={
            <div className="flex max-w-prose flex-col gap-2">
              {award.intro ? (
                // Plain text, drawn as text.
                <p className="text-base whitespace-pre-line text-muted-foreground">{award.intro}</p>
              ) : award.stage === "open" ? (
                // An award with no intro of its own still says what to do.
                <p className="text-base text-muted-foreground">{AWARD_HOW_TO_VOTE}</p>
              ) : null}
              <p className="text-sm text-muted-foreground">{awardStageLine(award)}</p>
            </div>
          }
        />
      }
    >
      {award.stage === "open" ? (
        <AwardBallot awardId={award.id} questions={questions} picked={picked} siteName={site.name} />
      ) : award.stage === "closed" && results ? (
        <AwardResults results={results} />
      ) : (
        <Card>
          <CardContent className="grid gap-3">
            <h2 className="text-base font-semibold">The questions</h2>
            <ul className="grid gap-1 text-sm">
              {questions.map((question) => (
                <li key={question.id}>
                  {question.title}
                  <span className="text-muted-foreground">
                    {" "}
                    · {question.ballot === 1 ? "1 place on the ballot" : `${question.ballot} places on the ballot`}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </DirectoryFrame>
  )
}
