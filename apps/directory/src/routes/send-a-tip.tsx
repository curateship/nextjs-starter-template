import { createFileRoute, notFound } from "@tanstack/react-router"

import { SendATipForm } from "@/components/city-tracker/public/send-a-tip-form"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { PublicTitleBand } from "@/components/shared/public-title-band"
import { loadSendATipForm } from "@/lib/api/city-tracker/tips"
import { requirePageVisible } from "@/lib/api/content/pages"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"

/**
 * The public form for a tip (task city-tracker/01, Part 12). It needs this
 * page on and the City tracker page on. The endpoint behind the form checks
 * both again.
 */
export const Route = createFileRoute("/send-a-tip")({
  loader: async () => {
    const [, , form] = await Promise.all([requirePageVisible("/send-a-tip"), requirePageVisible("/city-tracker"), loadSendATipForm()])
    if (!form) throw notFound()
    return form
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    return directoryHead(
      directoryTitle("Send a tip", loaderData.siteName),
      directoryDescription(`Tell ${loaderData.siteName} what is opening, being built or closing. Each tip is read before anything changes.`)
    )
  },
  component: SendATipRoute,
  errorComponent: DirectoryRouteError,
})

function SendATipRoute() {
  const form = Route.useLoaderData()
  return (
    <DirectoryFrame
      hero={
        <PublicTitleBand
          crumbs={
            <DirectoryBreadcrumbs
              crumbs={[{ label: form.siteName, home: true }, { label: "City tracker", cityTracker: true }, { label: "Send a tip" }]}
              inBand
            />
          }
          title="Send a tip"
          intro="Seen a new sign, a crane or a locked door? Tell us."
        />
      }
    >
      <SendATipForm form={form} />
    </DirectoryFrame>
  )
}
