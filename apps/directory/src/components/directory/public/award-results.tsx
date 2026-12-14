import { ListingGrid } from "@/components/directory/public/listing-grid"
import type { PublicAwardPage } from "@/lib/api/directory/awards"

/**
 * A vote's results once voting has closed: each question's winner, then its
 * finalists, as the cards every listing grid draws. The order only, never the
 * numbers (Tyler, 13 Dec 2026: "Order only"). Places with equal votes share a
 * place, so a question can have two winners. A place unpublished since keeps
 * its badge and leaves this page.
 */
export function AwardResults({ results }: { results: NonNullable<PublicAwardPage["results"]> }) {
  return (
    <div className="grid gap-10">
      {results.map((result) => {
        const winners = result.places.filter((row) => row.place === "winner").map((row) => row.listing)
        const finalists = result.places.filter((row) => row.place === "finalist").map((row) => row.listing)
        return (
          <section key={result.questionId} aria-labelledby={`result-${result.questionId}`} className="grid gap-4">
            <h2 id={`result-${result.questionId}`} className="text-xl font-semibold">
              {result.title}
            </h2>
            {!result.decided ? (
              <p className="text-sm text-muted-foreground">Nobody won this one: no votes were counted.</p>
            ) : winners.length === 0 && finalists.length === 0 ? (
              // Every place it gave has since left the directory.
              <p className="text-sm text-muted-foreground">The places that won this one are no longer listed.</p>
            ) : (
              <>
                {winners.length ? (
                  <>
                    <h3 className="text-sm font-medium text-muted-foreground">{winners.length === 1 ? "Winner" : "Winners, tied"}</h3>
                    <ListingGrid listings={winners} emptyMessage="" />
                  </>
                ) : null}
                {finalists.length ? (
                  <>
                    <h3 className="text-sm font-medium text-muted-foreground">Finalists</h3>
                    <ListingGrid listings={finalists} emptyMessage="" />
                  </>
                ) : null}
              </>
            )}
          </section>
        )
      })}
    </div>
  )
}
