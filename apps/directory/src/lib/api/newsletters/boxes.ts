import { createServerFn } from "@tanstack/react-start"

import type { BoxPlace } from "@/lib/newsletters/settings"
import { visitorSite } from "@/server/directory/public"
import { openSignUpBoxes, type PublicSignUpBox } from "@/server/newsletters/boxes"

/** The sign-up boxes of the site being visited (Parts 54 to 56). Open to anybody and written down in `src/app/open-endpoints.ts`. */

type SignUpBoxes = { siteName: string; boxes: Partial<Record<BoxPlace, PublicSignUpBox>> }

const boxesFn = createServerFn({ method: "GET" }).handler(async (): Promise<SignUpBoxes | null> => {
  const site = await visitorSite()
  return site ? { siteName: site.name, boxes: await openSignUpBoxes(site.id) } : null
})

/** Every box that is on, in one answer, so the footer knows what the page above it draws. */
export function loadSignUpBoxes() {
  return boxesFn()
}
