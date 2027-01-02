import { encode } from "uqr"

import { escapeHtml } from "@/lib/email/escape-html"
import { findCurrentUser } from "@/server/auth/security"
import { awardsAccessFor, readAwardPoster, type AwardPoster } from "@/server/directory/awards"
import type { VisitorSite } from "@/server/directory/public"

/**
 * The poster an owner prints from the business dashboard while a vote is open: "Vote for
 * Cafe Uno", the questions it is on the ballot for, a QR of the owner's "Vote
 * for us" link, and when voting closes (Tyler's pick, 13 Dec 2026: "Vote for
 * us link and QR poster").
 *
 * A plain page rather than one of the app's own, so printing it prints the
 * poster and nothing else: no site header, menu or footer. The QR is black on
 * white whatever the colour mode, for the reason `qr-code.tsx` gives.
 */
export function renderAwardPosterHtml(poster: AwardPoster): string {
  const qr = encode(poster.voteUrl, { ecc: "M", border: 4 })
  const squares: string[] = []
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.data[y]?.[x]) squares.push(`M${x} ${y}h1v1h-1z`)
    }
  }
  const questions = poster.questions.map(escapeHtml).join(" · ")
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Vote for ${escapeHtml(poster.listingTitle)}</title><style>
*{box-sizing:border-box}html,body{margin:0;background:#fff;color:#111827;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:640px;margin:0 auto;padding:48px 24px;text-align:center}
.kicker{margin:0;font-size:16px;color:#4b5563}h1{margin:12px 0 8px;font-size:40px;line-height:1.15}
.questions{margin:0 0 24px;font-size:20px;font-weight:600}
svg{display:block;width:320px;max-width:100%;height:auto;margin:0 auto}
.scan{margin:20px 0 4px;font-size:18px}.closes{margin:0;font-size:14px;color:#4b5563}.url{margin:16px 0 0;font-size:12px;color:#6b7280;word-break:break-all}
.print{margin-top:32px;padding:8px 16px;font:inherit;font-size:14px;border:1px solid #d1d5db;border-radius:8px;background:#fff;cursor:pointer}
@media print{.print{display:none}main{padding-top:0}}
</style></head><body><main>
<p class="kicker">${escapeHtml(poster.awardTitle)} · ${escapeHtml(poster.siteName)}</p>
<h1>Vote for ${escapeHtml(poster.listingTitle)}</h1>
<p class="questions">${questions}</p>
<svg viewBox="0 0 ${qr.size} ${qr.size}" role="img" aria-label="QR code that opens the award's page" shape-rendering="crispEdges"><rect width="${qr.size}" height="${qr.size}" fill="#ffffff"/><path d="${squares.join("")}" fill="#000000"/></svg>
<p class="scan">Scan to vote. It takes a minute and an email address.</p>
<p class="closes">Voting closes ${escapeHtml(`${poster.closesText} ${poster.zone}`)}.</p>
<p class="url">${escapeHtml(poster.voteUrl)}</p>
<button class="print" type="button" onclick="window.print()">Print this poster</button>
</main></body></html>`
}

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  // The one inline handler is the Print button.
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; script-src-attr 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Cache-Control": "no-store",
}

/** The route's work: the poster, or a plain not-found while there is nothing to print. */
export async function awardPosterResponse(input: {
  site: VisitorSite | null
  slug: string
  forListing: string | null
}): Promise<Response> {
  const missing = () =>
    new Response("There is no poster at this address. Voting may have closed.", {
      status: 404,
      headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" },
    })
  if (!input.site || !input.forListing) return missing()
  const open = await awardsAccessFor(input.site.id, async () => Boolean(await findCurrentUser().catch(() => null)))
  if (!open) return missing()
  const poster = await readAwardPoster(input.site, input.slug, input.forListing)
  if (!poster) return missing()
  return new Response(renderAwardPosterHtml(poster), { status: 200, headers: HEADERS })
}
