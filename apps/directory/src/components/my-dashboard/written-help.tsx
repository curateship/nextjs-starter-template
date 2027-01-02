import { FrontPageRows } from "@/components/marketing/front-page-rows"
import { WrittenPagePicture } from "@/components/pages/written-page-picture"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { HelpPage } from "@/lib/api/my-dashboard/my-dashboard"

/** The page the admin wrote at /help, drawn as it is at its own address (task directory/52, Part 38). */
export function WrittenHelp({ help }: { help: HelpPage | null }) {
  // The left list has no Help then. Somebody kept the address, or it was switched off a moment ago.
  if (!help) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>There is no help page</CardTitle>
          <CardDescription>This site has not written one.</CardDescription>
        </CardHeader>
      </Card>
    )
  }
  return (
    <div className="min-w-0">
      <WrittenPagePicture image={help.page.image} alt={help.page.imageAlt} title={help.page.title} />
      <FrontPageRows rows={help.blocks} listedPages={help.listedPages} />
    </div>
  )
}
