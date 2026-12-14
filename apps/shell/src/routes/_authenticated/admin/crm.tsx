import { createFileRoute, getRouteApi } from "@tanstack/react-router"

import { CrmDashboard, type CrmLoaded } from "@/components/crm/crm-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { restoreDashboardPlace, ssrUnlessBare } from "@/lib/layout/dashboard-place"
import { panelLayoutKey } from "@/lib/layout/panel-layout"
import { loadOverviewWidgets } from "@/lib/api/admin-dashboard"
import { getCrmErrorMessage, loadInbox } from "@/lib/api/crm/inbox"
import { loadCrmOverview } from "@/lib/api/crm/overview"
import {
  loadBroadcastBlockDefaults,
  loadBroadcastsPage,
  loadBroadcastTemplates,
} from "@/lib/api/email/broadcasts"
import { loadSequences } from "@/lib/api/email/sequences"
import { loadDevOutbox } from "@/lib/api/email/dev-outbox"
import { loadSystemEmailsPage } from "@/lib/api/email/system-emails"
import { loadSegmentChoices } from "@/lib/api/people/contact-segments"
import { loadContactsPage, loadLeadsPage } from "@/lib/api/people/contacts"
import type { ContactSortColumn } from "@/lib/contacts/contact-sort"
import type { CrmInboxSort } from "@/lib/crm/crm"
import {
  crmTabOf,
  inboxListChoices,
  readCrmSearch,
  type CrmSearch,
  type CrmLeadSort,
} from "@/lib/crm/crm-search"

/**
 * The CRM: one screen for all the app's email (Tyler, 7 Nov 2026: "I want to
 * consolidate them all into one CRM dashboard"). The left page's Dashboards
 * block picks the section: Overview, Inbox, People or Broadcasts;
 * `src/lib/crm/crm-search.ts` says which address keys belong to which.
 */
export const Route = createFileRoute("/_authenticated/admin/crm")({
  // A bare address goes back to where the dashboard was before anything
  // loads (`src/lib/layout/dashboard-place.ts`).
  ssr: ssrUnlessBare,
  beforeLoad: ({ search, location, matches, cause }): void =>
    restoreDashboardPlace(panelLayoutKey.crmPlace, { search, location, matches, cause }),
  validateSearch: readCrmSearch,
  // Everything except which record is open. Opening one must not refetch the
  // list underneath it: the right panel fetches its own.
  loaderDeps: ({ search }) => ({ ...search, open: undefined }),
  loader: ({ deps }) => loadCrm(deps),
  component: AdminCrmRoute,
  errorComponent: routeErrorComponent(getCrmErrorMessage),
})

async function loadCrm(search: CrmSearch): Promise<CrmLoaded> {
  const tab = crmTabOf(search)

  if (tab === "overview") {
    const [widgets, figures] = await Promise.all([loadOverviewWidgets("crm"), loadCrmOverview()])
    return { tab, widgets, figures }
  }

  if (tab === "leads") {
    return {
      tab,
      leads: await loadLeadsPage({
        search: search.q,
        stage: search.stage === "all" ? undefined : search.stage,
        sort: search.sort as CrmLeadSort | undefined,
        direction: search.direction,
        page: search.page,
      }),
    }
  }

  if (tab === "subscribers") {
    return {
      tab,
      people: await loadContactsPage({
        search: search.q,
        rules: search.filter,
        sort: search.sort as ContactSortColumn | undefined,
        direction: search.direction,
        page: search.page,
        limit: search.size,
        segmentId: search.segment,
      }),
    }
  }

  if (tab === "system") {
    // Every email the app sends for itself, and how new blocks start out for
    // the editor on the right; a failure there falls back to the built-in ones.
    const [emails, defaults] = await Promise.all([
      loadSystemEmailsPage(),
      loadBroadcastBlockDefaults().catch(() => ({ defaults: {} })),
    ])
    return { tab, systemEmails: emails.emails, blockDefaults: defaults.defaults }
  }

  if (tab === "broadcasts") {
    // All at once, as the old editor page did: the broadcasts, the templates,
    // the segments they can go to by name, and how new blocks start out. The
    // templates are read in every view, not only Templates, because New
    // broadcast offers them wherever it is pressed (Tyler, 13 Dec 2026: "when
    // I add a new broadcast I should be able to choose a template"). The saved
    // block setups are a convenience, so a failure there falls back to the
    // built-in ones.
    const [broadcasts, templates, segments, defaults, sequences] = await Promise.all([
      loadBroadcastsPage({
        search: search.q,
        limit: 200,
        // All, and Templates, read every newsletter; the others one state.
        group:
          search.view === "drafts" || search.view === "scheduled" || search.view === "sent"
            ? search.view
            : undefined,
      }),
      loadBroadcastTemplates().then((read) => read.templates),
      loadSegmentChoices(),
      loadBroadcastBlockDefaults().catch(() => ({ defaults: {} })),
      // Read on either tab, so both header tabs carry their counts.
      loadSequences(),
    ])
    return { tab, broadcasts, templates, segments, blockDefaults: defaults.defaults, sequences }
  }

  const view = search.view
  const [inbox, outbox] = await Promise.all([
    loadInbox(
      inboxListChoices({
        search: search.q,
        stage: search.stage,
        view,
        toAddress: search.to,
        tag: search.tag,
        followUpDue: search.due,
        sort: search.sort as CrmInboxSort | undefined,
      })
    ),
    // Only where the server keeps one; anywhere else the pill is not drawn.
    view === "outbox" ? loadDevOutbox().catch(() => []) : Promise.resolve(null),
  ])
  return { tab: "inbox", inbox, outbox }
}

const authenticatedRoute = getRouteApi("/_authenticated")

function AdminCrmRoute() {
  const { user } = authenticatedRoute.useLoaderData()
  return <CrmDashboard loaded={Route.useLoaderData()} search={Route.useSearch()} myAddress={user.email} />
}
