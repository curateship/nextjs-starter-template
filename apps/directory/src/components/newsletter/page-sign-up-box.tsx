import { NewsletterBox, usePageHasBox } from "@/components/newsletter/newsletter-box"
import { loadSignUpBoxes } from "@/lib/api/newsletters/boxes"
import { useLoad } from "@/lib/hooks/use-load"
import type { BoxPlace } from "@/lib/newsletters/settings"

/**
 * The sign-up box of a page, or of the footer (task newsletters/01, Parts 54
 * and 55). It asks for itself once the page is there, so no page waits for it,
 * and one answer covers every page of a visit. A box that is off, or an answer
 * that never comes, draws nothing.
 */
const useBoxes = () => useLoad(loadSignUpBoxes, () => "", { remember: "sign-up-boxes" }).data

/** Where a page's box was, kept with whoever joins and shown under Subscribers. */
const SOURCES = {
  events: "Events page",
  deals: "Deals page",
  "real-estate": "Real estate page",
  jobs: "Jobs page",
  people: "People page",
} as const satisfies Partial<Record<BoxPlace, string>>

export function PageSignUpBox({ place }: { place: keyof typeof SOURCES }) {
  const loaded = useBoxes()
  const box = loaded?.boxes[place]
  return loaded && box ? <NewsletterBox {...box} siteName={loaded.siteName} source={SOURCES[place]} /> : null
}

/** The footer's box. A page with a box of its own shows that one, never two. */
export default function FooterSignUpBox() {
  const loaded = useBoxes()
  const pageHasOne = usePageHasBox()
  const box = loaded?.boxes.footer
  return loaded && box && !pageHasOne ? (
    <div className="w-full max-w-xl text-left">
      <NewsletterBox {...box} siteName={loaded.siteName} source="Footer" inFooter />
    </div>
  ) : null
}
