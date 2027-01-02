import { useNavigate } from "@tanstack/react-router"
import {
  BlocksIcon,
  ChartNoAxesColumnIcon,
  ExternalLinkIcon,
  EyeIcon,
  LinkIcon,
  PanelsTopLeftIcon,
  SettingsIcon,
  Trash2Icon,
  TypeIcon,
  WrenchIcon,
} from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { useShellConfigPatch } from "@/components/settings/use-shell-config-patch"
import { ActionQuestion } from "@/components/shared/action-question"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { getWrittenPageErrorMessage, type PublicPageRow } from "@/lib/api/content/pages"
import { plural } from "@/lib/format/plural"
import { useSiteAddress } from "@/lib/hooks/use-site-address"
import { pageGroup } from "@/lib/pages/page-groups"
import {
  PAGE_VISIBILITIES,
  PAGE_VISIBILITY_LABELS,
  type PageVisibility,
} from "@/lib/pages/page-visibility"
import { MAX_PUBLIC_SYSTEM_BODY_LENGTH, MAX_PUBLIC_SYSTEM_HEADING_LENGTH } from "@/lib/pages/public-metadata"
import { pageEditSearch } from "@/lib/admin-dashboard/page-edit-search"
import { hasSystemPageCopy, SYSTEM_PAGE_COPY } from "@/lib/pages/system-page-copy"

/** What Delete asks, the same from a row and from the open page's footer. */
export function deletePageQuestion(page: Pick<PublicPageRow, "name" | "path"> | null) {
  return {
    title: "Delete this page?",
    description: page
      ? `${page.name} goes for good, and ${page.path} stops existing. Anyone following a link to it gets the not-found page.`
      : "",
    confirmLabel: "Delete page",
  }
}

/**
 * The Pages section's right panel: the page picked in the list (Tyler, 9 Nov
 * 2026, picked "Page settings": "who can see it, its address, visits, Open in
 * a new tab, and Edit page").
 *
 * - **Header:** the page's name and address.
 * - **Body:** Details (who can see it, address, visits, blocks), and for the
 *   not-found and maintenance pages, What it says, saved as it is typed.
 * - **Footer:** Open in a new tab, Edit page for a page built from blocks, and
 *   Delete page for one an admin added. The builder stays a screen of its own.
 */
export function PagePanel({
  page,
  visitDays,
  approximate,
  saving,
  onVisibilityChange,
  onDelete,
}: {
  /** Null when the list has no pages. */
  page: PublicPageRow | null
  visitDays: number
  approximate: boolean
  /** The choice being written for this page, so the box shows the pick at once. */
  saving: PageVisibility | null
  onVisibilityChange: (next: PageVisibility) => void
  /** Deletes it, once its question has been answered. */
  onDelete: (page: PublicPageRow) => Promise<void>
}) {
  const siteAddress = useSiteAddress()
  const navigate = useNavigate()

  if (!page) {
    return (
      <EmptyRecord
        hideLabel="Hide the page"
        title="Page"
        icon={<PanelsTopLeftIcon />}
        line="No pages here yet. New page adds the first one."
      />
    )
  }

  const visibility = saving ?? page.visibility
  const href = siteAddress(page.path)
  const copyPath = hasSystemPageCopy(page.path) ? page.path : null
  const system = pageGroup(page) === "system"

  const actions: RecordAction[] = [
    {
      tick: "open",
      label: "Open in a new tab",
      short: "Open",
      icon: ExternalLinkIcon,
      // A real link, so it can be opened in the background or copied.
      href,
    },
  ]
  if (page.blocks) {
    actions.push({
      tick: "edit",
      label: "Edit page",
      short: "Edit",
      icon: SettingsIcon,
      primary: true,
      act: () => void navigate({ to: "/admin/dashboard", search: pageEditSearch(page.path) }),
    })
  }
  if (page.writtenPageId) {
    actions.push({
      tick: "delete",
      label: "Delete page",
      short: "Delete",
      icon: Trash2Icon,
      destructive: true,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          {...deletePageQuestion(page)}
          describeError={getWrittenPageErrorMessage}
          work={() => onDelete(page)}
        />
      ),
    })
  }

  return (
    <RecordFrame
      hideLabel="Hide the page"
      avatar={system ? <WrenchIcon aria-hidden /> : <PanelsTopLeftIcon aria-hidden />}
      title={page.name}
      line={page.path}
      body={
        <>
          <RecordDetails storageId="admin-page-facts">
            <PropertyRows>
              {page.canSwitchOff ? (
                <PropertyMenuRow
                  icon={<EyeIcon />}
                  label="Shown to"
                  value={PAGE_VISIBILITY_LABELS[visibility]}
                  busy={saving !== null}
                  tip="Members only sends a visitor who is not signed in to the sign-in page first. Switched off answers with the not-found page."
                  options={PAGE_VISIBILITIES.map((value) => ({ value, label: PAGE_VISIBILITY_LABELS[value] }))}
                  selected={visibility}
                  onPick={(value) => onVisibilityChange(value as PageVisibility)}
                />
              ) : (
                <PropertyFact
                  icon={<EyeIcon />}
                  label="Shown to"
                  value={PAGE_VISIBILITY_LABELS[visibility]}
                  tip={`${page.name} is part of how people reach the app, so it cannot be hidden.`}
                />
              )}
              <PropertyFact icon={<LinkIcon />} label="Address" value={page.path} />
              <PropertyFact
                icon={<ChartNoAxesColumnIcon />}
                label="Visits"
                value={`${page.visits.toLocaleString()} in ${visitDays} days`}
                // The tracker counts the busiest 200 addresses a day and
                // pools the rest, so a small number can read low.
                tip={
                  approximate
                    ? "Some days were too busy to count every address, so a small number may read low."
                    : undefined
                }
              />
              {page.blocks ? (
                <PropertyFact
                  icon={<BlocksIcon />}
                  label="Blocks"
                  value={`${page.blockCount} ${plural(page.blockCount, "block")}`}
                />
              ) : null}
              <PropertyFact
                icon={<WrenchIcon />}
                label="Made by"
                value={page.writtenPageId ? "An admin" : page.source === "app" ? "This app" : "Shell"}
                tip={page.summary || undefined}
              />
            </PropertyRows>
          </RecordDetails>
          {copyPath ? <SystemCopyCard path={copyPath} /> : null}
        </>
      }
      footer={
        <RecordFooter kind="page" defaults={["open", "edit"]} label="More for this page" actions={actions} />
      }
    />
  )
}

/**
 * The words on the not-found or maintenance page, saved as they are typed
 * with the rest of the site's settings. Empty is not blank: a field left
 * empty uses the shell's own wording, and the preview shows what a visitor
 * gets either way.
 */
function SystemCopyCard({ path }: { path: keyof typeof SYSTEM_PAGE_COPY }) {
  const { config, patch } = useShellConfigPatch()
  const page = SYSTEM_PAGE_COPY[path]
  const copy = config.publicSystemCopy
  const heading = copy[page.headingField] as string
  const body = copy[page.bodyField] as string
  const preview = page.resolve(copy)
  const change = (field: keyof typeof copy, value: string) =>
    patch((current) => ({ publicSystemCopy: { ...current.publicSystemCopy, [field]: value } }))

  return (
    <PanelCard icon={<TypeIcon />} storageId="admin-page-words" title="What it says">
      <div className="grid gap-4">
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="system-page-heading"
            hint={`${page.description} Leave a field empty and the page uses the shell's own wording.`}
          >
            Heading
          </FieldLabel>
          <Input
            id="system-page-heading"
            value={heading}
            maxLength={MAX_PUBLIC_SYSTEM_HEADING_LENGTH}
            placeholder={preview.heading}
            onChange={(event) => change(page.headingField, event.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <FieldLabel htmlFor="system-page-body" hint="Plain text only.">
            Message
          </FieldLabel>
          <Textarea
            id="system-page-body"
            rows={2}
            value={body}
            maxLength={MAX_PUBLIC_SYSTEM_BODY_LENGTH}
            placeholder={preview.body}
            onChange={(event) => change(page.bodyField, event.target.value)}
          />
        </div>
        <div className="grid gap-1 rounded-lg border bg-background p-3">
          <p className="text-xs text-muted-foreground">Preview</p>
          <p className="text-sm font-medium">{preview.heading}</p>
          <p className="text-sm text-muted-foreground">{preview.body}</p>
        </div>
      </div>
    </PanelCard>
  )
}
